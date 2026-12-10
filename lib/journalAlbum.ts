/**
 * Album blocks — "x photos from an album" — expanded into ordinary photo
 * blocks. Pure and client-safe: the caller supplies the album's assets (the
 * server from `immich.getAlbumAssetsRaw()`, the studio from the admin assets
 * route), so the same expansion runs on the page and in the preview.
 */

import type { AlbumBlockLayout, JournalBlock } from './journal';
import { composePhotoRhythm, type AdminAssetMeta } from './journalAutoCompose';

export interface AlbumAssetRef {
  id: string;
  type: string;
  originalFileName?: string;
  fileCreatedAt?: string;
  isFavorite?: boolean;
  aspectRatio?: number;
  width?: number | null;
  height?: number | null;
  isEdited?: boolean | null;
  localDateTime?: string;
  city?: string;
  country?: string;
  camera?: string;
  exifInfo?: {
    exifImageWidth?: number | null;
    exifImageHeight?: number | null;
    orientation?: string | null;
    dateTimeOriginal?: string | null;
    city?: string | null;
    country?: string | null;
    model?: string | null;
  };
}

const ROTATED_ORIENTATIONS = new Set([5, 6, 7, 8]);

function resolveRefAspectRatio(asset: AlbumAssetRef): number | undefined {
  if (typeof asset.aspectRatio === 'number' && Number.isFinite(asset.aspectRatio)) {
    return asset.aspectRatio;
  }
  if (asset.isEdited === true) {
    return asset.width && asset.height && asset.width > 0 && asset.height > 0
      ? asset.width / asset.height
      : undefined;
  }
  const w = asset.exifInfo?.exifImageWidth ?? asset.width;
  const h = asset.exifInfo?.exifImageHeight ?? asset.height;
  if (!w || !h || h <= 0) return undefined;
  const orientation = Number(asset.exifInfo?.orientation);
  return ROTATED_ORIENTATIONS.has(orientation) ? h / w : w / h;
}

function toMeta(asset: AlbumAssetRef): AdminAssetMeta {
  const city = asset.city ?? asset.exifInfo?.city ?? undefined;
  const country = asset.country ?? asset.exifInfo?.country ?? undefined;
  const camera = (asset.camera ?? asset.exifInfo?.model ?? '').trim() || undefined;
  return {
    id: asset.id,
    type: asset.type,
    originalFileName: asset.originalFileName ?? '',
    fileCreatedAt: asset.fileCreatedAt ?? '',
    isFavorite: asset.isFavorite ?? false,
    aspectRatio: resolveRefAspectRatio(asset),
    captureTime: asset.localDateTime || asset.exifInfo?.dateTimeOriginal || asset.fileCreatedAt,
    ...(city ? { city } : {}),
    ...(country ? { country } : {}),
    ...(camera ? { camera } : {}),
  };
}

/**
 * The gallery's `assetOrder` is a pinned prefix, not a permutation (see
 * lib/albumSort.ts): pinned ids first in their order, everything else in the
 * order given — which for a raw album fetch is Immich's own.
 */
export function orderAlbumAssets<T extends { id: string }>(
  assets: T[],
  manualOrder?: string[],
): T[] {
  if (!manualOrder?.length) return assets;
  const rank = new Map<string, number>();
  manualOrder.forEach((id, i) => {
    if (!rank.has(id)) rank.set(id, i);
  });
  const pinned: T[] = [];
  const rest: T[] = [];
  for (const asset of assets) (rank.has(asset.id) ? pinned : rest).push(asset);
  pinned.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  return [...pinned, ...rest];
}

function photoBlocks(
  slice: readonly AlbumAssetRef[],
  layout: AlbumBlockLayout,
  caption?: string,
): JournalBlock[] {
  const ids = slice.map((a) => a.id);
  if (layout === 'smart') {
    const rhythmBlocks = composePhotoRhythm(slice.map(toMeta), 'editorial');
    if (caption && rhythmBlocks.length > 0) {
      const lastIdx = rhythmBlocks.length - 1;
      const last = rhythmBlocks[lastIdx];
      if (last.type === 'photo' || last.type === 'photo-pair' || last.type === 'photo-grid') {
        rhythmBlocks[lastIdx] = { ...last, caption };
      }
    }
    return rhythmBlocks;
  }
  if (layout === 'wide') {
    return ids.map((assetId, i) => ({
      type: 'photo',
      assetId,
      layout: 'wide',
      ...(caption && i === ids.length - 1 ? { caption } : {}),
    }));
  }
  if (layout === 'pairs') {
    const out: JournalBlock[] = [];
    for (let i = 0; i < ids.length; i += 2) {
      const last = i + 2 >= ids.length;
      if (i + 1 < ids.length) {
        out.push({
          type: 'photo-pair',
          assetIds: [ids[i], ids[i + 1]],
          ...(caption && last ? { caption } : {}),
        });
      } else {
        out.push({
          type: 'photo',
          assetId: ids[i],
          layout: 'contained',
          ...(caption ? { caption } : {}),
        });
      }
    }
    return out;
  }
  // grid — a grid needs three; fewer fall back to what the count allows.
  if (ids.length >= 3)
    return [{ type: 'photo-grid', assetIds: ids, ...(caption ? { caption } : {}) }];
  if (ids.length === 2) {
    return [{ type: 'photo-pair', assetIds: [ids[0], ids[1]], ...(caption ? { caption } : {}) }];
  }
  return [{ type: 'photo', assetId: ids[0], layout: 'contained', ...(caption ? { caption } : {}) }];
}

/**
 * Replace every album block with photo blocks. An album the lookup does not
 * know (not fetched, unreachable, or the studio still loading it), an empty
 * id, or a selection that leaves no photos removes the block. Returns the
 * ids the expansion introduced so the caller can fetch or measure them.
 */
export function expandAlbumBlocks(
  blocks: readonly JournalBlock[],
  lookup: (albumId: string) => readonly AlbumAssetRef[] | undefined,
  manualOrders?: Record<string, string[]>,
): { blocks: JournalBlock[]; albumAssetIds: string[] } {
  const albumAssetIds: string[] = [];
  const out = blocks.flatMap((block): JournalBlock[] => {
    if (block.type !== 'album') return [block];
    if (!block.albumId) return [];
    const assets = lookup(block.albumId);
    if (!assets) return [];

    const ordered = orderAlbumAssets(
      assets.filter((a) => a.type === 'IMAGE' || a.type === 'VIDEO'),
      manualOrders?.[block.albumId],
    );
    const skip = block.skip ?? 0;
    const selected = ordered.slice(
      skip,
      block.count !== undefined ? skip + block.count : undefined,
    );
    if (selected.length === 0) return [];

    const expanded = photoBlocks(selected, block.layout, block.caption);
    for (const exp of expanded) {
      if (exp.type === 'photo' && exp.assetId) albumAssetIds.push(exp.assetId);
      else if (exp.type === 'photo-pair') {
        if (exp.assetIds[0]) albumAssetIds.push(exp.assetIds[0]);
        if (exp.assetIds[1]) albumAssetIds.push(exp.assetIds[1]);
      } else if (exp.type === 'photo-grid') {
        albumAssetIds.push(...exp.assetIds.filter(Boolean));
      }
    }
    return expanded;
  });
  return { blocks: out, albumAssetIds: Array.from(new Set(albumAssetIds)) };
}
