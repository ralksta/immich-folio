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

/**
 * Create a single block from a multi-pick: 1 photo -> photo, 2 -> pair,
 * 3+ -> grid. Returns null for empty selection.
 */
export function createUnifiedPhotoBlock(assetIds: readonly string[]): JournalBlock | null {
  const ids = assetIds.filter(Boolean);
  if (ids.length === 0) return null;
  if (ids.length === 1) {
    return { type: 'photo', assetId: ids[0], caption: '', layout: 'contained' };
  }
  if (ids.length === 2) {
    return { type: 'photo-pair', assetIds: [ids[0], ids[1]], caption: '' };
  }
  return { type: 'photo-grid', assetIds: ids, caption: '' };
}

/**
 * Merge two adjacent `photo` blocks at `index` and `index + 1` into one
 * `photo-pair`, keeping any non-empty captions cleanly joined.
 */
export function pairWithNextPhoto(
  blocks: readonly JournalBlock[],
  index: number,
): JournalBlock[] | null {
  const first = blocks[index];
  const second = blocks[index + 1];
  if (!first || !second || first.type !== 'photo' || second.type !== 'photo') return null;
  const caption = [first.caption?.trim(), second.caption?.trim()].filter(Boolean).join(' · ');
  const pair: JournalBlock = {
    type: 'photo-pair',
    assetIds: [first.assetId, second.assetId],
    caption,
  };
  return [...blocks.slice(0, index), pair, ...blocks.slice(index + 2)];
}

/**
 * Split a `photo-pair` block at `index` into two separate `photo` blocks.
 */
export function splitPhotoPair(
  blocks: readonly JournalBlock[],
  index: number,
): JournalBlock[] | null {
  const block = blocks[index];
  if (!block || block.type !== 'photo-pair') return null;
  const first: JournalBlock = {
    type: 'photo',
    assetId: block.assetIds[0] ?? '',
    caption: block.caption ?? '',
    layout: 'contained',
  };
  const second: JournalBlock = {
    type: 'photo',
    assetId: block.assetIds[1] ?? '',
    caption: '',
    layout: 'contained',
  };
  return [...blocks.slice(0, index), first, second, ...blocks.slice(index + 1)];
}

/** Reorder a photo slot within a `photo-grid` block. */
export function reorderGridPhotos(
  block: Extract<JournalBlock, { type: 'photo-grid' }>,
  from: number,
  to: number,
): Extract<JournalBlock, { type: 'photo-grid' }> {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= block.assetIds.length ||
    to >= block.assetIds.length
  ) {
    return block;
  }
  const next = [...block.assetIds];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return { ...block, assetIds: next };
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

function mergeCaption(a?: string, b?: string): string {
  return [a?.trim(), b?.trim()].filter(Boolean).join(' · ');
}

function snapAssetIntoTarget(
  target: JournalBlock,
  assetId: string,
  extraCaption?: string,
): JournalBlock | null {
  if (!assetId) return null;
  if (target.type === 'photo') {
    if (!target.assetId) {
      return {
        ...target,
        assetId,
        caption: mergeCaption(target.caption, extraCaption),
      };
    }
    if (target.assetId === assetId) return null;
    return {
      type: 'photo-pair',
      assetIds: [target.assetId, assetId],
      caption: mergeCaption(target.caption, extraCaption),
    };
  }
  if (target.type === 'photo-pair') {
    const emptyIdx = target.assetIds.findIndex((id) => !id);
    if (emptyIdx !== -1) {
      const pair: [string, string] = [target.assetIds[0], target.assetIds[1]];
      pair[emptyIdx] = assetId;
      return {
        ...target,
        assetIds: pair,
        caption: mergeCaption(target.caption, extraCaption),
      };
    }
    if (target.assetIds.includes(assetId)) return null;
    return {
      type: 'photo-grid',
      assetIds: [target.assetIds[0], target.assetIds[1], assetId],
      caption: mergeCaption(target.caption, extraCaption),
    };
  }
  if (target.type === 'photo-grid') {
    const emptyIdx = target.assetIds.findIndex((id) => !id);
    if (emptyIdx !== -1) {
      const nextIds = [...target.assetIds];
      nextIds[emptyIdx] = assetId;
      return {
        ...target,
        assetIds: nextIds,
        caption: mergeCaption(target.caption, extraCaption),
      };
    }
    if (target.assetIds.includes(assetId)) return null;
    return {
      ...target,
      assetIds: [...target.assetIds, assetId],
      caption: mergeCaption(target.caption, extraCaption),
    };
  }
  return null;
}

/**
 * Magnetically drop an Immich asset onto an existing photo/pair/grid block:
 * - empty slot -> fills the slot
 * - single `photo` -> promotes to `photo-pair`
 * - `photo-pair` -> promotes to `photo-grid`
 * - `photo-grid` -> appends to the grid
 * Returns null if the target block is not a photo container or already holds the asset.
 */
export function dropAssetOntoBlock(
  blocks: readonly JournalBlock[],
  targetIndex: number,
  assetId: string,
): JournalBlock[] | null {
  const target = blocks[targetIndex];
  if (!target) return null;
  const snapped = snapAssetIntoTarget(target, assetId);
  if (!snapped) return null;
  const next = [...blocks];
  next[targetIndex] = snapped;
  return next;
}

/**
 * Magnetically snap an existing single `photo` block onto another
 * photo/pair/grid block, removing the dragged source block cleanly.
 */
export function mergePhotoBlockIntoTarget(
  blocks: readonly JournalBlock[],
  sourceIndex: number,
  targetIndex: number,
): { blocks: JournalBlock[]; removedIndex: number } | null {
  if (sourceIndex === targetIndex) return null;
  const source = blocks[sourceIndex];
  const target = blocks[targetIndex];
  if (!source || !target || source.type !== 'photo' || !source.assetId) return null;
  const snapped = snapAssetIntoTarget(target, source.assetId, source.caption);
  if (!snapped) return null;
  const next = [...blocks];
  next[targetIndex] = snapped;
  next.splice(sourceIndex, 1);
  return { blocks: next, removedIndex: sourceIndex };
}
