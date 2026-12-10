import type { JournalBlock } from '@/lib/journal';

/**
 * Block-list operations of the journal editor, as plain functions so they can
 * be tested without rendering the editor (#555).
 */

/**
 * Photo blocks may carry a legacy positional reference ("1", "2") instead of an
 * asset UUID. Those only ever resolved against a subpage's album; on a
 * standalone journal page there is no album, so the photo silently disappears.
 * Flag them in the editor so the author can re-pick before publishing.
 */
const ASSET_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLegacyAssetRef(assetId: string): boolean {
  return assetId.length > 0 && !ASSET_UUID.test(assetId);
}

/**
 * Slots after a multi-pick (#602): picked photos fill the empty slots first,
 * in pick order, and the rest are appended. With `capacity` (a pair holds two)
 * the list never grows past it; overflow picks are dropped.
 */
export function fillAssetSlots(slots: string[], picked: string[], capacity?: number): string[] {
  const next = [...slots];
  const queue = [...picked];
  for (let i = 0; i < next.length && queue.length > 0; i++) {
    if (!next[i]) next[i] = queue.shift()!;
  }
  next.push(...queue);
  return capacity === undefined ? next : next.slice(0, capacity);
}

/** One photo block per picked asset, for "+ Photos" (#602). */
export function createPhotoBlocks(assetIds: string[]): JournalBlock[] {
  return assetIds.map((assetId) => ({ type: 'photo', assetId, caption: '', layout: 'contained' }));
}

/** Insert one or more blocks at `index`, clamped to `[0, blocks.length]`. */
export function insertBlocksAt(
  blocks: readonly JournalBlock[],
  index: number,
  inserted: readonly JournalBlock[],
): JournalBlock[] {
  const at = Math.max(0, Math.min(index, blocks.length));
  return [...blocks.slice(0, at), ...inserted, ...blocks.slice(at)];
}

/** Swap the left and right assets of a `photo-pair` block. */
export function swapPairPhotos(
  block: Extract<JournalBlock, { type: 'photo-pair' }>,
): Extract<JournalBlock, { type: 'photo-pair' }> {
  return {
    ...block,
    assetIds: [block.assetIds[1], block.assetIds[0]],
  };
}

/** The block inserted for each type — text blocks start empty with placeholders instead of dummy text. */
export function createBlock(type: JournalBlock['type']): JournalBlock {
  switch (type) {
    case 'heading':
      return { type: 'heading', level: 2, text: '' };
    case 'paragraph':
      return { type: 'paragraph', html: '' };
    case 'quote':
      return { type: 'quote', text: '', author: '' };
    case 'photo':
      return { type: 'photo', assetId: '', caption: '', layout: 'contained' };
    case 'photo-pair':
      return { type: 'photo-pair', assetIds: ['', ''], caption: '' };
    case 'photo-grid':
      return { type: 'photo-grid', assetIds: ['', '', ''], caption: '' };
    case 'facts':
      return {
        type: 'facts',
        items: [
          { label: '', value: '' },
          { label: '', value: '' },
        ],
      };
    case 'map':
      return { type: 'map', caption: '', line: true, items: [{ kind: 'all-photos' }] };
    case 'album':
      return { type: 'album', albumId: '', layout: 'grid' };
  }
}

/**
 * The blocks with the one at `index` moved a step up or down, or null when it
 * is already at that end — the arrow buttons are disabled there, but a stale
 * click must not reorder anything.
 */
export function moveBlock(
  blocks: JournalBlock[],
  index: number,
  direction: 'up' | 'down',
): JournalBlock[] | null {
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= blocks.length) return null;
  const next = [...blocks];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}
