'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { AlbumCardStyle, SlideLabelMode } from '@/lib/config/schema';

export interface AlbumCoverCardProps {
  href: string;
  ariaLabel: string;
  cardStyle: Exclude<AlbumCardStyle, 'default'>;
  index: number;
  albumName: string;
  photoCountText: string;
  assetCount: number;
  coverSrc: string | null;
  coverBlurDataURL?: string;
  coverPosition?: string;
  dominantColor?: string;
  priority?: boolean;
  /** Up to 3 additional real photo URLs from the same album (excluding the cover). */
  previewSrcs?: string[];
  slideLabelMode?: SlideLabelMode;
  slideLabelText?: string;
  siteTitle?: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const MAX_TILT_DEG = 9;
const STYLE_CLASS: Record<Exclude<AlbumCardStyle, 'default'>, string> = {
  acrylic: 'album-card--acrylic',
  'acrylic-stack': 'album-card--acrylic-stack',
  slipcase: 'album-card--slipcase',
  'baryt-fan': 'album-card--baryt-fan',
  'acrylic-scrub': 'album-card--acrylic-scrub',
  slides: 'album-card--slides',
};

const SIZES = '(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 33vw';

function resolveSlideTopLeft(
  index: number,
  mode: SlideLabelMode,
  siteTitle?: string,
  customText?: string,
): string | null {
  if (mode === 'none') return null;
  if (mode === 'site-title') return siteTitle?.trim() || `${pad2(index + 1)} · 6×7`;
  if (mode === 'custom') return customText?.trim() || `${pad2(index + 1)} · 6×7`;
  return `${pad2(index + 1)} · 6×7`;
}

function CoverSkeleton() {
  return (
    <span
      className="skeleton"
      style={{ display: 'block', width: '100%', height: '100%' }}
      aria-hidden="true"
    />
  );
}

/**
 * Interactive, AI-free 3D album cover card supporting all 6 physical museum
 * presentations (acrylic, acrylic-stack, slipcase, baryt-fan, acrylic-scrub, slides).
 */
export function AlbumCoverCard({
  href,
  ariaLabel,
  cardStyle,
  index,
  albumName,
  photoCountText,
  assetCount,
  coverSrc,
  coverBlurDataURL,
  coverPosition,
  dominantColor,
  priority = false,
  previewSrcs = [],
  slideLabelMode = 'technical',
  slideLabelText,
  siteTitle,
}: AlbumCoverCardProps) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const animRef = useRef({
    curX: 0,
    curY: 0,
    targetX: 0,
    targetY: 0,
    hovered: false,
    rafId: 0,
  });

  const isScrub = cardStyle === 'acrylic-scrub';
  const scrubImages = coverSrc ? [coverSrc, ...previewSrcs.slice(0, 3)] : [];
  const [scrubIndex, setScrubIndex] = useState(0);

