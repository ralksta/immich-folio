import { describe, expect, it } from 'vitest';
import { shouldUseTileProxy, globeTileRequestTransform } from '../globeTiles';

/**
 * The globe's transformRequest (#945): tiles go through the dev-only
 * /api/tile-proxy when NEXT_PUBLIC_MAP_TILE_PROXY=1, everything else passes
 * through with its URL untouched. Every result — rewrite or identity — carries
 * the explicit referrerPolicy, matching LeafletMap's tile layer (#851): the
 * library sets no default, so without it tile requests inherit the document
 * policy, which a reverse proxy can replace with one that sends no Referer
 * cross-origin. Extracted into lib/globeTiles.ts so it stays testable without
 * a map.
 */
describe('globeTileRequestTransform (#945)', () => {
  it('rewrites an EOX-style tile URL to the proxy with path=', () => {
    expect(
      globeTileRequestTransform(
        'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/3/4/2.jpg',
      ),
    ).toEqual({
      url: '/api/tile-proxy?path=wmts%2F1.0.0%2Fs2cloudless-2020_3857%2Fdefault%2Fg%2F3%2F4%2F2.jpg',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
  });

  it('forwards an upstream key as its own key parameter', () => {
    const result = globeTileRequestTransform(
      'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=abc%2Fdef',
    );
    // URLSearchParams percent-encodes the template braces on the way through;
    // the server decodes them again, so the upstream path is unchanged.
    const params = new URLSearchParams(result.url.split('?')[1]);
    expect(params.get('path')).toBe('rastertiles/voyager/%7Bz%7D/%7Bx%7D/%7By%7D.png');
    expect(params.get('key')).toBe('abc/def');
    expect(result.referrerPolicy).toBe('strict-origin-when-cross-origin');
  });

  it('leaves non-https URLs untouched (identity, as MapLibre requires a params object)', () => {
    expect(globeTileRequestTransform('/api/tile-proxy?path=x')).toEqual({
      url: '/api/tile-proxy?path=x',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    expect(globeTileRequestTransform('blob:https://example.com/uuid')).toEqual({
      url: 'blob:https://example.com/uuid',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    expect(globeTileRequestTransform('http://tiles.example.com/z/x/y.png')).toEqual({
      url: 'http://tiles.example.com/z/x/y.png',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
  });
});

/*
 * shouldUseTileProxy (#945): NEXT_PUBLIC_* vars are inlined at build time, so
 * a production build on a machine with the flag set must still refuse the
 * proxy rewrite — the route does not exist there. The runtime NODE_ENV value
 * in a production bundle is always 'production', which makes it a usable
 * guard; these cases cover the matrix from the review thread. The guard only
 * decides the URL rewrite — the referrerPolicy pin applies either way.
 */
describe('shouldUseTileProxy (#945)', () => {
  it('enables the proxy in development when the flag is set', () => {
    expect(shouldUseTileProxy('development', '1')).toBe(true);
  });

  it('enables the proxy in test when the flag is set', () => {
    expect(shouldUseTileProxy('test', '1')).toBe(true);
  });

  it('never enables the proxy in production, even with the flag set', () => {
    expect(shouldUseTileProxy('production', '1')).toBe(false);
  });

  it('stays off without the flag, regardless of environment', () => {
    expect(shouldUseTileProxy('development', undefined)).toBe(false);
    expect(shouldUseTileProxy('production', undefined)).toBe(false);
  });
});
