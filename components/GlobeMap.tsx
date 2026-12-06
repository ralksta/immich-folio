'use client';

/**
 * GlobeMap — the MapLibre globe renderer for the /map page (#945), an
 * opt-in alternative to LeafletMap with the same marker contract: tiles,
 * markers from props, themed popups, fit to bounds. A rotating Earth when
 * zoomed out that transitions to Mercator as the visitor zooms in.
 *
 * It knows nothing about /api/map; MapView fetches and hands over, exactly
 * as it does for LeafletMap. Journal map blocks stay on LeafletMap.
 *
 * The maplibre-gl stylesheet comes from the npm package, bundled, not from a
 * CDN — same rule as Leaflet's (#699): no visitor request leaves this origin
 * for library assets. Popup and control theming lives in app/leaflet.css,
 * next to the Leaflet overrides it mirrors.
 */

import { useEffect, useRef } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useDictionary } from './I18nProvider';
import { getMapTileLayerOptions, type MapTilesConfig } from '@/lib/mapTiles';
import { globeTileRequestTransform, shouldUseTileProxy } from '@/lib/globeTiles';
import type { LeafletMarker } from './LeafletMap';

interface GlobeMapProps {
  markers: LeafletMarker[];
  className?: string;
  tileConfig?: MapTilesConfig;
  onReady?: () => void;
  onError?: (err: unknown) => void;
}

