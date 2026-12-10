import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  installed: false,
  validToken: true,
  rlSuccess: true,
  completeResult: { galleryWritten: true, settingsWritten: true },
}));

vi.mock('@/lib/install', () => ({
  isInstalled: () => mocks.installed,
  validateSetupToken: (token: string | null) => mocks.validToken && token === 'valid-tok',
  resolveInstallConnection: (apiUrl: string, apiKey: string) => ({
    apiUrl: apiUrl.trim(),
    apiKey: apiKey.trim(),
  }),
  normalizeApiBase: (url: string) =>
    url.startsWith('http://') || url.startsWith('https://') ? `${url.replace(/\/+$/, '')}/api` : '',
  completeInstall: vi.fn(async () => mocks.completeResult),
}));

vi.mock('@/lib/config', () => ({
  invalidateConfigCache: vi.fn(),
}));

vi.mock('@/lib/immich', () => ({
  immich: { invalidateAll: vi.fn() },
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(() => ({ success: mocks.rlSuccess, resetAt: Date.now() + 5000 })),
  getClientIp: () => '127.0.0.1',
  retryAfterSeconds: () => 5,
}));

import { POST } from '../route';
import { completeInstall } from '@/lib/install';
import { invalidateConfigCache } from '@/lib/config';
import { immich } from '@/lib/immich';
import { revalidatePath } from 'next/cache';

function call(body: unknown, token = 'valid-tok') {
  return POST(
    new NextRequest(`http://localhost/api/install?token=${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? 'not-json' : JSON.stringify(body),
    }),
  );
}

describe('POST /api/install', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.installed = false;
    mocks.validToken = true;
    mocks.rlSuccess = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/server/ping')) return new Response('{}', { status: 200 });
        if (url.endsWith('/albums')) {
          return new Response(
            JSON.stringify([
              {
                id: '11111111-1111-1111-1111-111111111111',
                albumThumbnailAssetId: '22222222-2222-2222-2222-222222222222',
              },
            ]),
            { status: 200 },
          );
        }
        return new Response(null, { status: 404 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refuses when already installed or setup token is invalid', async () => {
    mocks.installed = true;
    expect((await call({})).status).toBe(403);

    mocks.installed = false;
    mocks.validToken = false;
    expect((await call({}, 'wrong')).status).toBe(403);
  });

  it('returns 429 when rate limited', async () => {
    mocks.rlSuccess = false;
    const res = await call({});
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('5');
  });

  it('validates body, credentials, URL, and adminPassword length', async () => {
    expect((await call(undefined)).status).toBe(400);
    expect((await call({ apiUrl: '', apiKey: '' })).status).toBe(400);
    expect((await call({ apiUrl: 'not-a-url', apiKey: 'k' })).status).toBe(400);
    expect(
      (
        await call({
          apiUrl: 'https://immich.example',
          apiKey: 'k',
          adminPassword: 'a'.repeat(1025),
        })
      ).status,
    ).toBe(400);
  });

  it('returns 502 when Immich ping rejects or fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 })),
    );
    expect((await call({ apiUrl: 'https://immich.example', apiKey: 'bad' })).status).toBe(502);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
    );
    expect((await call({ apiUrl: 'https://immich.example', apiKey: 'bad' })).status).toBe(502);
  });

  it('completes install, invalidates caches, and revalidates layout', async () => {
    const res = await call({
      apiUrl: 'https://immich.example',
      apiKey: 'secret-key',
      siteTitle: 'Studio',
      albums: ['11111111-1111-1111-1111-111111111111', 'not-a-uuid'],
      adminPassword: 'admin-password',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      galleryWritten: true,
      settingsWritten: true,
    });
    expect(completeInstall).toHaveBeenCalledWith(
      expect.objectContaining({
        albums: ['11111111-1111-1111-1111-111111111111'],
        hero: ['22222222-2222-2222-2222-222222222222'],
      }),
    );
    expect(invalidateConfigCache).toHaveBeenCalledOnce();
    expect(immich.invalidateAll).toHaveBeenCalledOnce();
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
  });
});
