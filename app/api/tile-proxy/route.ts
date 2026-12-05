/**
 * Dev-only tile proxy: streams remote map tiles through this origin so the
 * globe works in environments that block cross-origin fetch (corporate
 * proxies, some sandboxes). Enabled with MAP_TILE_PROXY=1 in .env.local.
 *
 * Production needs no proxy: OSM and CARTO send access-control-allow-origin
 * headers, and the CSP connect-src already names the tile host (#945).
 */
import { NextRequest } from 'next/server';
import { getConfig } from '@/lib/config';
import { getMapTileLayerOptions } from '@/lib/mapTiles';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (process.env.MAP_TILE_PROXY !== '1') {
    return new Response('Tile proxy is disabled', { status: 404 });
  }

  const tilePath = request.nextUrl.searchParams.get('path');
  const apiKey = request.nextUrl.searchParams.get('key');
  if (!tilePath || !/^[0-9a-zA-Z/._@-]+$/.test(tilePath) || tilePath.includes('..')) {
    return new Response('Invalid tile path', { status: 400 });
  }

  const options = getMapTileLayerOptions(getConfig()?.mapTiles);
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

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'image/png',
      'cache-control': 'private, max-age=86400',
    },
  });
}
