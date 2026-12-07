// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { I18nProvider } from '@/components/I18nProvider';
import { de } from '@/lib/i18n/locales/de';
import { MapView } from '@/components/MapView';

/**
 * MapView renderer error recovery (#945 review): a renderer failure must not
 * wedge the map shut — the reduced-motion hook is reactive, so a mid-session
 * OS preference flip swaps the engine, and the replacement deserves a fresh
 * init. API errors behave the opposite way on purpose: nothing refetches
 * /api/map, so clearing that error would trade the message for an empty,
 * unretryable map. Both engines are mocked; the matchMedia mock is a
 * writable store so a test can flip the OS preference mid-flight, exactly the
 * scenario the fix targets.
 */

const globeProps = vi.fn();
const leafletProps = vi.fn();

vi.mock('@/components/GlobeMap', () => ({
  GlobeMap: (props: { onError?: (err: unknown) => void }) => {
    globeProps(props);
    return <div className="map-container" data-testid="globe-map" />;
  },
}));

vi.mock('@/components/LeafletMap', () => ({
  LeafletMap: (props: { onError?: (err: unknown) => void }) => {
    leafletProps(props);
    return <div className="map-container" data-testid="leaflet-map" />;
  },
  escapeHtml: (s: string) => s,
}));

vi.mock('next/dynamic', () => {
  // A minimal dynamic(): renders the plain fallback div until the loader
  // settles, then swaps the module's component in. React's thrown-thenable
  // suspension does not flush under the test renderer, so this resolves the
  // promise through state instead of Suspense.
  const mockDynamic = (loader: () => Promise<unknown>) => {
    const fallback = () => <div className="map-container" />;
    type ComponentFn = (props: Record<string, unknown>) => React.ReactElement | null;
    function DynamicComponent(props: Record<string, unknown>) {
      const [mod, setMod] = useState<null | ComponentFn>(null);
      useEffect(() => {
        if (mod) return;
        let alive = true;
        Promise.resolve()
          .then(loader)
          .then((m: unknown) => {
            const resolved = m as Record<string, unknown>;
            // MapView loads `./GlobeMap` and picks `.GlobeMap` off it; the
            // loader for other usages may resolve to a component directly.
            const candidate = resolved?.GlobeMap ?? resolved?.LeafletMap ?? resolved;
            const Component = candidate as ComponentFn;
            if (alive && typeof Component === 'function') setMod(() => Component);
          });
        return () => {
          alive = false;
        };
      });
      if (!mod) return fallback();
      const C = mod;
      return <C {...props} />;
    }
    return DynamicComponent;
  };
  return { default: mockDynamic };
});

let reducedMotion = false;
const motionListeners: (() => void)[] = [];

function flipReducedMotion() {
  reducedMotion = !reducedMotion;
  for (const listener of motionListeners) listener();
}

beforeEach(() => {
  reducedMotion = false;
  motionListeners.length = 0;
  globeProps.mockClear();
  leafletProps.mockClear();
  fetchMock.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => [
    {
      city: 'Stadt',
      country: 'Polen',
      lat: 54.16,
      lng: 15.39,
      photoCount: 1,
      coverUrl: '/cover.jpg',
      albums: [],
    },
  ],
}));

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('reduce') ? reducedMotion : false,
      media: query,
      addEventListener: (_: string, listener: () => void) => motionListeners.push(listener),
      removeEventListener: (_: string, listener: () => void) => {
        const i = motionListeners.indexOf(listener);
        if (i >= 0) motionListeners.splice(i, 1);
      },
    })),
  );
  vi.stubGlobal('fetch', fetchMock);
});

describe('MapView renderer error recovery (#945 review)', () => {
  it('mounts the globe, clears a renderer error when the engine swaps to Leaflet', async () => {
    render(
      <I18nProvider locale="de">
        <MapView tileConfig={{ provider: 'osm', renderer: 'globe' }} />
      </I18nProvider>,
    );

    // Globe renders once locations arrive.
    await screen.findByTestId('globe-map');

    // The globe's init fails: error state takes over the container.
    const onError = globeProps.mock.calls.at(-1)![0].onError as () => void;
    onError();
    await screen.findByText(de.map.initFailed);
    expect(screen.queryByTestId('globe-map')).toBeNull();

    // The visitor turns reduced motion on mid-session: the engine swaps, the
    // stale renderer error is cleared, and Leaflet gets a fresh mount.
    flipReducedMotion();
    await screen.findByTestId('leaflet-map');
    expect(screen.queryByText(de.map.initFailed)).toBeNull();
  });

  it('keeps an API error up even when the renderer preference flips', async () => {
    // Render with the globe selected so the flip genuinely reruns the
    // [renderer] effect — this test guards that the effect clears renderer
    // errors ONLY, so it must actually fire with an API error on screen.
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    render(
      <I18nProvider locale="de">
        <MapView tileConfig={{ provider: 'osm', renderer: 'globe' }} />
      </I18nProvider>,
    );

    // The API fails before any engine mounts: locations stays null, the
    // error gate renders, and no engine testid ever appears.
    await screen.findByText(de.map.initFailed);
    flipReducedMotion();
    // The flip reran the [renderer] effect with an API error on screen and
    // the gate still shows the message: the effect ran and cleared nothing
    // (source: 'api'). locations is still null, so the swap renders the
    // error gate rather than a mounted engine.
    expect(screen.getByText(de.map.initFailed)).toBeTruthy();
    expect(screen.queryByTestId('globe-map')).toBeNull();
    expect(screen.queryByTestId('leaflet-map')).toBeNull();
  });
});
