import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { ReactNode } from 'react';

/**
 * The share card prints its URL's text on the site's own domain. Only text
 * the site signed itself (lib/ogImage.ts) may reach it; any other URL gets the
 * plain site card.
 */

const config: {
  authSecret: string;
  siteTitle: string;
  theme: { accent: string; accentDark?: string; accentLight?: string };
  sitePassword: string | undefined;
  colorMode?: 'dark' | 'light' | 'auto';
} = {
  authSecret: 'test-secret-that-is-at-least-32-chars-long',
  siteTitle: 'Jane Doe Photography',
  theme: { accent: '#e60012' },
  sitePassword: undefined,
};

vi.mock('@/lib/config', () => ({
  getConfig: () => config,
  getConfigOrNull: () => config,
}));

let rendered: ReactNode = null;
vi.mock('next/og', () => ({
  ImageResponse: class {
    status = 200;
    headers: Headers;
    constructor(element: ReactNode, init?: { headers?: HeadersInit }) {
      rendered = element;
      this.headers = new Headers(init?.headers);
    }
  },
}));

const assetMocks = vi.hoisted(() => ({
  published: new Set(['asset-published-1']),
  bytes: Buffer.alloc(0),
  contentType: 'image/jpeg',
}));

vi.mock('@/lib/tokens', () => ({
  decodeAssetId: (token: string) => (token === 'tok-1' ? 'asset-published-1' : 'asset-hidden-1'),
}));

vi.mock('@/lib/publishedAssets', () => ({
  isPublishedAsset: async (id: string) => assetMocks.published.has(id),
}));

vi.mock('@/lib/immich', () => ({
  immich: {
    streamAsset: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(assetMocks.bytes);
          controller.close();
        },
      }),
      contentType: assetMocks.contentType,
      contentLength: String(assetMocks.bytes.length),
    }),
  },
}));

const { GET } = await import('../route');
const { ogImageUrl, ogPhotoImageUrl, detectImageOrientation } = await import('@/lib/ogImage');
const { authenticate } = await import('@/lib/auth');

