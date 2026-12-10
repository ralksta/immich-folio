/**
 * Dynamic OG image generator — renders social share previews.
 * Uses next/og (ImageResponse) to create 1200×630 cards.
 * Reads accent color from theme config.
 *
 * GET /api/og?title=Album+Name&subtitle=12+photos&sig=…
 *
 * Only text signed by `ogImageUrl()` (lib/ogImage.ts) is rendered; anything
 * else gets the plain site card, so the site cannot be made to print
 * arbitrary text under its own name.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { checkRateLimit, getClientIp, retryAfterSeconds } from '@/lib/rate-limit';
import { siteLockResponse } from '@/lib/auth';
import { detectImageOrientation, verifiedOgPhoto, verifiedOgText } from '@/lib/ogImage';
import { decodeAssetId } from '@/lib/tokens';
import { isPublishedAsset } from '@/lib/publishedAssets';
import { immich } from '@/lib/immich';

const MAX_PHOTO_OG_BYTES = 8 * 1024 * 1024;

const cachedBackdropUri: Partial<Record<'dark' | 'light', string | null>> = {};

/**
 * Loads the subtle gallery backdrop from public/og-backdrop.jpg (dark) or
 * public/og-backdrop-light.jpg (light) once per process and returns it as a
 * JPEG data URI for Satori. Falls back to `null` if the asset is unavailable.
 */
