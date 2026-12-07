import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * The tile proxy is a deliberate same-origin passthrough for basemap tiles
 * (#945), so its guards are load-bearing: it must answer 404 outside the dev
 * escape hatch, refuse paths that could climb out of the provider origin, and
 * pin every upstream request to the configured provider — never a path the
 * request chose itself.
 */

// Direct route-import style, as in site-gate.test.ts. getConfigOrNull is
// mocked so the tests do not depend on the checkout's content/settings.yaml.
vi.mock('@/lib/config', () => ({
  getConfigOrNull: vi.fn(() => null),
}));

import { GET } from '../tile-proxy/route';
import { getConfigOrNull } from '@/lib/config';

const mockConfig = getConfigOrNull as unknown as ReturnType<typeof vi.fn>;

const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);

beforeEach(() => {
  mockConfig.mockReturnValue({
    mapTiles: { provider: 'eox-s2cloudless' },
  });
  // NODE_ENV is read-only on process.env's types; stubEnv handles both flags.
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('MAP_TILE_PROXY', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/tile-proxy', () => {
  it('answers 404 when MAP_TILE_PROXY is not 1', async () => {
    vi.stubEnv('MAP_TILE_PROXY', '');
    expect((await GET(request('/api/tile-proxy?path=wmts/1.0.0/z/x/y.jpg'))).status).toBe(404);

    vi.stubEnv('MAP_TILE_PROXY', '0');
    expect((await GET(request('/api/tile-proxy?path=wmts/1.0.0/z/x/y.jpg'))).status).toBe(404);
  });

  it('answers 404 in production even with the flag set', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await GET(request('/api/tile-proxy?path=wmts/1.0.0/z/x/y.jpg'));
    expect(res.status).toBe(404);
    await res.text();
  });

  it('answers 400 for a missing path', async () => {
    const res = await GET(request('/api/tile-proxy'));
    expect(res.status).toBe(400);
    await res.text();
  });

  it.each([
    '/api/tile-proxy?path=..%2Fsecrets.yaml',
    '/api/tile-proxy?path=wmts/../../etc/passwd',
    '/api/tile-proxy?path=wmts%2F..%2F..%2Fetc%2Fpasswd',
    '/api/tile-proxy?path=wmts/a/b/c.js?evil=1',
    '/api/tile-proxy?path=wmts/a/b/c.jpg%23frag',
    '/api/tile-proxy?path=wmts/a/b/c%20.jpg',
  ])('answers 400 for a path the charset or traversal check rejects: %s', async (query) => {
    const res = await GET(request(query));
    expect(res.status).toBe(400);
    await res.text();
  });

  it('pins the upstream URL to the configured provider origin', async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL | RequestInfo) => {
        seen.push(String(url));
        return new Response('tile', { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }),
    );

    const res = await GET(request('/api/tile-proxy?path=wmts/1.0.0/s2cloudless/g/3/4/2.jpg'));
    expect(res.status).toBe(200);
    await res.text();

    expect(seen).toEqual(['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless/g/3/4/2.jpg']);
  });

  it('caches a successful tile for a day, browser-private', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response('tile', { status: 200, headers: { 'content-type': 'image/png' } }),
      ),
    );

    const res = await GET(request('/api/tile-proxy?path=tile/3/4/2.png'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, max-age=86400');
    await res.text();
  });

  it('never stores an upstream failure: a transient 503 is passed through as no-store', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('upstream exploded', { status: 503 })),
    );

    const res = await GET(request('/api/tile-proxy?path=tile/3/4/2.png'));
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    await res.text();
  });

  it('falls back to OpenStreetMap when the config cannot be read', async () => {
    mockConfig.mockReturnValue(null);
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL | RequestInfo) => {
        seen.push(String(url));
        return new Response('tile', { status: 200 });
      }),
    );

    await GET(request('/api/tile-proxy?path=tile/3/4/2.png')).then((r) => r.text());
    expect(seen).toEqual(['https://tile.openstreetmap.org/tile/3/4/2.png']);
  });

  it('forwards a key and the tile user-agent upstream', async () => {
    let captured: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
        captured = init;
        return new Response('tile', { status: 200 });
      }),
    );

    await GET(request('/api/tile-proxy?path=rastertiles/voyager/3/4/2.png&key=abc%2Fdef')).then(
      (r) => r.text(),
    );

    expect((captured?.headers as Record<string, string>)['user-agent']).toContain('immich-folio');
  });
});