/** Every non-empty string in the rendered card, in order. */
function textOf(node: ReactNode): string[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (node === '') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(textOf);
  if (typeof node === 'object' && 'props' in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return [];
}

async function cardText(path: string): Promise<string[]> {
  rendered = null;
  const res = await GET(new NextRequest(`http://localhost${path}`) as never);
  expect(res.status).toBe(200);
  return textOf(rendered);
}

describe('GET /api/og', () => {
  it('renders text the site signed', async () => {
    const text = await cardText(ogImageUrl('Iceland 2024', '42 photos'));
    expect(text).toEqual(['Iceland 2024', '42 photos']);
  });

  it('ignores an unsigned title and shows the site title', async () => {
    const text = await cardText(
      `/api/og?title=${encodeURIComponent('Your account is locked — call +1 555 0100')}`,
    );
    expect(text).toEqual(['Jane Doe Photography']);
  });

  it('ignores text whose signature belongs to other text', async () => {
    const url = new URL(ogImageUrl('Iceland 2024', '42 photos'), 'http://localhost');
    url.searchParams.set('subtitle', 'send your password to evil.example');
    const text = await cardText(url.pathname + url.search);
    expect(text).toEqual(['Jane Doe Photography']);
  });

  it('keeps a signature intact across non-ASCII text and truncation', async () => {
    const long = '家族相册 🏔️ '.repeat(40);
    const text = await cardText(ogImageUrl(long));
    expect(text).toHaveLength(1);
    expect(text[0]).not.toBe('Jane Doe Photography');
    expect(Array.from(text[0]).length).toBe(200);
  });

  it('renders a signed single-photo card with overlay title and respects portrait orientation', async () => {
    // 1x1 valid PNG (89 50 4E 47 ...) with IHDR width=400, height=600 (portrait)
    const ihdr = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(ihdr, 0);
    ihdr.writeUInt32BE(400, 16);
    ihdr.writeUInt32BE(600, 20);
    assetMocks.bytes = ihdr;
    assetMocks.contentType = 'image/png';

    expect(detectImageOrientation(ihdr, 'image/png')).toBe('portrait');

    rendered = null;
    const res = await GET(
      new NextRequest(
        `http://localhost${ogPhotoImageUrl('tok-1', 'Ostsee 2026', 'Jane Doe Photography')}`,
      ) as never,
    );
    expect(res.status).toBe(200);
    expect(textOf(rendered)).toEqual(['Ostsee 2026', 'Jane Doe Photography']);
  });

  it('does not render photo or signed title for an unpublished asset token', async () => {
    const text = await cardText(ogPhotoImageUrl('tok-hidden', 'Secret Album', 'Secret Sub'));
    expect(text).toEqual(['Jane Doe Photography']);
  });

  it('embeds the darkroom backdrop data URI on typographic cards', async () => {
    function imgSrcs(node: ReactNode): string[] {
      if (!node || typeof node !== 'object') return [];
      if (Array.isArray(node)) return node.flatMap(imgSrcs);
      if ('type' in node && 'props' in node) {
        const el = node as { type: unknown; props: { src?: string; children?: ReactNode } };
        const own = el.type === 'img' && typeof el.props.src === 'string' ? [el.props.src] : [];
        return [...own, ...imgSrcs(el.props.children)];
      }
      return [];
    }

    rendered = null;
    const res = await GET(
      new NextRequest(`http://localhost${ogImageUrl('Iceland 2024')}`) as never,
    );
    expect(res.status).toBe(200);
    const srcs = imgSrcs(rendered);
    expect(srcs.some((src) => src.startsWith('data:image/jpeg;base64,'))).toBe(true);
  });

  it('uses the light backdrop and light palette when colorMode is light', async () => {
    function collectBackdropAndStyles(node: ReactNode): {
      srcs: string[];
      colors: string[];
    } {
      if (!node || typeof node !== 'object') return { srcs: [], colors: [] };
      if (Array.isArray(node)) {
        return node.reduce<{ srcs: string[]; colors: string[] }>(
          (acc, child) => {
            const sub = collectBackdropAndStyles(child);
            return { srcs: [...acc.srcs, ...sub.srcs], colors: [...acc.colors, ...sub.colors] };
          },
          { srcs: [], colors: [] },
        );
      }
      if ('type' in node && 'props' in node) {
        const el = node as {
          type: unknown;
          props: {
            src?: string;
            style?: { backgroundColor?: string; color?: string };
            children?: ReactNode;
          };
        };
        const srcs = el.type === 'img' && typeof el.props.src === 'string' ? [el.props.src] : [];
        const colors = [el.props.style?.backgroundColor, el.props.style?.color].filter(
          (c): c is string => typeof c === 'string',
        );
        const sub = collectBackdropAndStyles(el.props.children);
        return { srcs: [...srcs, ...sub.srcs], colors: [...colors, ...sub.colors] };
      }
      return { srcs: [], colors: [] };
    }

    const fs = await import('node:fs');
    const path = await import('node:path');
    const expectedLightUri = `data:image/jpeg;base64,${fs
      .readFileSync(path.join(process.cwd(), 'public', 'og-backdrop-light.jpg'))
      .toString('base64')}`;

    config.colorMode = 'light';
    try {
      rendered = null;
      const res = await GET(
        new NextRequest(`http://localhost${ogImageUrl('Iceland 2024')}`) as never,
      );
      expect(res.status).toBe(200);
      const { srcs, colors } = collectBackdropAndStyles(rendered);
      expect(srcs).toContain(expectedLightUri);
      expect(colors).toContain('#f5f4f0');
      expect(colors).toContain('#141414');
    } finally {
      config.colorMode = undefined;
    }
  });

  it('uses public caching without sitePassword and private, no-store + Vary: Cookie with sitePassword', async () => {
    // 1. Public typographic card
    const pubTypo = await GET(
      new NextRequest(`http://localhost${ogImageUrl('Iceland 2024')}`) as never,
    );
    expect(pubTypo.headers.get('Cache-Control')).toBe('public, max-age=86400, s-maxage=86400');
    expect(pubTypo.headers.get('Vary')).toBeNull();

    // 2. Public photo card
    const ihdr = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(ihdr, 0);
    ihdr.writeUInt32BE(600, 16);
    ihdr.writeUInt32BE(400, 20);
    assetMocks.bytes = ihdr;
    assetMocks.contentType = 'image/png';
    const pubPhoto = await GET(
      new NextRequest(
        `http://localhost${ogPhotoImageUrl('tok-1', 'Ostsee 2026', 'Jane Doe Photography')}`,
      ) as never,
    );
    expect(pubPhoto.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, stale-while-revalidate=86400',
    );
    expect(pubPhoto.headers.get('Vary')).toBeNull();

    // 3. Protected site with sitePassword active
    config.sitePassword = 'site-secret-password';
    try {
      const setCookie = await authenticate('site', 'site-secret-password', 'site', false);
      const cookiePair = setCookie!.split(';')[0];

      const privTypo = await GET(
        new NextRequest(`http://localhost${ogImageUrl('Iceland 2024')}`, {
          headers: { cookie: cookiePair },
        }) as never,
      );
      expect(privTypo.status).toBe(200);
      expect(privTypo.headers.get('Cache-Control')).toBe('private, no-store');
      expect(privTypo.headers.get('Vary')).toBe('Cookie');

      const privPhoto = await GET(
        new NextRequest(
          `http://localhost${ogPhotoImageUrl('tok-1', 'Ostsee 2026', 'Jane Doe Photography')}`,
          { headers: { cookie: cookiePair } },
        ) as never,
      );
      expect(privPhoto.status).toBe(200);
      expect(privPhoto.headers.get('Cache-Control')).toBe('private, no-store');
      expect(privPhoto.headers.get('Vary')).toBe('Cookie');
    } finally {
      config.sitePassword = undefined;
    }
  });
});
