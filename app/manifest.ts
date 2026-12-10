import type { MetadataRoute } from 'next';
import { getConfigOrNull } from '@/lib/config';
import { accentForMode } from '@/lib/config/theme';

export const dynamic = 'force-dynamic';

/**
 * Web App Manifest served at `/manifest.webmanifest`.
 * Binds `public/icon-192.png` and `public/icon-512.png` to the configured
 * site title, theme accent, and default colour mode.
 */
export default function manifest(): MetadataRoute.Manifest {
  const config = getConfigOrNull();
  const isLight = config?.colorMode === 'light';
  const title = config?.siteTitle || 'Immich Folio';
  const themeColor = config ? accentForMode(config.theme, isLight ? 'light' : 'dark') : '#e60012';

  return {
    name: title,
    short_name: title,
    description:
      config?.seo.description || config?.siteSubtitle || 'Photography portfolio powered by Immich',
    start_url: '/',
    display: 'standalone',
    background_color: isLight ? '#f5f4f0' : '#0c0c0c',
    theme_color: themeColor,
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