  const applyVars = useCallback((nx: number, ny: number) => {
    const el = linkRef.current;
    if (!el) return;
    const rx = -ny * MAX_TILT_DEG;
    const ry = nx * MAX_TILT_DEG;
    const gx = 50 + nx * 42;
    const gy = 34 + ny * 36;
    const tiltMag = Math.min(1, Math.hypot(nx, ny));
    const glareOpacity = 0.14 + tiltMag * 0.56;

    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--nx', nx.toFixed(3));
    el.style.setProperty('--ny', ny.toFixed(3));
    el.style.setProperty('--gx', `${gx.toFixed(1)}%`);
    el.style.setProperty('--gy', `${gy.toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', glareOpacity.toFixed(3));
    el.style.setProperty('--edge-top', clamp(0.55 - ny * 0.45, 0.15, 1).toFixed(2));
    el.style.setProperty('--edge-bottom', clamp(0.35 + ny * 0.45, 0.15, 1).toFixed(2));
    el.style.setProperty('--edge-left', clamp(0.45 - nx * 0.45, 0.15, 1).toFixed(2));
    el.style.setProperty('--edge-right', clamp(0.45 + nx * 0.45, 0.15, 1).toFixed(2));
  }, []);

  const wake = useCallback(() => {
    const state = animRef.current;
    if (state.rafId) return;

    const tick = () => {
      state.rafId = 0;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        state.curX = 0;
        state.curY = 0;
        applyVars(0, 0);
        return;
      }

      const ease = 0.16;
      state.curX += (state.targetX - state.curX) * ease;
      state.curY += (state.targetY - state.curY) * ease;
      applyVars(state.curX, state.curY);

      if (
        Math.abs(state.targetX - state.curX) > 0.0015 ||
        Math.abs(state.targetY - state.curY) > 0.0015
      ) {
        state.rafId = window.requestAnimationFrame(tick);
      } else {
        state.curX = state.targetX;
        state.curY = state.targetY;
        applyVars(state.curX, state.curY);
      }
    };

    state.rafId = window.requestAnimationFrame(tick);
  }, [applyVars]);

  useEffect(() => {
    const anim = animRef.current;
    return () => {
      if (anim.rafId) window.cancelAnimationFrame(anim.rafId);
    };
  }, []);

  const handlePointerEnter = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === 'touch') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    animRef.current.hovered = true;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === 'touch') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const u = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const v = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    animRef.current.hovered = true;
    animRef.current.targetX = u * 2 - 1;
    animRef.current.targetY = v * 2 - 1;

    if (isScrub && scrubImages.length > 1) {
      const next = Math.min(scrubImages.length - 1, Math.floor(u * scrubImages.length));
      if (next !== scrubIndex) setScrubIndex(next);
    }
    wake();
  };

  const handlePointerLeave = () => {
    animRef.current.hovered = false;
    animRef.current.targetX = 0;
    animRef.current.targetY = 0;
    if (isScrub && scrubIndex !== 0) setScrubIndex(0);
    wake();
  };

  const handleFocus = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    animRef.current.targetX = 0.35;
    animRef.current.targetY = -0.28;
    wake();
  };

  const handleBlur = () => {
    if (!animRef.current.hovered) {
      animRef.current.targetX = 0;
      animRef.current.targetY = 0;
      if (isScrub && scrubIndex !== 0) setScrubIndex(0);
      wake();
    }
  };

  const coverImage = coverSrc ? (
    <Image
      src={coverSrc}
      alt=""
      fill
      sizes={SIZES}
      {...(priority ? { priority: true } : { loading: 'lazy' })}
      {...(coverPosition ? { style: { objectPosition: coverPosition } } : {})}
      {...(coverBlurDataURL ? { placeholder: 'blur' as const, blurDataURL: coverBlurDataURL } : {})}
    />
  ) : (
    <CoverSkeleton />
  );

  const companion1 = previewSrcs[0];
  const companion2 = previewSrcs[1];
  const companion3 = previewSrcs[2];
  const mediaStyle = dominantColor ? { backgroundColor: dominantColor } : undefined;
  const slideTopLeft = resolveSlideTopLeft(index, slideLabelMode, siteTitle, slideLabelText);

  return (
    <Link
      ref={linkRef}
      href={href}
      aria-label={ariaLabel}
      className={`subpage-grid__item subpage-grid__item--styled album-card ${STYLE_CLASS[cardStyle]}`}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      <span className="album-card__scene">
        <span className="album-card__shadow" aria-hidden="true" />
        <span className="album-card__rig">
          {/* A / B / E: Acrylic glass block (with optional rear stack + scrub deck) */}
          {(cardStyle === 'acrylic' ||
            cardStyle === 'acrylic-stack' ||
            cardStyle === 'acrylic-scrub') && (
            <>
              {(cardStyle === 'acrylic-stack' || cardStyle === 'acrylic-scrub') && (
                <>
                  {companion2 && (
                    <span className="album-stack-layer album-stack-layer--2" aria-hidden="true">
                      <Image src={companion2} alt="" fill sizes={SIZES} loading="lazy" />
                    </span>
                  )}
                  {companion1 && (
                    <span className="album-stack-layer album-stack-layer--1" aria-hidden="true">
                      <Image src={companion1} alt="" fill sizes={SIZES} loading="lazy" />
                    </span>
                  )}
                </>
              )}

              <span className="album-acrylic-block">
                <span className="album-acrylic-photo" style={mediaStyle}>
                  {isScrub && scrubImages.length > 1 ? (
                    <span className="album-scrub-deck">
                      {scrubImages.map((src, i) => {
                        const state =
                          i < scrubIndex ? 'prev' : i === scrubIndex ? 'active' : 'next';
                        return (
                          <span
                            key={`${src}-${i}`}
                            className="album-scrub-slide"
                            data-state={state}
                          >
                            <Image
                              src={src}
                              alt=""
                              fill
                              sizes={SIZES}
                              {...(i === 0 && priority ? { priority: true } : { loading: 'lazy' })}
                              {...(i === 0 && coverPosition
                                ? { style: { objectPosition: coverPosition } }
                                : {})}
                              {...(i === 0 && coverBlurDataURL
                                ? { placeholder: 'blur' as const, blurDataURL: coverBlurDataURL }
                                : {})}
                            />
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    coverImage
                  )}
                </span>
                <span className="album-acrylic-edge album-acrylic-edge--top" aria-hidden="true" />
                <span className="album-acrylic-edge album-acrylic-edge--right" aria-hidden="true" />
                <span
                  className="album-acrylic-edge album-acrylic-edge--bottom"
                  aria-hidden="true"
                />
                <span className="album-acrylic-edge album-acrylic-edge--left" aria-hidden="true" />
                <span className="album-acrylic-front" aria-hidden="true">
                  <span className="album-acrylic-glare" />
                  <span className="album-acrylic-rim" />
                </span>
                <span className="album-acrylic-ui" aria-hidden="true">
                  {isScrub && scrubImages.length > 1 ? (
                    <span className="album-scrub-hud">
                      <span className="album-scrub-indicator">
                        {scrubImages.map((_, i) => (
                          <span
                            key={i}
                            className={`album-scrub-seg${i === scrubIndex ? ' is-active' : ''}`}
                          />
                        ))}
                      </span>
                      <span className="album-scrub-counter">
                        {scrubIndex + 1} / {scrubImages.length}
                      </span>
                      <span className="album-glass-pill">{photoCountText}</span>
                    </span>
                  ) : (
                    <span className="album-glass-pill">{photoCountText}</span>
                  )}
                  <span className="album-glass-caption">
                    <span className="album-glass-index">{pad2(index + 1)}</span>
                    <span className="album-glass-title">{albumName}</span>
                  </span>
                </span>
              </span>
            </>
          )}

          {/* C: Linen Slipcase with staggered archival prints */}
          {cardStyle === 'slipcase' && (
            <>
              <span className="album-slipcase-back" aria-hidden="true" />
              {companion2 && (
                <span className="album-slip-print album-slip-print--3" aria-hidden="true">
                  <span className="album-slip-frame">
                    <Image src={companion2} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              {companion1 && (
                <span className="album-slip-print album-slip-print--2" aria-hidden="true">
                  <span className="album-slip-frame">
                    <Image src={companion1} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              <span className="album-slip-print album-slip-print--1">
                <span className="album-slip-frame" style={mediaStyle}>
                  {coverImage}
                  <span className="album-slip-sheen" aria-hidden="true" />
                  <span className="album-slip-ui" aria-hidden="true">
                    <span className="album-glass-pill">{photoCountText}</span>
                    <span className="album-glass-caption">
                      <span className="album-glass-index">{pad2(index + 1)}</span>
                      <span className="album-glass-title">{albumName}</span>
                    </span>
                  </span>
                </span>
              </span>
              <span className="album-slipcase-sleeve" aria-hidden="true">
                <span className="album-slipcase-spine">
                  <span className="album-slipcase-kicker">FOLIO</span>
                  <span className="album-slipcase-num">{pad2(index + 1)}</span>
                </span>
                <span className="album-slipcase-lip" />
              </span>
            </>
          )}

          {/* D: Baryt / Passepartout Print Fan */}
          {cardStyle === 'baryt-fan' && (
            <>
              {companion3 && (
                <span className="album-fan-sheet album-fan-sheet--4" aria-hidden="true">
                  <span className="album-fan-window">
                    <Image src={companion3} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              {companion2 && (
                <span className="album-fan-sheet album-fan-sheet--3" aria-hidden="true">
                  <span className="album-fan-window">
                    <Image src={companion2} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              {companion1 && (
                <span className="album-fan-sheet album-fan-sheet--2" aria-hidden="true">
                  <span className="album-fan-window">
                    <Image src={companion1} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              <span className="album-fan-sheet album-fan-sheet--1">
                <span className="album-fan-window" style={mediaStyle}>
                  {coverImage}
                  <span className="album-fan-sheen" aria-hidden="true" />
                </span>
                <span className="album-fan-caption" aria-hidden="true">
                  <span className="album-fan-title">
                    {pad2(index + 1)} · {albumName}
                  </span>
                  <span className="album-fan-count">{photoCountText}</span>
                </span>
              </span>
            </>
          )}

          {/* G: Backlit 6x7 Slide Stack */}
          {cardStyle === 'slides' && (
            <>
              <span className="album-lighttable-glow" aria-hidden="true" />
              {companion2 && (
                <span className="album-slide-mount album-slide-mount--2" aria-hidden="true">
                  <span className="album-slide-aperture">
                    <Image src={companion2} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              {companion1 && (
                <span className="album-slide-mount album-slide-mount--1" aria-hidden="true">
                  <span className="album-slide-aperture">
                    <Image src={companion1} alt="" fill sizes={SIZES} loading="lazy" />
                  </span>
                </span>
              )}
              <span className="album-slide-mount album-slide-mount--top">
                {slideTopLeft !== null && (
                  <span className="album-slide-top-meta" aria-hidden="true">
                    <span>{slideTopLeft}</span>
                    <span>{assetCount} EXP</span>
                  </span>
                )}
                <span className="album-slide-aperture" style={mediaStyle}>
                  {coverImage}
                  <span className="album-slide-sheen" aria-hidden="true" />
                </span>
                <span className="album-slide-bottom-meta" aria-hidden="true">
                  <span className="album-slide-title">{albumName}</span>
                  <span className="album-slide-count">{photoCountText}</span>
                </span>
              </span>
            </>
          )}
        </span>
      </span>
    </Link>
  );
}
