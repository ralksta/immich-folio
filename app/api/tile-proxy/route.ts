/**
 * Dev-only tile proxy: streams remote map tiles through this origin so the
 * globe works in environments that block cross-origin fetch (corporate
 * proxies, some sandboxes). Enabled with MAP_TILE_PROXY=1 in .env.local.
 *
 * Production needs no proxy: OSM and CARTO send access-control-allow-origin
 * headers, and the CSP connect-src already names the tile host (#945). It
 * therefore hard-fails there — also when MAP_TILE_PROXY=1 slips into a
 * production environment — so the route can never become an open same-origin
 * relay for whatever fits the path pattern.
 */
import { NextRequest } from 'next/server';
import { getConfigOrNull } from '@/lib/config';
import { getMapTileLayerOptions } from '@/lib/mapTiles';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === 'production' || process.env.MAP_TILE_PROXY !== '1') {
    return new Response('Tile proxy is disabled', { status: 404 });
  }

  const tilePath = request.nextUrl.searchParams.get('path');
  const apiKey = request.nextUrl.searchParams.get('key');
  if (!tilePath || !/^[0-9a-zA-Z/._@-]+$/.test(tilePath) || tilePath.includes('..')) {
    return new Response('Invalid tile path', { status: 400 });
  }

  // Null-tolerant read: a config that cannot be parsed must not turn the
  // proxy into a 500 on every tile request (same reasoning as the site gate
  // comment in proxy.ts) — it just has no provider to pin, so the request
  // fails below instead.
  const options = getMapTileLayerOptions(getConfigOrNull()?.mapTiles);
  // {z}/{x}/{y} are inside the path; the provider template supplies the origin.
  const origin = new URL(options.url).origin;
  const upstreamUrl = new URL(`${origin}/${tilePath}`);
  if (apiKey) upstreamUrl.searchParams.set('key', apiKey);
  const upstream = await fetch(upstreamUrl, {
    headers: {
      // OSM's tile policy blocks requests without a descriptive User-Agent
      // (https://operations.osmf.org/pages/tile-usage-policy).
      'user-agent': 'immich-folio-dev/0.1 (local development; contact: admin@example.com)',
      ...(process.env.MAP_TILE_PROXY_REFERER
        ? { referer: process.env.MAP_TILE_PROXY_REFERER }
        : {}),
    },
  });

  // Successful tiles cache for a day (browser-private). Upstream failures
  // must not stick: a transient 4xx/5xx cached for a day would blank the map
  // until the cache expired, so those are never stored.
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'image/png',
      'cache-control': upstream.ok ? 'private, max-age=86400' : 'no-store',
    },
  });
}
