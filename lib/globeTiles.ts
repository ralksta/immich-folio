/**
 * Tile request rewriting for the MapLibre globe (#945).
 *
 * MapLibre hands every tile and glyph URL to `transformRequest`. The globe
 * reads this table, so the proxy rewrite lives here as a pure function:
 * unit-testable without a map, and one place to reason about what may leave
 * the origin.
 *
 * The proxy itself is app/api/tile-proxy/route.ts — dev-only (MAP_TILE_PROXY),
 * enabled client-side with NEXT_PUBLIC_MAP_TILE_PROXY in components/GlobeMap.tsx.
 */

/**
 * Rewrite an https URL into a same-origin `/api/tile-proxy` request: the URL's
 * path travels as `path=`, an upstream `key` query parameter is forwarded under
 * the same name (domain-restricted CARTO keys). Anything not https — the proxy
 * itself, blob workers, data URLs — is returned unchanged. MapLibre's
 * transformRequest contract requires a parameter object (never null), so the
 * "no rewrite" case is the identity `{ url }`. This is the exact behaviour of
 * the inline closure this replaced in GlobeMap.tsx.
 */
export function tileRequestTransform(url: string): { url: string } {
  if (!url.startsWith('https://')) return { url };
  const u = new URL(url);
  const params = new URLSearchParams({ path: u.pathname.slice(1) });
  const key = u.searchParams.get('key');
  if (key) params.set('key', key);
  return { url: `/api/tile-proxy?${params.toString()}` };
}