function getOgBackdropDataUri(mode: 'dark' | 'light' = 'dark'): string | null {
  if (cachedBackdropUri[mode] !== undefined) return cachedBackdropUri[mode] ?? null;
  const filename = mode === 'light' ? 'og-backdrop-light.jpg' : 'og-backdrop.jpg';
  try {
    const buf = fs.readFileSync(path.join(process.cwd(), 'public', filename));
    cachedBackdropUri[mode] = `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    cachedBackdropUri[mode] = null;
  }
  return cachedBackdropUri[mode] ?? null;
}

async function readStreamUpTo(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Buffer | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks, total);
}

function supportedOgMime(contentType: string, buf: Buffer): string | null {
  const ct = contentType.split(';')[0].trim().toLowerCase();
  if (ct === 'image/jpeg' || ct === 'image/png' || ct === 'image/gif') return ct;
  if (ct === 'application/octet-stream' && buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    return 'image/jpeg';
  }
  return null;
}

/**
 * OG image rendering runs satori + resvg per request and each unique ?title
 * misses every cache tier, so this is far more expensive than an image proxy
 * hit. It must not inherit RATE_LIMIT_RPM (default 1500) — that turns the
 * endpoint into an unauthenticated CPU amplifier.
 */
const OG_RPM = 30;

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const { theme, siteTitle, authSecret, sitePassword, colorMode } = getConfig();
  const isPrivate = Boolean(sitePassword);
  const isLight = colorMode === 'light';

  const { success, resetAt } = checkRateLimit(`og:${ip}`, OG_RPM);
  if (!success) {
    return new NextResponse('Too many requests', {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds(resetAt)),
        'Cache-Control': 'no-store',
      },
    });
  }

  // The page-level gate does not cover route handlers — without this a locked
  // site would still serve to anyone holding the URL.
  const locked = siteLockResponse(request);
  if (locked) return locked;

  const backdropUri = getOgBackdropDataUri('dark');

  // Single-photo social card (?photo=<token>&title=…&sig=…): renders the
  // photograph inside a 1200×630 editorial card (uncropped for portrait).
  const photoCard = verifiedOgPhoto(request.nextUrl.searchParams, authSecret);
  const photoAssetId = photoCard ? decodeAssetId(photoCard.token) : null;
  const photoPublished = photoAssetId ? await isPublishedAsset(photoAssetId) : false;
  if (photoCard && photoAssetId && photoPublished) {
    try {
      const asset = await immich.streamAsset(photoAssetId, 'preview', true);
      if (asset) {
        const buf = await readStreamUpTo(
          asset.stream as ReadableStream<Uint8Array>,
          MAX_PHOTO_OG_BYTES,
        );
        const mime = buf ? supportedOgMime(asset.contentType, buf) : null;
        if (buf && mime) {
          const portrait = detectImageOrientation(buf, mime) === 'portrait';
          const dataUri = `data:${mime};base64,${buf.toString('base64')}`;
          return new ImageResponse(
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                position: 'relative',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#0a0a0a',
                fontFamily: 'system-ui, -apple-system, sans-serif',
                overflow: 'hidden',
              }}
            >
              {portrait && backdropUri && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={backdropUri}
                  alt=""
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dataUri}
                alt=""
                style={
                  portrait
                    ? { position: 'relative', height: '100%', objectFit: 'contain' }
                    : { width: '100%', height: '100%', objectFit: 'cover' }
                }
              />
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  padding: '64px 56px 42px',
                  background:
                    'linear-gradient(to top, rgba(10,10,10,0.88) 0%, rgba(10,10,10,0.45) 55%, rgba(10,10,10,0) 100%)',
                }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '3px',
                    backgroundColor: theme.accent,
                    marginBottom: '14px',
                  }}
                />
                <div
                  style={{
                    fontSize: '36px',
                    fontWeight: 600,
                    color: '#f5f5f5',
                    letterSpacing: '0.01em',
                    lineHeight: 1.2,
                  }}
                >
                  {photoCard.title}
                </div>
                {photoCard.subtitle && (
                  <div
                    style={{
                      fontSize: '20px',
                      fontWeight: 400,
                      color: '#cccccc',
                      marginTop: '6px',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {photoCard.subtitle}
                  </div>
                )}
              </div>
            </div>,
            {
              width: 1200,
              height: 630,
              headers: isPrivate
                ? { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
                : { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' },
            },
          );
        }
      }
    } catch {
      // Fall through to typographic fallback card below.
    }
  }

  // The site title is already in the visitor's language, or falls back to the
  // locale's own word for "Gallery" (lib/config). It is also the card for any
  // URL whose text the site did not sign itself.
  const signed = verifiedOgText(request.nextUrl.searchParams, authSecret);
  const title =
    signed?.title || (photoCard && photoPublished ? photoCard.title : '') || siteTitle || '';
  const subtitle = signed?.subtitle ?? (photoCard && photoPublished ? photoCard.subtitle : '');

  const typoBackdropUri = getOgBackdropDataUri(isLight ? 'light' : 'dark');
  const typoAccent = (isLight ? theme.accentLight : theme.accentDark) ?? theme.accent;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: isLight ? '#f5f4f0' : '#0a0a0a',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '60px',
        overflow: 'hidden',
      }}
    >
      {typoBackdropUri && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={typoBackdropUri}
          alt=""
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      )}

      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Decorative top line */}
        <div
          style={{
            width: '60px',
            height: '2px',
            backgroundColor: typoAccent,
            marginBottom: '40px',
          }}
        />

        {/* Title */}
        <div
          style={{
            fontSize: '64px',
            fontWeight: 600,
            color: isLight ? '#141414' : '#f0f0f0',
            letterSpacing: '0.02em',
            textAlign: 'center',
            lineHeight: 1.2,
            maxWidth: '900px',
          }}
        >
          {title}
        </div>

        {/* Subtitle — printed as the locale spells it. A lowercase transform
            turned German "25 Fotos" into "25 fotos". */}
        {subtitle && (
          <div
            style={{
              fontSize: '24px',
              color: isLight ? '#555555' : '#999999',
              fontWeight: 300,
              marginTop: '16px',
              letterSpacing: '0.08em',
            }}
          >
            {subtitle}
          </div>
        )}

        {/* Bottom decorative line */}
        <div
          style={{
            width: '60px',
            height: '2px',
            backgroundColor: typoAccent,
            marginTop: '40px',
          }}
        />
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: isPrivate
        ? { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
        : { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
    },
  );
}
