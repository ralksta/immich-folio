import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  rlSuccess: true,
  googleCss: '/* google css */' as string | null,
  fontBytes: new Uint8Array([0x77, 0x4f, 0x46, 0x32]) as Uint8Array | null,
}));

vi.mock('@/lib/config', () => ({
  getConfig: () => ({ rateLimitRpm: 1500 }),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: () => ({ success: mocks.rlSuccess, resetAt: Date.now() + 5000 }),
  getClientIp: () => '127.0.0.1',
  retryAfterSeconds: () => 5,
}));

vi.mock('@/lib/fonts', () => ({
  parseFamilies: (raw: string[]) => (raw.length && raw[0] !== 'bad!' ? raw : null),
  getGoogleCss: vi.fn(async () => mocks.googleCss),
  rewriteCss: (css: string) => `${css} /* rewritten */`,
  getFontFile: vi.fn(async () => mocks.fontBytes),
}));

import { GET as getCss } from '../css/route';
import { GET as getFile } from '../file/[name]/route';

describe('/api/fonts/*', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rlSuccess = true;
    mocks.googleCss = '/* google css */';
    mocks.fontBytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32]);
  });

  it('handles /api/fonts/css rate limits, invalid families, upstream outage, and success', async () => {
    mocks.rlSuccess = false;
    const limited = await getCss(new NextRequest('http://localhost/api/fonts/css?family=Inter'));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Cache-Control')).toBe('no-store');

    mocks.rlSuccess = true;
    const bad = await getCss(new NextRequest('http://localhost/api/fonts/css?family=bad!'));
    expect(bad.status).toBe(400);
    expect(bad.headers.get('Cache-Control')).toBe('no-store');

    mocks.googleCss = null;
    const fallback = await getCss(new NextRequest('http://localhost/api/fonts/css?family=Inter'));
    expect(fallback.status).toBe(200);
    expect(fallback.headers.get('Cache-Control')).toBe('public, max-age=300');

    mocks.googleCss = 'body{}';
    const ok = await getCss(new NextRequest('http://localhost/api/fonts/css?family=Inter'));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=86400');
    expect(await ok.text()).toBe('body{} /* rewritten */');
  });

  it('handles /api/fonts/file/[name] rate limits, 404, and immutable woff2 responses', async () => {
    mocks.rlSuccess = false;
    const limited = await getFile(new NextRequest('http://localhost/api/fonts/file/abc.woff2'), {
      params: Promise.resolve({ name: 'abc.woff2' }),
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Cache-Control')).toBe('no-store');

    mocks.rlSuccess = true;
    mocks.fontBytes = null;
    const missing = await getFile(
      new NextRequest('http://localhost/api/fonts/file/missing.woff2'),
      {
        params: Promise.resolve({ name: 'missing.woff2' }),
      },
    );
    expect(missing.status).toBe(404);
    expect(missing.headers.get('Cache-Control')).toBe('no-store');

    mocks.fontBytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32]);
    const ok = await getFile(new NextRequest('http://localhost/api/fonts/file/abc.woff2'), {
      params: Promise.resolve({ name: 'abc.woff2' }),
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Content-Type')).toBe('font/woff2');
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
  });
});
