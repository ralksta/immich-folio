'use client';

/**
 * MapView — fetches /api/map and renders its location-level markers with
 * themed popups through LeafletMap or GlobeMap, which own their engine setup.
 */

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { useDictionary } from './I18nProvider';
import { LeafletMap, escapeHtml, type LeafletMarker } from './LeafletMap';
import type { MapTilesConfig } from '@/lib/mapTiles';
import { resolveRenderer } from '@/lib/mapTiles';

const GlobeMap = dynamic(() => import('./GlobeMap').then((m) => m.GlobeMap), {
  ssr: false,
  loading: () => <div className="map-container" />,
});

// Same pattern as HeroCarousel: subscribe to the OS motion preference so a
// change mid-session also lands, instead of reading it once on mount.
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const mql = window.matchMedia(REDUCED_MOTION);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

/** True when the visitor asked the OS for less motion. False during SSR. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

interface MapLocationPublic {
  city: string;
  country: string;
  lat: number;
  lng: number;
  photoCount: number;
  coverUrl: string;
  albums: { name: string; url: string }[];
}

export function MapView({ tileConfig }: { tileConfig?: MapTilesConfig }) {
  const t = useDictionary();
  // The globe's rotation and zoom animations are motion; a visitor who asked
  // the OS for less gets the flat Leaflet map regardless of settings (#945).
  const reducedMotion = usePrefersReducedMotion();
  const renderer = reducedMotion ? 'leaflet' : resolveRenderer(tileConfig);
  const [locations, setLocations] = useState<MapLocationPublic[] | null>(null);
  const [loading, setLoading] = useState(true);
  // Where the failure came from: an API error persists (there is no refetch
  // loop, so clearing it would leave an empty, unretryable map), while a
  // renderer error clears when the engine swaps — see the effect below.
  const [error, setError] = useState<{ source: 'api' | 'renderer'; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const res = await fetch('/api/map');
      if (!res.ok) {
        let detail = '';
        try {
          detail = await res.text();
        } catch {
          /* ignore */
        }
        console.error('[Map] API error', res.status, detail);
        if (!cancelled) {
          setError({ source: 'api', message: t.map.loadFailed(res.status) });
          setLoading(false);
        }
        return;
      }
      const data: MapLocationPublic[] = await res.json();
      if (!cancelled) setLocations(data);
    }

    load().catch((err) => {
      console.error('[Map] Init error:', err);
      if (!cancelled) {
        setError({ source: 'api', message: t.map.initFailed });
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [t]);

  // A renderer swap (the reduced-motion hook is reactive, so a mid-session
  // OS preference flip changes it) must give the replacement engine a fresh
  // init instead of staring at the previous engine's error. API errors are
  // intentionally kept: nothing refetches /api/map, so clearing would trade
  // the message for an empty, unretryable map. Only ever clears — it cannot
  // cascade into a render loop.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the stale error is derived state being retired; see comment above
    setError((e) => (e?.source === 'renderer' ? null : e));
  }, [renderer]);

  const markers = useMemo<LeafletMarker[]>(
    () =>
      (locations ?? []).map((loc) => {
        const albumLinks = loc.albums
          .map(
            (a) =>
              `<a href="${escapeHtml(a.url)}" class="map-popup__album-link">${escapeHtml(a.name)} →</a>`,
          )
          .join('');

        /*
         * An album set to `location: country` has no city name to show — the
         * API withholds it rather than naming a village inside a 100 km cell
         * (#469). The country then carries the heading on its own.
         */
        const heading = loc.city || loc.country;
        const subheading = loc.city ? loc.country : '';

        return {
          lat: loc.lat,
          lng: loc.lng,
          html: `<div class="map-marker">${loc.photoCount}</div>`,
          // "Dźwirzyno, Polen, 12 Fotos" instead of a bare "12".
          label: [heading, subheading, t.common.photos(loc.photoCount)].filter(Boolean).join(', '),
          popupHtml: `
          <div class="map-popup">
            <img src="${escapeHtml(loc.coverUrl)}" alt="${escapeHtml(heading)}" class="map-popup__cover" loading="lazy" />
            <div class="map-popup__body">
              <h3 class="map-popup__city">${escapeHtml(heading)}</h3>
              ${subheading ? `<p class="map-popup__country">${escapeHtml(subheading)}</p>` : ''}
              <p class="map-popup__count">${escapeHtml(t.common.photos(loc.photoCount))}</p>
              <div class="map-popup__albums">${albumLinks}</div>
            </div>
          </div>
        `,
        };
      }),
    [locations, t],
  );

  if (error) {
    return (
      <div
        className="map-container__loading"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}
      >
        <p>{error.message}</p>
      </div>
    );
  }

  // One set of load-state handlers for either engine (#945).
  const handlers = {
    onReady: () => setLoading(false),
    onError: () => {
      setError({ source: 'renderer', message: t.map.initFailed });
      setLoading(false);
    },
  };

  return (
    <div style={{ position: 'relative' }}>
      {loading && (
        <div
          className="map-container__loading"
          // A loading notice is a status, not an alert (role="alert" is
          // assertive and contradicted the aria-live="polite" beside it).
          role="status"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.5)',
            color: '#fff',
          }}
        >
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ animation: 'spin 1s linear infinite', marginBottom: '8px' }}
          >
            <circle cx="12" cy="12" r="10" strokeOpacity="0.25"></circle>
            <path d="M12 2a10 10 0 0 1 10 10"></path>
          </svg>
          <p>{t.map.loading}</p>
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      )}
      {locations ? (
        renderer === 'globe' ? (
          <GlobeMap markers={markers} tileConfig={tileConfig} {...handlers} />
        ) : (
          <LeafletMap markers={markers} tileConfig={tileConfig} {...handlers} />
        )
      ) : (
        <div className="map-container" />
      )}
    </div>
  );
}
