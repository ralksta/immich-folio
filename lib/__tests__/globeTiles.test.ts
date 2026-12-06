import { describe, expect, it } from 'vitest';
import { tileRequestTransform } from '../globeTiles';

/**
 * The globe's transformRequest rewrite (#945): tiles go through the dev-only
 * /api/tile-proxy when NEXT_PUBLIC_MAP_TILE_PROXY=1, everything else passes
 * through untouched. Extracted from GlobeMap.tsx so it stays testable without
 * a map.
 */
describe('tileRequestTransform (#945)', () => {
  it('rewrites an EOX-style tile URL to the proxy with path=', () => {
    expect(
      tileRequestTransform(
        'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/3/4/2.jpg',
      ),
    ).toEqual({
      url: '/api/tile-proxy?path=wmts%2F1.0.0%2Fs2cloudless-2020_3857%2Fdefault%2Fg%2F3%2F4%2F2.jpg',
    });
  });

  it('forwards an upstream key as its own key parameter', () => {
    const result = tileRequestTransform(
      'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=abc%2Fdef',
    );
    // URLSearchParams percent-encodes the template braces on the way through;
    // the server decodes them again, so the upstream path is unchanged.
    const params = new URLSearchParams(result.url.split('?')[1]);
    expect(params.get('path')).toBe('rastertiles/voyager/%7Bz%7D/%7Bx%7D/%7By%7D.png');
    expect(params.get('key')).toBe('abc/def');
  });

  it('leaves non-https URLs untouched (identity, as MapLibre requires a params object)', () => {
    expect(tileRequestTransform('/api/tile-proxy?path=x')).toEqual({
      url: '/api/tile-proxy?path=x',
    });
    expect(tileRequestTransform('blob:https://example.com/uuid')).toEqual({
      url: 'blob:https://example.com/uuid',
    });
    expect(tileRequestTransform('http://tiles.example.com/z/x/y.png')).toEqual({
      url: 'http://tiles.example.com/z/x/y.png',
    });
  });
});
