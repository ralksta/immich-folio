import type { AppConfig } from '@/lib/config/schema';
import { immich } from '@/lib/immich';
import { imageUrl } from '@/lib/urls';

/**
 * Returns the IDs of all albums that are publicly visible without any password,
 * hidden flag, or site lock — safe to surface on the unauthenticated /admin
 * login card.
 */
export function publicLoginAlbumIds(config: AppConfig): string[] {
  if (
    config.needsSetup ||
    config.needsCredentials ||
    config.needsGallery ||
    Boolean(config.sitePassword)
  ) {
    return [];
  }

  const hiddenSet = new Set(config.hiddenAlbums);
  const ids = new Set<string>();

  for (const albumId of config.standaloneAlbums) {
    if (hiddenSet.has(albumId) || config.albumPasswords[albumId]) continue;
    ids.add(albumId);
  }

  for (const sp of config.subpages) {
    if (sp.enabled === false || sp.hidden || sp.password) continue;
    for (const albumId of sp.albumIds) {
      if (config.albumPasswords[albumId]) continue;
      ids.add(albumId);
    }
  }

  return [...ids];
}

function pickRandom<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(items.length - 1, Math.max(0, Math.floor(random() * items.length)));
  return items[index];
}

/**
 * Picks one random publicly reachable photo from the portfolio and returns its
 * opaque `/api/image/...` preview URL, or `null` when the site is locked,
 * unconfigured, has no public photos, or Immich is unreachable.
 */
export async function pickPublicLoginPhoto(
  config: AppConfig | null,
  random: () => number = Math.random,
): Promise<string | null> {
  if (
    !config ||
    config.needsSetup ||
    config.needsCredentials ||
    config.needsGallery ||
    Boolean(config.sitePassword)
  ) {
    return null;
  }

  const albumIds = publicLoginAlbumIds(config);
  if (albumIds.length > 0) {
    const albumId = pickRandom(albumIds, random);
    try {
      const assets = await immich.getAlbumAssetsRaw(albumId);
      const images = assets.filter((a) => a.type === 'IMAGE');
      if (images.length > 0) {
        return imageUrl(pickRandom(images, random), 'preview');
      }
    } catch {
      // Fall through to heroImages / default static backdrop.
    }
  }

  if (config.heroImages.length > 0) {
    const heroId = pickRandom(config.heroImages, random);
    try {
      const asset = await immich.getAssetInfo(heroId);
      if (asset?.type === 'VIDEO') return null;
      return imageUrl(asset ?? heroId, 'preview');
    } catch {
      return null;
    }
  }

  return null;
}
