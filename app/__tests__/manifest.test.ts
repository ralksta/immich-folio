import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetConfigOrNull = vi.fn();

vi.mock('@/lib/config', () => ({
  getConfigOrNull: () => mockGetConfigOrNull(),
}));

import manifest from '@/app/manifest';

describe('app/manifest', () => {
  beforeEach(() => {
    mockGetConfigOrNull.mockReset();
  });

  it('returns sensible fallback metadata and both PWA icons when unconfigured', () => {
    mockGetConfigOrNull.mockReturnValue(null);
    const result = manifest();

    expect(result.name).toBe('Immich Folio');
    expect(result.short_name).toBe('Immich Folio');
    expect(result.start_url).toBe('/');
    expect(result.display).toBe('standalone');
    expect(result.background_color).toBe('#0c0c0c');
    expect(result.theme_color).toBe('#e60012');
    expect(result.icons).toEqual([
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ]);
  });

  it('adapts title, background_color and theme_color to light mode config', () => {
    mockGetConfigOrNull.mockReturnValue({
      siteTitle: 'Nordic Light Studio',
      siteSubtitle: 'Subtitle fallback',
      seo: {
        title: 'Nordic Light Studio',
        description: 'Coastal architecture portfolio',
        titleTemplate: '%s',
        noIndex: false,
        noFollow: false,
        license: '',
      },
      colorMode: 'light',
      theme: {
        preset: 'minimal',
        accent: '#000000',
        accentDark: '#ffffff',
        accentLight: '#1a1a1a',
        fonts: { heading: 'Inter', body: 'Inter', caption: 'Inter' },
        radius: 0,
        photoFrame: 'none',
        grain: false,
        headerDot: false,
        heroStyle: 'minimal',
      },
    });

    const result = manifest();

    expect(result.name).toBe('Nordic Light Studio');
    expect(result.description).toBe('Coastal architecture portfolio');
    expect(result.background_color).toBe('#f5f4f0');
    expect(result.theme_color).toBe('#1a1a1a');
  });
});