export function GlobeMap({
  markers,
  className = 'map-container',
  tileConfig,
  onReady,
  onError,
}: GlobeMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  // Read inside the effect through a ref: the locale never changes on a
  // mounted page, and a new dictionary object must not rebuild the map.
  const t = useDictionary();
  const labelsRef = useRef(t.map);
  const tileOptions = getMapTileLayerOptions(tileConfig);

  const markersRef = useRef(markers);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);

  // Same pattern as LeafletMap: callers rebuild the markers array on every
  // render; the map is only rebuilt when its content changes.
  const markersKey = JSON.stringify(markers);
  useEffect(() => {
    labelsRef.current = t.map;
    markersRef.current = markers;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const maplibregl = await import('maplibre-gl');
      if (cancelled || !containerRef.current || mapRef.current) return;

      /*
       * MapLibre derives its worker URL from `import.meta.url`, which the
       * bundler rewrites into a chunks directory where the sibling worker
       * file does not exist ("Worker failed to load"). The postinstall
       * script (scripts/copy-maplibre-worker.mjs) copies the worker into
       * public/ under this version-less name; point MapLibre there. Same
       * origin, per the library-assets rule (#699).
       */
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

      /*
       * MapLibre has no {r} placeholder (that is Leaflet syntax); the retina
       * variant is chosen here instead. tile stays 256 so the raster grid
       * matches what the providers serve.
       */
      const retina = typeof window !== 'undefined' && window.devicePixelRatio > 1;
      const tileUrl = tileOptions.url.replace('{r}', retina ? '@2x' : '');

      /*
       * Dev escape hatch (NEXT_PUBLIC_MAP_TILE_PROXY=1): some environments —
       * corporate proxies, sandboxes — block cross-origin fetch entirely,
       * which kills MapLibre's XHR tile loads (Leaflet <img> loads are
       * unaffected). globeTileRequestTransform (lib/globeTiles.ts) rewrites
       * every tile request through the same-origin proxy, which forwards
       * provider, coordinates and key.
       *
       * Both env vars are inlined at build time, so the raw flag alone would
       * leak a proxy rewrite into production bundles built on a machine with
       * the flag set — and /api/tile-proxy does not exist in production.
       * shouldUseTileProxy gates on NODE_ENV, which is 'production' in every
       * production build, so the guard holds even then (rationale in
       * lib/globeTiles.ts).
       */
      const useProxy = shouldUseTileProxy(
        process.env.NODE_ENV,
        process.env.NEXT_PUBLIC_MAP_TILE_PROXY,
      );
      const transformRequest = (url: string) => ({
        ...(useProxy ? globeTileRequestTransform(url) : { url }),
        referrerPolicy: 'strict-origin-when-cross-origin' as const,
      });

      /*
       * MapLibre's own button strings are English-only; the locale table
       * patches them, and GlobeControl re-reads its title from there on every
       * state change (the button flips classes/titles as the projection
       * toggles, so a one-off setAttribute would be overwritten). The zoom
       * buttons are titled by NavigationControl only inside onAdd — i.e.
       * during addControl below, after construction — from the same locale
       * table, so their strings land here too and the private button fields
       * stay untouched.
       */
      const labels = labelsRef.current;
      const map = new maplibregl.Map({
        locale: {
          'GlobeControl.Enable': labels.globeToggle,
          'GlobeControl.Disable': labels.globeToggle,
          'NavigationControl.ZoomIn': labels.zoomIn,
          'NavigationControl.ZoomOut': labels.zoomOut,
        },
        transformRequest,
        container: containerRef.current,
        // Globe set in the style itself: the map starts as an Earth and
        // reprojects to Mercator on zoom-in (MapLibre >= 5).
        style: {
          version: 8,
          projection: { type: 'globe' },
          sources: {
            basemap: {
              type: 'raster',
              tiles: [tileUrl],
              tileSize: 256,
              maxzoom: tileOptions.maxZoom,
              attribution: tileOptions.attribution,
            },
          },
          layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
          // Atmosphere only near the globe view; flat at street zoom.
          sky: {
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
          },
        },
        center: [10, 20],
        zoom: 1.4,
        attributionControl: { compact: true },
      });
      mapRef.current = map;

      // The style loads synchronously here (inline object, no fetch), but the
      // globe projection is only applied once the style is ready.
      map.on('style.load', () => {
        if (cancelled || !mapRef.current) return;
        mapRef.current.setProjection({ type: 'globe' });
      });

      const globe = new maplibregl.GlobeControl();
      map.addControl(globe, 'top-right');
      // GlobeControl keeps only `title` in sync (from the locale table above);
      // it never sets aria-label. Mirror the title onto the accessible name
      // on the same events GlobeControl itself re-renders on, so a toggled
      // button keeps its name.
      const globeButtonSync = () => {
        const button = containerRef.current?.querySelector<HTMLButtonElement>(
          '.maplibregl-ctrl-globe, .maplibregl-ctrl-globe-enabled',
        );
        if (button?.title) button.setAttribute('aria-label', button.title);
      };
      globeButtonSync();
      map.on('styledata', globeButtonSync);
      map.on('projectiontransition', globeButtonSync);

      const nav = new maplibregl.NavigationControl({ showCompass: false });
      map.addControl(nav, 'top-right');

      const current = markersRef.current;
      const bounds = new maplibregl.LngLatBounds();

      for (const m of current) {
        const el = document.createElement('div');
        el.innerHTML = m.html;
        if (m.label) {
          el.setAttribute('title', m.label);
          el.setAttribute('aria-label', m.label);
        }
        el.classList.add('map-marker-wrapper');
        const marker = new maplibregl.Marker({ element: el }).setLngLat([m.lng, m.lat]).addTo(map);
        if (m.popupHtml) {
          // Leaflet markers carry button semantics; the wrapper matches so
          // Enter and Space keep announcing as an activatable control.
          el.setAttribute('role', 'button');
          marker.setPopup(new maplibregl.Popup({ maxWidth: '260px' }).setHTML(m.popupHtml));
        }
        bounds.extend([m.lng, m.lat]);
      }

      if (current.length === 0) {
        map.jumpTo({ center: [10, 20], zoom: 1.4 });
      } else if (current.length === 1) {
        map.jumpTo({ center: [current[0].lng, current[0].lat], zoom: 3.5 });
      } else {
        map.fitBounds(bounds, { padding: 80, maxZoom: 6, duration: 0 });
      }

      onReadyRef.current?.();
    }

    init().catch((err) => {
      console.error('[GlobeMap] Init error:', err);
      if (!cancelled) onErrorRef.current?.(err);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [markersKey, tileOptions.id, tileOptions.url, tileOptions.attribution, tileOptions.maxZoom]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ position: 'relative' }}
      data-map-tile-provider={tileOptions.id}
      data-map-filter-tiles={tileOptions.filterTiles ? 'true' : 'false'}
    />
  );
}
