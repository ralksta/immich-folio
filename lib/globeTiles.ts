/**
 * Tile request rewriting for the MapLibre globe (#945).
 *
 * MapLibre hands every tile and glyph URL to `transformRequest`. The globe
 * reads this table, so the proxy rewrite lives here as a pure function:
 * unit-testable without a map, and one place to reason about what may leave
 * the origin.
 *
 * The proxy itself is app/api/tile-proxy/route.ts — dev-only (MAP_TILE_PROXY),
 * enabled client-side with NEXT_PUBLIC_MAP_TILE_PROXY in components/GlobeMap.tsx,
 * guarded by shouldUseTileProxy() below. The referrerPolicy pin applies
 * regardless of the guard: proxy rewrite or not, every request states it.
 */

/**
 * Whether the globe may route tiles through the same-origin proxy. NEXT_PUBLIC_*
 * vars are inlined into the client bundle at build time, so a production build
 * made with NEXT_PUBLIC_MAP_TILE_PROXY=1 would ship JavaScript pointing every
 * tile at /api/tile-proxy — which 404s in production (the route is dev-only).
 * Gating on NODE_ENV at runtime breaks that: in a production bundle NODE_ENV is
 * 'production' regardless of how the machine was configured, so the inlined
 * flag never activates the rewrite there. It stays available in development
 * and tests, where the sandbox/corporate-proxy scenario it solves is real.
 */
export function shouldUseTileProxy(nodeEnv: string | undefined, flag: string | undefined): boolean {
  return nodeEnv !== 'production' && flag === '1';
}

/**
 * Rewrite an https URL into a same-origin `/api/tile-proxy` request: the URL's
 * path travels as `path=`, an upstream `key` query parameter is forwarded under
 * the same name (domain-restricted CARTO keys). Anything not https — the proxy
 * itself, blob workers, data URLs — is returned unchanged (identity URL, same
 * policy).
 *
 * Every result carries `referrerPolicy: 'strict-origin-when-cross-origin'`,
 * matching LeafletMap's tile layer (#851): a reverse proxy in front of the site
 * can replace the page's Referrer-Policy with one that sends nothing
 * cross-origin, and MapLibre sets no default of its own — tile requests would
 * then omit the Referer that OSM's tile usage policy and domain-restricted
 * CARTO keys rely on. Because this pins the policy on every request, the
 * function is installed unconditionally in GlobeMap, with or without the
 * proxy rewrite.
 */
export function globeTileRequestTransform(url: string): {
  url: string;
  referrerPolicy: 'strict-origin-when-cross-origin';
} {
  const referrerPolicy = 'strict-origin-when-cross-origin' as const;
  if (!url.startsWith('https://')) return { url, referrerPolicy };
  const u = new URL(url);
  const params = new URLSearchParams({ path: u.pathname.slice(1) });
  const key = u.searchParams.get('key');
  if (key) params.set('key', key);
  return { url: `/api/tile-proxy?${params.toString()}`, referrerPolicy };
}
