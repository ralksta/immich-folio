import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AppConfig } from '@/lib/config/schema';

const mocks = vi.hoisted(() => ({
  getAlbumAssetsRaw: vi.fn(),
  getAssetInfo: vi.fn(),
}));

vi.mock('@/lib/immich', () => ({
  immich: {
    getAlbumAssetsRaw: mocks.getAlbumAssetsRaw,
    getAssetInfo: mocks.getAssetInfo,
  },
}));

vi.mock('@/lib/urls', () => ({
  imageUrl: (asset: string | { id: string }, size = 'preview') =>
    `/api/image/tok:${typeof asset === 'string' ? asset : asset.id}?size=${size}`,
}));

import { pickPublicLoginPhoto, publicLoginAlbumIds } from '@/lib/admin/loginPhoto';

function baseConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    immich: { apiUrl: 'http://immich.local:2283', apiKey: 'key' },
    authSecret: 'x'.repeat(32),
    albums: ['pub-standalone', 'pub-sub'],
    standaloneAlbums: ['pub-standalone', 'hidden-standalone', 'locked-standalone'],
    hiddenAlbums: ['hidden-standalone'],
    albumSlugs: {},
    subpages: [
      {
        name: 'Public',
        slug: 'public',
        albumIds: ['pub-sub', 'locked-in-sub'],
        enabled: true,
      },
      {
        name: 'Hidden',
        slug: 'hidden',
        albumIds: ['hidden-sub-album'],
        hidden: true,
      },
      {
        name: 'Disabled',
        slug: 'disabled',
        albumIds: ['disabled-sub-album'],
        enabled: false,
      },
      {
        name: 'Locked',
        slug: 'locked',
        albumIds: ['locked-sub-album'],
        password: 'secret',
      },
    ],
    nav: [],
    siteTitle: 'Test Folio',
    siteSubtitle: '',
    lang: 'en',
    seo: {
      title: 'Test Folio',
      description: '',
      titleTemplate: '%s',
      noIndex: false,
      noFollow: false,
      license: '',
    },
    siteUrl: null,
    siteUrlSource: 'none',
    heroImages: ['hero-1'],
    colorMode: 'dark',
    exifOnHover: false,
    exif: {
      onHover: false,
      camera: false,
      lens: false,
      exposure: false,
      date: false,
      location: false,
      caption: false,
    },
    grid: { columns: 3, gap: 16, aspectRatio: 'auto', layout: 'masonry' },
    gridGapExplicit: false,
    theme: {
      preset: 'studio-modern',
      accent: '#e60012',
      fonts: { heading: 'Archivo', body: 'Archivo', caption: 'IBM Plex Mono' },
      radius: 0,
      photoFrame: 'none',
      grain: false,
      headerDot: true,
      heroStyle: 'split',
    },
    footer: null,
    legal: { enabled: false, name: '', address: '', zipCity: '', country: '' },
    contact: { enabled: false, retentionDays: 30 },
    privacy: { enabled: false },
    map: false,
    mapTiles: { provider: 'osm' },
    transitions: true,
    scrollToTop: true,
    analytics: false,
    proofing: { enabled: false, allowMailto: false },
    aboutEnabled: false,
    zoom: false,
    albumOverrides: {},
    albumDescriptions: {},
    albumPasswords: {
      'locked-standalone': 'pw-1',
      'locked-in-sub': 'pw-2',
    },
    albumHeroImages: {},
    albumSortModes: {},
    albumManualOrders: {},
    albumGrids: {},
    albumCoverPositions: {},
    albumDownloads: {},
    standaloneAlbumZoom: {},
    albumLocationPrecision: {},
    navLinks: [],
    cacheTtl: 300,
    staleMaxAge: 86400,
    immichTimeoutMs: 10000,
    rateLimitRpm: 1500,
    trustedProxyHops: 0,
    sitePassword: '',
    ...overrides,
  } as AppConfig;
}

describe('publicLoginAlbumIds', () => {
  it('excludes hidden, disabled, and password-protected albums and subpages', () => {
    expect(publicLoginAlbumIds(baseConfig())).toEqual(['pub-standalone', 'pub-sub']);
  });

  it('returns empty array when sitePassword or needsSetup is active', () => {
    expect(publicLoginAlbumIds(baseConfig({ sitePassword: 'locked' }))).toEqual([]);
    expect(publicLoginAlbumIds(baseConfig({ needsSetup: true }))).toEqual([]);
  });
});

describe('pickPublicLoginPhoto', () => {
  beforeEach(() => {
    mocks.getAlbumAssetsRaw.mockReset();
    mocks.getAssetInfo.mockReset();
  });

  it('returns null when config is null or sitePassword is set', async () => {
    expect(await pickPublicLoginPhoto(null)).toBeNull();
    expect(await pickPublicLoginPhoto(baseConfig({ sitePassword: 'secret' }))).toBeNull();
    expect(mocks.getAlbumAssetsRaw).not.toHaveBeenCalled();
  });

  it('filters out VIDEO assets and returns an opaque preview URL for an IMAGE asset', async () => {
    mocks.getAlbumAssetsRaw.mockResolvedValue([
      { id: 'vid-1', type: 'VIDEO' },
      { id: 'img-1', type: 'IMAGE' },
    ]);

    const url = await pickPublicLoginPhoto(baseConfig(), () => 0);
    expect(mocks.getAlbumAssetsRaw).toHaveBeenCalledWith('pub-standalone');
    expect(url).toBe('/api/image/tok:img-1?size=preview');
  });

  it('falls back to heroImages when public albums yield no images', async () => {
    mocks.getAlbumAssetsRaw.mockResolvedValue([]);
    mocks.getAssetInfo.mockResolvedValue({ id: 'hero-1', type: 'IMAGE' });

    const url = await pickPublicLoginPhoto(baseConfig(), () => 0);
    expect(mocks.getAssetInfo).toHaveBeenCalledWith('hero-1');
    expect(url).toBe('/api/image/tok:hero-1?size=preview');
  });

  it('returns null gracefully when Immich throws', async () => {
    mocks.getAlbumAssetsRaw.mockRejectedValue(new Error('ECONNREFUSED'));
    mocks.getAssetInfo.mockRejectedValue(new Error('ECONNREFUSED'));

    const url = await pickPublicLoginPhoto(baseConfig(), () => 0);
    expect(url).toBeNull();
  });
});
