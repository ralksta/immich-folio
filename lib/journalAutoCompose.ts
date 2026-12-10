/**
 * Deterministic Immich-to-Journal composer: turns Immich asset metadata into a
 * well-paced first draft (cover scoring, orientation-aware rhythm, day/place
 * chapters, EXIF facts, and privacy-respecting map blocks) with zero AI deps.
 *
 * Pure TypeScript, client-safe (no `fs` or Node-only dependencies).
 */

import type { JournalBlock, JournalFrontmatter, MapItem, MapPin, ParsedJournal } from './journal';
import { collectAssetIds, isValidCoordinate } from './journal';
import type { LocationPrecision } from './mapPrecision';

export interface AdminAssetMeta {
  id: string;
  type: string;
  originalFileName: string;
  fileCreatedAt: string;
  isFavorite: boolean;
  aspectRatio?: number;
  width?: number;
  captureTime?: string;
  city?: string;
  country?: string;
  camera?: string;
  lens?: string;
  focalLength?: number;
  description?: string;
  lat?: number;
  lng?: number;
  locationPrecision?: LocationPrecision;
}

export type RhythmStyle = 'editorial' | 'magazine' | 'cinema';

export interface AutoComposeLabels {
  dayPrefix: string;
  morning: string;
  afternoon: string;
  evening: string;
  date: string;
  places: string;
  gear: string;
  distance: string;
  photos: string;
}

export const DEFAULT_AUTO_COMPOSE_LABELS: AutoComposeLabels = {
  dayPrefix: 'Day',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  date: 'Date',
  places: 'Places',
  gear: 'Gear',
  distance: 'Distance',
  photos: 'Photos',
};

export interface AutoComposeOptions {
  title?: string;
  subtitle?: string;
  preferredCoverAssetId?: string | null;
  autoRhythm?: boolean;
  rhythmStyle?: RhythmStyle;
  autoChapters?: boolean;
  autoFacts?: boolean;
  autoMap?: boolean;
  mapEnabled?: boolean;
  useDescriptionsAsCaptions?: boolean;
  labels?: Partial<AutoComposeLabels>;
}

export interface AutoComposeSummary {
  photoCount: number;
  chapterCount: number;
  placeCount: number;
  hasMap: boolean;
  hasFacts: boolean;
  descriptionCount: number;
}

type OrientationClass = 'portrait' | 'square' | 'landscape' | 'panorama';

function classifyOrientation(aspectRatio?: number): OrientationClass {
  const ratio = aspectRatio && aspectRatio > 0 ? aspectRatio : 1.5;
  if (ratio < 0.85) return 'portrait';
  if (ratio <= 1.15) return 'square';
  if (ratio < 1.9) return 'landscape';
  return 'panorama';
}

