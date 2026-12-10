import type { ImmichAsset } from '@/lib/immich';
import type { AdminAssetMeta } from '@/lib/journalAutoCompose';
import { formatLens } from '@/lib/exif';
import { applyPrecision, placeLabel, snapToGrid, type LocationPrecision } from '@/lib/mapPrecision';
import { assetAspectRatio } from '@/lib/urls';

const EXACT_STEP = 0.01;
const EXACT_DECIMALS = 2;

/**
 * Project a raw `ImmichAsset` into a compact, privacy-filtered `AdminAssetMeta`
 * suitable for the Journal Lighttable, Auto-Compose, Auto-Facts, and live
 * studio map preview.
 */
export function projectAdminAssetMeta(
  asset: ImmichAsset,
  precision: LocationPrecision,
): AdminAssetMeta {
  const exif = asset.exifInfo;
  const place = placeLabel(precision, {
    city: exif?.city ?? '',
    country: exif?.country ?? '',
  });

  let lat: number | undefined;
  let lng: number | undefined;
  if (
    precision !== 'hidden' &&
    precision !== 'country' &&
    exif?.latitude != null &&
    exif?.longitude != null
  ) {
    const quantised = applyPrecision({ lat: exif.latitude, lng: exif.longitude }, precision);
    if (quantised) {
      if (precision === 'exact') {
        lat = snapToGrid(quantised.lat, EXACT_STEP, EXACT_DECIMALS);
        lng = snapToGrid(quantised.lng, EXACT_STEP, EXACT_DECIMALS);
      } else {
        lat = quantised.lat;
        lng = quantised.lng;
      }
    }
  }

  const lens = formatLens(exif?.lensModel, exif?.model) || undefined;
  const width = (asset.isEdited ? asset.width : (exif?.exifImageWidth ?? asset.width)) ?? undefined;

  return {
    id: asset.id,
    type: asset.type,
    originalFileName: asset.originalFileName,
    fileCreatedAt: asset.fileCreatedAt,
    isFavorite: asset.isFavorite ?? false,
    aspectRatio: assetAspectRatio(asset),
    ...(width ? { width } : {}),
    captureTime: asset.localDateTime || exif?.dateTimeOriginal || asset.fileCreatedAt,
    ...(place.city ? { city: place.city } : {}),
    ...(place.country ? { country: place.country } : {}),
    ...(exif?.model?.trim() ? { camera: exif.model.trim() } : {}),
    ...(lens ? { lens } : {}),
    ...(exif?.focalLength ? { focalLength: exif.focalLength } : {}),
    ...(exif?.description?.trim() ? { description: exif.description.trim() } : {}),
    ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
    locationPrecision: precision,
  };
}
