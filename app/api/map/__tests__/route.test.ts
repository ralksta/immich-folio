import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  rlSuccess: true,
  locked: false,
  mapEnabled: true,
  precision: {} as Record<string, 'exact' | 'city' | 'region' | 'hidden'>,
  unlockedSubpages: new Set<string>(['public-sp']),
  unlockedAlbums: new Set<string>(['alb-open', 'alb-hidden-loc']),
  locations: [] as Array<{
    city: string;
    country: string;
    albums: Array<{
      id: string;
      name: string;
      slug: string;
      subpageSlug?: string;
      photoCount: number;
      latSum: number;
      lngSum: number;
      coverAssetId: string;
    }>;
  }>,
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: () => ({ success: mocks.rlSuccess, resetAt: Date.now() + 5000 }),
  getClientIp: () => '127.0.0.1',
  retryAfterSeconds: () => 5,
}));

vi.mock('@/lib/auth', () => ({
  siteLockResponse: () =>
    mocks.locked
      ? NextResponse.json(
          { error: 'locked' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } },
        )
      : null,
  isAuthenticated: (key: string, _getCookie: unknown, type = 'subpage') =>
    type === 'album' ? mocks.unlockedAlbums.has(key) : mocks.unlockedSubpages.has(key),
}));

vi.mock('@/lib/config', () => ({
  getConfig: () => ({
    map: mocks.mapEnabled,
    albumLocationPrecision: mocks.precision,
  }),
}));

vi.mock('@/lib/mapService', () => ({
  getMapData: vi.fn(async () => mocks.locations),
}));

vi.mock('@/lib/urls', () => ({
  imageUrl: (asset: { id: string }, size: string) => `/api/image/tok-${asset.id}?size=${size}`,
}));

vi.mock('@/lib/immich', () => ({
  ImmichUnavailableError: class ImmichUnavailableError extends Error {},
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));

import { GET } from '../route';
import { getMapData } from '@/lib/mapService';
import { ImmichUnavailableError } from '@/lib/immich';

const mockGetMapData = getMapData as unknown as ReturnType<typeof vi.fn>;

function call() {
  return GET(new NextRequest('http://localhost/api/map'));
}

describe('GET /api/map', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rlSuccess = true;
    mocks.locked = false;
    mocks.mapEnabled = true;
    mocks.precision = {};
    mocks.locations = [
      {
        city: 'Berlin',
        country: 'Germany',
        albums: [
          {
            id: 'alb-open',
            name: 'Open',
            slug: 'open',
            subpageSlug: 'public-sp',
            photoCount: 4,
            latSum: 52.52 * 4,
            lngSum: 13.4 * 4,
            coverAssetId: 'cover-1',
          },
          {
            id: 'alb-locked',
            name: 'Secret',
            slug: 'secret',
            subpageSlug: 'public-sp',
            photoCount: 10,
            latSum: 52.5 * 10,
            lngSum: 13.3 * 10,
            coverAssetId: 'cover-secret',
          },
          {
            id: 'alb-hidden-loc',
            name: 'Hidden Loc',
            slug: 'hidden-loc',
            photoCount: 2,
            latSum: 52.5 * 2,
            lngSum: 13.3 * 2,
            coverAssetId: 'cover-hidden',
          },
        ],
      },
    ];
  });

  it('enforces rate limiting and site lock', async () => {
    mocks.rlSuccess = false;
    expect((await call()).status).toBe(429);

    mocks.rlSuccess = true;
    mocks.locked = true;
    expect((await call()).status).toBe(401);
  });

  it('returns 404 when map is disabled and 503 when Immich is unavailable', async () => {
    mocks.mapEnabled = false;
    expect((await call()).status).toBe(404);

    mocks.mapEnabled = true;
    mockGetMapData.mockRejectedValueOnce(new ImmichUnavailableError('down'));
    const res = await call();
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('filters locked/hidden albums, computes precision, and sets private cache headers', async () => {
    mocks.precision = { 'alb-hidden-loc': 'hidden', 'alb-open': 'city' };
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=300, must-revalidate');

    const body = await res.json();
    expect(body).toHaveLength(1);
    expect(body[0].photoCount).toBe(4);
    expect(body[0].albums).toEqual([{ name: 'Open', url: '/public-sp/open' }]);
    expect(body[0].coverUrl).toBe('/api/image/tok-cover-1?size=thumbnail');
  });
});
