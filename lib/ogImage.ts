/**
 * Signed URLs for the generated share card (`/api/og`).
 *
 * The card prints whatever title and subtitle its URL carries, on the site's
 * own domain and in its colours. Unsigned, anyone could have the site render
 * text of their choosing — a fake notice passed around as the site's own
 * image — and every new string cost a fresh satori render. The pages that
 * emit the URL sign the text they put in it; the route renders only text that
 * carries a valid signature and falls back to the plain site card otherwise.
 */

import crypto from 'crypto';
import { getConfig } from './config';

export const OG_TITLE_MAX = 200;
export const OG_SUBTITLE_MAX = 100;

/** Truncates by code point, so a cut never leaves half a surrogate pair. */
function clip(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

function sign(secret: string, title: string, subtitle: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`og-card\0${title}\0${subtitle}`)
    .digest('base64url')
    .slice(0, 22);
}

function signPhoto(secret: string, token: string, title: string, subtitle: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`og-photo\0${token}\0${title}\0${subtitle}`)
    .digest('base64url')
    .slice(0, 22);
}

/** `/api/og` URL for a single-photo social preview card (1200×630), signed. */
export function ogPhotoImageUrl(token: string, title: string, subtitle = ''): string {
  let secret: string;
  try {
    secret = getConfig().authSecret;
  } catch {
    return '/api/og';
  }
  const t = clip(title, OG_TITLE_MAX);
  const s = clip(subtitle, OG_SUBTITLE_MAX);
  const params = new URLSearchParams({ photo: token, title: t });
  if (s) params.set('subtitle', s);
  params.set('sig', signPhoto(secret, token, t, s));
  return `/api/og?${params.toString()}`;
}

/**
 * The signed token, title and subtitle of a photo card URL, or null unless it
 * was produced by `ogPhotoImageUrl()` with this secret.
 */
export function verifiedOgPhoto(
  params: URLSearchParams,
  secret: string,
): { token: string; title: string; subtitle: string } | null {
  const token = params.get('photo');
  const title = params.get('title');
  const subtitle = params.get('subtitle') ?? '';
  const sig = params.get('sig');
  if (!token || !title || !sig || !secret) return null;

  const expected = Buffer.from(signPhoto(secret, token, title, subtitle));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  return { token, title, subtitle };
}

/**
 * Reads JPEG SOF or PNG IHDR headers to tell portrait from landscape without
 * decoding pixels. Returns null when headers are missing or unrecognised.
 */
export function detectImageOrientation(
  buf: Buffer,
  contentType: string,
): 'portrait' | 'landscape' | null {
  if (
    contentType === 'image/png' ||
    (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
  ) {
    if (buf.length < 24) return null;
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (!width || !height) return null;
    return height > width ? 'portrait' : 'landscape';
  }

  if (contentType === 'image/jpeg' || (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8)) {
    let i = 2;
    while (i + 3 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      while (i < buf.length && buf[i] === 0xff) i++;
      if (i >= buf.length) break;
      const marker = buf[i];
      if (marker === 0xd9 || marker === 0xda) break;
      if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01 || marker === 0x00) {
        i++;
        continue;
      }
      if (i + 2 >= buf.length) break;
      const len = buf.readUInt16BE(i + 1);
      if (len < 2) break;
      if (marker >= 0xc0 && marker <= 0xc3 && i + 8 <= buf.length) {
        const height = buf.readUInt16BE(i + 4);
        const width = buf.readUInt16BE(i + 6);
        if (!width || !height) return null;
        return height > width ? 'portrait' : 'landscape';
      }
      i += 1 + len;
    }
  }

  return null;
}

/** `/api/og` URL for a card showing `title` (and `subtitle`), signed. */
export function ogImageUrl(title: string, subtitle = ''): string {
  let secret: string;
  try {
    secret = getConfig().authSecret;
  } catch {
    // No secret to sign with — the route then shows the site title anyway.
    return '/api/og';
  }
  const t = clip(title, OG_TITLE_MAX);
  const s = clip(subtitle, OG_SUBTITLE_MAX);
  const params = new URLSearchParams({ title: t });
  if (s) params.set('subtitle', s);
  params.set('sig', sign(secret, t, s));
  return `/api/og?${params.toString()}`;
}

/**
 * The title and subtitle of a card URL, or null unless the URL was produced
 * by `ogImageUrl()` with this secret.
 */
export function verifiedOgText(
  params: URLSearchParams,
  secret: string,
): { title: string; subtitle: string } | null {
  const title = params.get('title');
  const subtitle = params.get('subtitle') ?? '';
  const sig = params.get('sig');
  if (!title || !sig || !secret) return null;

  const expected = Buffer.from(sign(secret, title, subtitle));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  return { title, subtitle };
}