function parseTimestamp(asset: AdminAssetMeta): number | null {
  const raw = asset.captureTime || asset.fileCreatedAt;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function localDayKey(asset: AdminAssetMeta): string | null {
  const raw = asset.captureTime || asset.fileCreatedAt;
  if (!raw) return null;
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function localHour(asset: AdminAssetMeta): number | null {
  const raw = asset.captureTime || asset.fileCreatedAt;
  if (!raw) return null;
  const match = raw.match(/^\d{4}-\d{2}-\d{2}[T ](\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  return Number.isFinite(hour) ? hour : null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function placeName(asset: AdminAssetMeta): string {
  return asset.city?.trim() || asset.country?.trim() || '';
}

function hasUsableCoords(
  asset: AdminAssetMeta,
): asset is AdminAssetMeta & { lat: number; lng: number } {
  return (
    typeof asset.lat === 'number' &&
    Number.isFinite(asset.lat) &&
    typeof asset.lng === 'number' &&
    Number.isFinite(asset.lng)
  );
}

/**
 * Score candidate assets for a horizontal cover photo instead of blindly
 * picking the first portrait frame.
 */
export function pickBestCoverAsset(
  assets: readonly AdminAssetMeta[],
  preferredAlbumThumbId?: string | null,
): string | undefined {
  if (assets.length === 0) return undefined;

  if (preferredAlbumThumbId) {
    const preferred = assets.find((a) => a.id === preferredAlbumThumbId);
    if (preferred && (preferred.aspectRatio === undefined || preferred.aspectRatio >= 1.2)) {
      return preferred.id;
    }
  }

  let bestId = assets[0].id;
  let bestScore = -Infinity;

  for (const asset of assets) {
    let score = 0;
    if (asset.isFavorite) score += 40;
    if (asset.aspectRatio !== undefined) {
      if (asset.aspectRatio >= 1.2 && asset.aspectRatio <= 2.1) score += 30;
      else if (asset.aspectRatio < 0.9) score -= 30;
    }
    if ((asset.width ?? 0) >= 2000) score += 15;
    if (asset.type === 'VIDEO') score -= 50;

    if (score > bestScore) {
      bestScore = score;
      bestId = asset.id;
    }
  }

  return bestId;
}

/**
 * Turn an ordered list of assets into an editorial sequence of `photo`,
 * `photo-pair`, and `photo-grid` blocks based on orientation, favorites, and
 * capture-time bursts.
 */
export function composePhotoRhythm(
  assets: readonly AdminAssetMeta[],
  style: RhythmStyle = 'editorial',
  options?: { useDescriptionsAsCaptions?: boolean },
): JournalBlock[] {
  if (assets.length === 0) return [];

  const captionFor = (asset: AdminAssetMeta): string | undefined => {
    if (!options?.useDescriptionsAsCaptions) return undefined;
    const desc = asset.description?.trim();
    return desc || undefined;
  };

  if (assets.length === 1) {
    const only = assets[0];
    const orient = classifyOrientation(only.aspectRatio);
    const layout =
      orient === 'panorama'
        ? 'fullbleed'
        : only.isFavorite && orient === 'landscape'
          ? 'wide'
          : 'contained';
    return [{ type: 'photo', assetId: only.id, layout, caption: captionFor(only) }];
  }

  const out: JournalBlock[] = [];
  const BURST_WINDOW_MS = 5 * 60 * 1000;
  let blocksSinceFullbleed = 99;
  let i = 0;

  while (i < assets.length) {
    const curr = assets[i];
    const currOrient = classifyOrientation(curr.aspectRatio);
    const currCap = captionFor(curr);

    // 1. Panorama or featured horizontal opener -> fullbleed breathing room
    const fullbleedCooldown = style === 'cinema' ? 2 : style === 'magazine' ? 5 : 4;
    const canFullbleed =
      blocksSinceFullbleed >= fullbleedCooldown &&
      (currOrient === 'panorama' ||
        ((currOrient === 'landscape' || currOrient === 'square') &&
          (curr.isFavorite || (style === 'cinema' && i === 0))));
    if (canFullbleed) {
      out.push({ type: 'photo', assetId: curr.id, layout: 'fullbleed', caption: currCap });
      blocksSinceFullbleed = 0;
      i += 1;
      continue;
    }

    // 2. Burst of 3..6 non-favorite frames without captions within 5 minutes -> grid
    //    (leave two consecutive portraits to become a clean pair unless the burst itself is portraits)
    const startsWithPortraitPair =
      currOrient === 'portrait' &&
      i + 1 < assets.length &&
      classifyOrientation(assets[i + 1].aspectRatio) === 'portrait';
    if (!curr.isFavorite && !currCap && i + 2 < assets.length) {
      let burstEnd = i + 1;
      while (burstEnd < assets.length && burstEnd - i < 6) {
        const prev = assets[burstEnd - 1];
        const next = assets[burstEnd];
        if (next.isFavorite || captionFor(next)) break;
        if (startsWithPortraitPair && classifyOrientation(next.aspectRatio) !== 'portrait') break;
        const prevTs = parseTimestamp(prev);
        const nextTs = parseTimestamp(next);
        if (prevTs === null || nextTs === null) break;
        if (Math.abs(nextTs - prevTs) > BURST_WINDOW_MS) break;
        burstEnd += 1;
      }
      const burstLen = burstEnd - i;
      if (burstLen >= 3) {
        const take = burstLen === 5 ? 4 : burstLen;
        out.push({
          type: 'photo-grid',
          assetIds: assets.slice(i, i + take).map((a) => a.id),
        });
        blocksSinceFullbleed += 1;
        i += take;
        continue;
      }
    }

    // 3. Two consecutive portraits (or squares in magazine mode) -> side-by-side pair
    if (i + 1 < assets.length) {
      const next = assets[i + 1];
      const nextOrient = classifyOrientation(next.aspectRatio);
      const nextCap = captionFor(next);
      const pairable =
        (currOrient === 'portrait' && nextOrient === 'portrait') ||
        (style === 'magazine' && currOrient === 'square' && nextOrient === 'square');
      if (pairable && (!currCap || !nextCap)) {
        const combinedCap = currCap || nextCap || undefined;
        out.push({
          type: 'photo-pair',
          assetIds: [curr.id, next.id],
          ...(combinedCap ? { caption: combinedCap } : {}),
        });
        blocksSinceFullbleed += 1;
        i += 2;
        continue;
      }
    }

    // 4. Single frame: wide for favorite/cinema landscapes, otherwise gentle alternation
    const layout =
      currOrient === 'portrait'
        ? 'contained'
        : curr.isFavorite || style === 'cinema'
          ? 'wide'
          : out.length % 2 === 0
            ? 'wide'
            : 'contained';
    out.push({
      type: 'photo',
      assetId: curr.id,
      layout,
      ...(currCap ? { caption: currCap } : {}),
    });
    blocksSinceFullbleed += 1;
    i += 1;
  }

  return out;
}

export interface ChapterCluster {
  label: string;
  assets: AdminAssetMeta[];
}

/**
 * Group assets chronologically into day/place chapters (multi-day trips) or
 * day-part chapters (single-day events with >= 90 min breaks). Returns a
 * single unnamed cluster when there is only one natural chapter.
 */
export function clusterAssetsForChapters(
  assets: readonly AdminAssetMeta[],
  labels?: Partial<AutoComposeLabels>,
): ChapterCluster[] {
  if (assets.length === 0) return [];
  const l = { ...DEFAULT_AUTO_COMPOSE_LABELS, ...labels };

  const sorted = [...assets].sort((a, b) => {
    const ta = parseTimestamp(a);
    const tb = parseTimestamp(b);
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return 0;
  });

  if (sorted.length < 2) {
    return [{ label: '', assets: sorted }];
  }

  const distinctDays = Array.from(
    new Set(sorted.map(localDayKey).filter((d): d is string => Boolean(d))),
  );

  // Multi-day journey: split on day change or sustained place change (>= 2 photos or > 15 km)
  if (distinctDays.length >= 2) {
    const clusters: Array<{ day: string; place: string; assets: AdminAssetMeta[] }> = [];
    for (let idx = 0; idx < sorted.length; idx++) {
      const item = sorted[idx];
      const day = localDayKey(item) ?? distinctDays[0];
      const place = placeName(item);
      const last = clusters[clusters.length - 1];

      if (!last) {
        clusters.push({ day, place, assets: [item] });
        continue;
      }

      const dayChanged = day !== last.day;
      let placeChanged = false;
      if (!dayChanged && place && last.place && place !== last.place) {
        const nextItem = sorted[idx + 1];
        const nextMatches = nextItem ? placeName(nextItem) === place : false;
        const prevCoord = last.assets[last.assets.length - 1];
        const jumpedFar =
          hasUsableCoords(prevCoord) &&
          hasUsableCoords(item) &&
          haversineKm(prevCoord.lat, prevCoord.lng, item.lat, item.lng) > 15;
        placeChanged = nextMatches || jumpedFar;
      }

      if (dayChanged || placeChanged) {
        clusters.push({ day, place: place || last.place, assets: [item] });
      } else {
        if (!last.place && place) last.place = place;
        last.assets.push(item);
      }
    }

    if (clusters.length < 2) {
      return [{ label: '', assets: sorted }];
    }

    const dayIndexMap = new Map(distinctDays.map((d, i) => [d, i + 1]));
    return clusters.map((c) => {
      const dayNum = dayIndexMap.get(c.day) ?? 1;
      const base = `${l.dayPrefix} ${dayNum}`;
      return {
        label: c.place ? `${base} · ${c.place}` : base,
        assets: c.assets,
      };
    });
  }

  // Single-day event: split on >= 90 min gaps
  const GAP_MS = 90 * 60 * 1000;
  const groups: AdminAssetMeta[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const prevTs = parseTimestamp(sorted[i - 1]);
    const currTs = parseTimestamp(sorted[i]);
    if (prevTs !== null && currTs !== null && currTs - prevTs >= GAP_MS) {
      groups.push([sorted[i]]);
    } else {
      groups[groups.length - 1].push(sorted[i]);
    }
  }

  if (groups.length < 2) {
    return [{ label: '', assets: sorted }];
  }

  const dayPartFor = (group: AdminAssetMeta[]): string => {
    const h = localHour(group[0]);
    if (h === null) return '';
    if (h < 12) return l.morning;
    if (h < 17) return l.afternoon;
    return l.evening;
  };

  const usedCounts = new Map<string, number>();
  return groups.map((group) => {
    const part = dayPartFor(group);
    const place = group.map(placeName).find(Boolean) ?? '';
    let base = [part, place].filter(Boolean).join(' · ') || l.dayPrefix;
    const seen = (usedCounts.get(base) ?? 0) + 1;
    usedCounts.set(base, seen);
    if (seen > 1) base = `${base} (${seen})`;
    return { label: base, assets: group };
  });
}

/**
 * Derive compact editorial facts from privacy-filtered `AdminAssetMeta` items.
 */
export function buildAutoFacts(
  assets: readonly AdminAssetMeta[],
  labels?: Partial<AutoComposeLabels>,
): Array<{ label: string; value: string }> {
  if (assets.length === 0) return [];
  const l = { ...DEFAULT_AUTO_COMPOSE_LABELS, ...labels };

  const captureDays = Array.from(
    new Set(
      assets
        .map((a) => a.captureTime?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1])
        .filter((d): d is string => Boolean(d)),
    ),
  ).sort();

  const places: string[] = [];
  for (const asset of assets) {
    const name = placeName(asset);
    if (name && places[places.length - 1] !== name) {
      if (!places.includes(name)) places.push(name);
    }
  }

  const gearCounts = new Map<string, number>();
  for (const asset of assets) {
    const combo = [asset.camera?.trim(), asset.lens?.trim()].filter(Boolean).join(' · ');
    if (combo) gearCounts.set(combo, (gearCounts.get(combo) ?? 0) + 1);
  }
  const topGear = Array.from(gearCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name]) => name);

  const geoPoints = assets.filter(hasUsableCoords);
  let totalKm = 0;
  let distinctGeoCount = 0;
  let prevGeo: { lat: number; lng: number } | null = null;
  const seenGeoKeys = new Set<string>();
  for (const pt of geoPoints) {
    const key = `${pt.lat},${pt.lng}`;
    if (!seenGeoKeys.has(key)) {
      seenGeoKeys.add(key);
      distinctGeoCount += 1;
    }
    if (prevGeo) {
      totalKm += haversineKm(prevGeo.lat, prevGeo.lng, pt.lat, pt.lng);
    }
    prevGeo = { lat: pt.lat, lng: pt.lng };
  }

  const rows: Array<{ label: string; value: string }> = [];
  if (captureDays.length === 1) {
    rows.push({ label: l.date, value: captureDays[0] });
  } else if (captureDays.length > 1) {
    rows.push({
      label: l.date,
      value: `${captureDays[0]} – ${captureDays[captureDays.length - 1]}`,
    });
  }
  if (places.length > 0) {
    rows.push({ label: l.places, value: places.slice(0, 5).join(' → ') });
  }
  if (topGear.length > 0) {
    rows.push({ label: l.gear, value: topGear.join(', ') });
  }
  if (distinctGeoCount >= 2 && totalKm >= 1) {
    rows.push({ label: l.distance, value: `~${Math.round(totalKm)} km` });
  }
  if (rows.length > 0) {
    rows.push({ label: l.photos, value: String(assets.length) });
  }

  return rows;
}

function countDistinctCoords(assets: readonly AdminAssetMeta[]): number {
  const keys = new Set<string>();
  for (const asset of assets) {
    if (hasUsableCoords(asset)) keys.add(`${asset.lat},${asset.lng}`);
  }
  return keys.size;
}

export function summarizeAutoCompose(
  assets: readonly AdminAssetMeta[],
  options: Partial<AutoComposeOptions> = {},
): AutoComposeSummary {
  const chapters =
    options.autoChapters === false ? [] : clusterAssetsForChapters(assets, options.labels);
  const chapterCount = chapters.filter((c) => Boolean(c.label)).length;
  const places = new Set(assets.map(placeName).filter(Boolean));
  const hasFacts = options.autoFacts !== false && buildAutoFacts(assets, options.labels).length > 0;
  const hasMap =
    options.autoMap !== false && options.mapEnabled !== false && countDistinctCoords(assets) >= 2;
  const descriptionCount = assets.filter((a) => Boolean(a.description?.trim())).length;

  return {
    photoCount: assets.length,
    chapterCount,
    placeCount: places.size,
    hasMap,
    hasFacts,
    descriptionCount,
  };
}

/**
 * Compose a complete, editable `ParsedJournal` draft from selected Immich assets.
 */
export function composeJournalFromAssets(
  assets: readonly AdminAssetMeta[],
  options: AutoComposeOptions = {},
): ParsedJournal {
  const sorted = [...assets].sort((a, b) => {
    const ta = parseTimestamp(a);
    const tb = parseTimestamp(b);
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return 0;
  });

  const earliestDay = sorted.map(localDayKey).find((d): d is string => Boolean(d));
  const coverAssetId = pickBestCoverAsset(sorted, options.preferredCoverAssetId);

  const frontmatter: JournalFrontmatter = {
    ...(options.title ? { title: options.title } : {}),
    ...(options.subtitle ? { subtitle: options.subtitle } : {}),
    date: earliestDay ?? new Date().toISOString().slice(0, 10),
    ...(coverAssetId ? { coverAssetId } : {}),
    draft: true,
  };

  const blocks: JournalBlock[] = [];
  const useCaptions = Boolean(options.useDescriptionsAsCaptions);
  const style = options.rhythmStyle ?? 'editorial';

  const factsRows = options.autoFacts === false ? [] : buildAutoFacts(sorted, options.labels);
  if (factsRows.length > 0) {
    blocks.push({ type: 'facts', items: factsRows });
  }

  const clusters =
    options.autoChapters === false
      ? [{ label: '', assets: sorted }]
      : clusterAssetsForChapters(sorted, options.labels);

  for (const cluster of clusters) {
    if (cluster.label) {
      blocks.push({ type: 'heading', level: 2, text: cluster.label });
    }
    if (options.autoRhythm === false) {
      for (const a of cluster.assets) {
        const cap = useCaptions ? a.description?.trim() || undefined : undefined;
        blocks.push({
          type: 'photo',
          assetId: a.id,
          layout: 'contained',
          ...(cap ? { caption: cap } : {}),
        });
      }
    } else {
      blocks.push(
        ...composePhotoRhythm(cluster.assets, style, {
          useDescriptionsAsCaptions: useCaptions,
        }),
      );
    }
  }

  if (
    options.autoMap !== false &&
    options.mapEnabled !== false &&
    countDistinctCoords(sorted) >= 2
  ) {
    const places: string[] = [];
    for (const a of sorted) {
      const p = placeName(a);
      if (p && !places.includes(p)) places.push(p);
    }
    const mapCaption =
      places.length >= 2
        ? `${places[0]} → ${places[places.length - 1]}`
        : places.length === 1
          ? places[0]
          : undefined;
    blocks.push({
      type: 'map',
      ...(mapCaption ? { caption: mapCaption } : {}),
      line: true,
      items: [{ kind: 'all-photos' }],
    });
  }

  return {
    frontmatter,
    blocks,
    referencedAssetIds: collectAssetIds(blocks),
  };
}

/**
 * Re-rhythm contiguous photo runs (`photo`, `photo-pair`, `photo-grid`) inside
 * an existing story without touching headings, text, quotes, facts, maps, or
 * album blocks.
 */
export function shuffleStoryPhotoRhythm(
  blocks: readonly JournalBlock[],
  metaById: Record<string, AdminAssetMeta>,
  style: RhythmStyle,
): JournalBlock[] {
  const out: JournalBlock[] = [];
  let runIds: string[] = [];
  const captionsById = new Map<string, string>();

  const flushRun = () => {
    if (runIds.length === 0) return;
    const runMeta: AdminAssetMeta[] = runIds.map((id) => {
      const base = metaById[id] ?? {
        id,
        type: 'IMAGE',
        originalFileName: id,
        fileCreatedAt: '',
        isFavorite: false,
      };
      const existingCaption = captionsById.get(id);
      return existingCaption ? { ...base, description: existingCaption } : base;
    });
    out.push(
      ...composePhotoRhythm(runMeta, style, {
        useDescriptionsAsCaptions: captionsById.size > 0,
      }),
    );
    runIds = [];
    captionsById.clear();
  };

  for (const block of blocks) {
    if (block.type === 'photo' && block.assetId) {
      runIds.push(block.assetId);
      if (block.caption?.trim()) captionsById.set(block.assetId, block.caption.trim());
    } else if (block.type === 'photo-pair' || block.type === 'photo-grid') {
      const validIds = block.assetIds.filter(Boolean);
      if (validIds.length === 0) {
        flushRun();
        out.push(block);
      } else {
        runIds.push(...validIds);
        if (block.caption?.trim() && validIds[0]) {
          captionsById.set(validIds[0], block.caption.trim());
        }
      }
    } else {
      flushRun();
      out.push(block);
    }
  }
  flushRun();

  return out;
}

/**
 * Resolve map pins client-side from already privacy-quantised `AdminAssetMeta`
 * records so both the inline interactive map and the live studio preview show
 * photo pins alongside manual stops.
 */
export function resolveClientMapPins(
  items: readonly MapItem[],
  entryPhotoIds: readonly string[],
  metaById: Record<string, AdminAssetMeta>,
): MapPin[] {
  const explicitPhotoIds = new Set(
    items.flatMap((item) => (item.kind === 'photo' ? [item.assetId] : [])),
  );
  const seen = new Set<string>();
  const pins: MapPin[] = [];

  const push = (pin: MapPin) => {
    const key = `${pin.lat},${pin.lng}`;
    if (seen.has(key)) return;
    seen.add(key);
    pins.push(pin);
  };

  const photoPin = (id: string): MapPin | null => {
    const meta = metaById[id];
    if (!meta || !hasUsableCoords(meta)) return null;
    const label = [meta.city, meta.country].filter(Boolean).join(', ');
    return label ? { lat: meta.lat, lng: meta.lng, label } : { lat: meta.lat, lng: meta.lng };
  };

  for (const item of items) {
    if (item.kind === 'point') {
      if (isValidCoordinate(item.lat, item.lng)) {
        push(
          item.label
            ? { lat: item.lat, lng: item.lng, label: item.label }
            : { lat: item.lat, lng: item.lng },
        );
      }
    } else if (item.kind === 'photo') {
      const pin = photoPin(item.assetId);
      if (pin) push(pin);
    } else {
      for (const id of entryPhotoIds) {
        if (explicitPhotoIds.has(id)) continue;
        const pin = photoPin(id);
        if (pin) push(pin);
      }
    }
  }

  return pins;
}
