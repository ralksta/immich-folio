// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/components/I18nProvider';
import { GlobeMap } from '@/components/GlobeMap';
import { de } from '@/lib/i18n/locales/de';

/**
 * GlobeMap without a real MapLibre: the mocked module records what the
 * component wires up — worker URL, controls, markers, popups — so the smoke
 * contract (container, one marker per marker prop with its accessible name,
 * onReady, remove() on unmount, a single map across re-renders) is held
 * without a canvas. vi.hoisted because the mock factory runs before the
 * imports above and the tests need the recorded state back.
 */

const maplibregl = vi.hoisted(() => {
  const mapInstances: {
    removed: boolean;
    options: Record<string, unknown>;
    on(event: string, listener: () => void): void;
    remove(): void;
  }[] = [];
  const workerUrls: string[] = [];
  const popups: { maxWidth?: string; html?: string }[] = [];
  const readyListeners: (() => void)[] = [];

  class MockLngLatBounds {
    extend() {}
  }

  class MockPopup {
    html?: string;
    constructor(public options?: { maxWidth?: string }) {
      popups.push(this);
    }
    setHTML(html: string) {
      this.html = html;
      return this;
    }
  }

  class MockMarker {
    popup?: MockPopup;
    element: HTMLElement;
    // Real MapLibre takes { element } options and appends on addTo.
    constructor(options: { element: HTMLElement }) {
      this.element = options.element;
    }
    setLngLat() {
      return this;
    }
    addTo(map: { getCanvasContainer?: () => HTMLElement }) {
      const host = map.getCanvasContainer?.() ?? document.querySelector('.map-container');
      host?.appendChild(this.element);
      return this;
    }
    setPopup(popup: MockPopup) {
      this.popup = popup;
      return this;
    }
  }

  class MockGlobeControl {}

  class MockMap {
    removed = false;
    constructor(public options: Record<string, unknown>) {
      mapInstances.push(this);
    }
    on(_event: string, listener: () => void) {
      readyListeners.push(listener);
    }
    addControl(_control: unknown, _position?: string) {}
    jumpTo() {}
    fitBounds() {}
    remove() {
      this.removed = true;
    }
  }

  return {
    mapInstances,
    workerUrls,
    popups,
    setWorkerUrl: (url: string) => workerUrls.push(url),
    Map: MockMap,
    Marker: MockMarker,
    Popup: MockPopup,
    LngLatBounds: MockLngLatBounds,
    NavigationControl: class {
      _zoomInButton = document.createElement('button');
      _zoomOutButton = document.createElement('button');
    },
    GlobeControl: MockGlobeControl,
  };
});

vi.mock('maplibre-gl', () => maplibregl);

const { mapInstances, workerUrls, popups } = maplibregl;

const marker = (id: number) => ({
  lat: 54.16,
  lng: 15.39,
  html: `<div class="map-marker">${id}</div>`,
  label: `Stadt ${id}, Polen, ${id} Fotos`,
  popupHtml: `<div class="map-popup"><h3 class="map-popup__city">Stadt ${id}</h3></div>`,
});

beforeEach(() => {
  mapInstances.length = 0;
  workerUrls.length = 0;
  popups.length = 0;
});

afterEach(() => cleanup());

describe('GlobeMap smoke contract', () => {
  it('renders the container, one named marker per prop, and points the worker at public/', async () => {
    const onReady = vi.fn();
    const { container, unmount } = render(
      <I18nProvider locale="de">
        <GlobeMap markers={[marker(1), marker(2), marker(3)]} onReady={onReady} />
      </I18nProvider>,
    );

    const el = container.querySelector<HTMLElement>('.map-container');
    expect(el).not.toBeNull();
    expect(el!.getAttribute('data-map-tile-provider')).toBe('osm');
    expect(el!.getAttribute('data-map-filter-tiles')).toBe('true');

    await waitFor(() => expect(onReady).toHaveBeenCalled());

    // Same rule as Leaflet's assets (#699): the worker is served same-origin
    // from public/, version-less so it cannot drift from the postinstall copy.
    expect(workerUrls).toEqual(['/maplibre-gl-worker.mjs']);

    const markers = container.querySelectorAll('.map-marker-wrapper');
    expect(markers).toHaveLength(3);
    expect(markers[0].getAttribute('aria-label')).toBe('Stadt 1, Polen, 1 Fotos');
    // A marker with a popup is announced as activatable, like Leaflet's are.
    expect(markers[0].getAttribute('role')).toBe('button');

    // One popup per popup-bearing marker, carrying the caller's HTML.
    expect(popups).toHaveLength(3);
    expect(popups[0].html).toContain('map-popup__city');

    // MapLibre's globe button is English-only; the locale table names it from
    // the dictionary (GlobeControl re-reads it on every state change).
    const mapOptions = mapInstances[0].options;
    expect(mapOptions.locale).toMatchObject({
      'GlobeControl.Enable': de.map.globeToggle,
      'GlobeControl.Disable': de.map.globeToggle,
    });

    unmount();
    expect(mapInstances[0].removed).toBe(true);
  });

  it('guards against double init: a re-render never leaves two live maps', async () => {
    const { rerender, unmount } = render(
      <I18nProvider locale="de">
        <GlobeMap markers={[marker(1)]} />
      </I18nProvider>,
    );
    await waitFor(() => expect(mapInstances.length).toBe(1));

    // Same marker content → same JSON key → no rebuild at all.
    rerender(
      <I18nProvider locale="de">
        <GlobeMap markers={[marker(1)]} />
      </I18nProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mapInstances).toHaveLength(1);

    // Changed content may rebuild (one removed, one fresh), but never leaves
    // two live maps behind.
    rerender(
      <I18nProvider locale="de">
        <GlobeMap markers={[marker(1), marker(2)]} />
      </I18nProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mapInstances.filter((m) => !m.removed)).toHaveLength(1);
    unmount();
    expect(mapInstances.every((m) => m.removed)).toBe(true);
  });

  it('reports init failures through onError', async () => {
    const onError = vi.fn();
    const original = maplibregl.Map;
    maplibregl.Map = class {
      constructor() {
        throw new Error('webgl context lost');
      }
    } as unknown as typeof original;

    render(
      <I18nProvider locale="de">
        <GlobeMap markers={[]} onError={onError} />
      </I18nProvider>,
    );

    await waitFor(() => expect(onError).toHaveBeenCalled());
    maplibregl.Map = original;
  });
});
