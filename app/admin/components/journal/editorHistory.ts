import type { JournalBlock, JournalFrontmatter } from '@/lib/journal';

export const MAX_HISTORY = 50;
export const COALESCE_MS = 800;

export interface EditorSnapshot {
  frontmatter: JournalFrontmatter;
  blocks: JournalBlock[];
  blockIds: string[];
}

export interface EditorHistory {
  past: EditorSnapshot[];
  present: EditorSnapshot;
  future: EditorSnapshot[];
  lastPushedAt: number;
  lastCoalescable: boolean;
}

export function createHistory(initial: EditorSnapshot): EditorHistory {
  return {
    past: [],
    present: initial,
    future: [],
    lastPushedAt: 0,
    lastCoalescable: false,
  };
}

export function canUndo(history: EditorHistory): boolean {
  return history.past.length > 0;
}

export function canRedo(history: EditorHistory): boolean {
  return history.future.length > 0;
}

/**
 * Push a new snapshot onto the undo history.
 *
 * When `coalesce` is true and the previous push was also coalescable within
 * `COALESCE_MS`, the current `present` replaces itself without appending an
 * extra entry to `past` — so continuous typing undoes as a phrase burst
 * instead of one character at a time.
 */
export function pushHistory(
  history: EditorHistory,
  snapshot: EditorSnapshot,
  options?: { coalesce?: boolean; now?: number },
): EditorHistory {
  const coalesce = options?.coalesce ?? false;
  const now = options?.now ?? Date.now();
  const canMerge =
    coalesce &&
    history.lastCoalescable &&
    history.past.length > 0 &&
    now - history.lastPushedAt <= COALESCE_MS;

  const past = canMerge ? history.past : [...history.past, history.present].slice(-MAX_HISTORY);

  return {
    past,
    present: snapshot,
    future: [],
    lastPushedAt: now,
    lastCoalescable: coalesce,
  };
}

export function undoHistory(history: EditorHistory): EditorHistory | null {
  if (history.past.length === 0) return null;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, MAX_HISTORY),
    lastPushedAt: 0,
    lastCoalescable: false,
  };
}

export function redoHistory(history: EditorHistory): EditorHistory | null {
  if (history.future.length === 0) return null;
  const next = history.future[0];
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY),
    present: next,
    future: history.future.slice(1),
    lastPushedAt: 0,
    lastCoalescable: false,
  };
}
