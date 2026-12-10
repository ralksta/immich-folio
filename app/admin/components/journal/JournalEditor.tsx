'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import type { ParsedJournal, JournalBlock } from '@/lib/journal';
import {
  parseJournalMarkdown,
  serializeJournalMarkdown,
  collectAssetIds,
  findFirstPhotoAssetId,
  inlineHtmlToMarkdown,
} from '@/lib/journal';
import {
  shuffleStoryPhotoRhythm,
  type AdminAssetMeta,
  type RhythmStyle,
} from '@/lib/journalAutoCompose';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  IconFileText,
  IconFilm,
  IconSparkles,
  IconQuote,
  IconCamera,
  IconTrash,
  IconChevronUp,
  IconChevronDown,
  IconGear,
  IconLink,
  IconCheck,
  IconColumns,
  IconMap,
  IconFolder,
  IconPlus,
  IconUndo,
  IconRedo,
  IconEye,
} from '../Icons';
import AssetPicker from '../AssetPicker';
import AlbumPicker from '../AlbumPicker';
import { SortableBlockCard } from '../SortableBlocks';
import type { AlbumAssetRef } from '@/lib/journalAlbum';
import { BlockBadge } from '../BlockBadge';
import { useUnsavedGuard } from '../useUnsavedGuard';
import { useDraft } from '../useDraft';
import { useLatest } from '../useLatest';
import DraftNotice from '../DraftNotice';
import { reportIfSessionExpired } from '../sessionExpiry';
import { useContentRestored } from '../contentRestored';
import { useVersionedSave } from '../useVersionedSave';
import './journal-studio.css';
import { BlockFields, type AssetPickTarget } from './BlockFields';
import { StorySettingsModal } from './StorySettingsModal';
import { PageSettingsPanel } from './PageSettingsPanel';
import { JournalPreview } from './JournalPreview';
import { FilmstripPanel } from './FilmstripPanel';
import {
  SlashCommandMenu,
  buildSlashCommands,
  filterSlashCommands,
  type SlashCommandId,
} from './SlashCommandMenu';
import {
  createBlock,
  createPhotoBlocks,
  createUnifiedPhotoBlock,
  dropAssetOntoBlock,
  insertBlocksAt,
  mergePhotoBlockIntoTarget,
  moveBlock,
  pairWithNextPhoto,
  splitPhotoPair,
} from './blockOps';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type EditorHistory,
  type EditorSnapshot,
} from './editorHistory';
import { useSplitPane, SPLIT_MIN, SPLIT_MAX } from './splitPane';
import { useNotify } from '../Notifications';
import { adminGet } from '../useAdminFetch';
import { useAdminDictionary } from '../AdminI18n';
import type { MapTilesConfig } from '@/lib/mapTiles';

interface JournalEditorProps {
  slug: string;
  mapEnabled?: boolean;
  mapTiles?: MapTilesConfig;
  onBack: () => void;
  /**
   * `page` edits a content page (#722) instead of a journal entry: its own
   * API and live URL, no map block, a settings side panel instead of the
   * story settings, and a Publish button that saves the Draft flag at once.
   */
  kind?: 'journal' | 'page';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ActiveDragState =
  | { id: string; kind: 'filmstrip'; assetId: string }
  | { id: string; kind: 'block'; blockIndex: number; blockType: JournalBlock['type'] };

function InsertSlotDroppable({
  at,
  canDrop,
  dropLabel,
  isOpen,
  children,
}: {
  at: number;
  canDrop: boolean;
  dropLabel: string;
  isOpen: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${at}`,
    disabled: !canDrop,
    data: { kind: 'insert-slot', index: at },
  });

  return (
    <div
      ref={setNodeRef}
      className={`journal-insert-slot${isOpen ? ' is-open' : ''}${canDrop && isOver ? ' is-drop-over' : ''}`}
    >
      {children}
      {canDrop && isOver && <span className="journal-insert-drop-pill">{dropLabel}</span>}
    </div>
  );
}

function PhotoSnapTarget({
  blockId,
  mode,
  snapLabel,
  children,
}: {
  blockId: string;
  mode: 'off' | 'card' | 'strip';
  snapLabel: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `snap:${blockId}`,
    disabled: mode === 'off',
    data: { kind: 'photo-snap', blockId },
  });

  return (
    <div
      ref={mode === 'card' ? setNodeRef : undefined}
      className={`journal-snap-wrap${mode === 'card' && isOver ? ' is-snap-over' : ''}`}
    >
      {children}
      {mode === 'card' && isOver && (
        <div className="journal-snap-overlay" aria-hidden="true">
          <span>{snapLabel}</span>
        </div>
      )}
      {mode === 'strip' && (
        <div ref={setNodeRef} className={`journal-snap-strip${isOver ? ' is-snap-over' : ''}`}>
          {snapLabel}
        </div>
      )}
    </div>
  );
}

export function JournalEditor({
  slug,
  mapEnabled,
  mapTiles,
  onBack,
  kind = 'journal',
}: JournalEditorProps) {
  const isPage = kind === 'page';
  const apiUrl = isPage ? `/api/admin/pages/${slug}` : `/api/admin/journal/${slug}`;
  const liveUrl = isPage ? `/${slug}` : `/journal/${slug}`;
  const dict = useAdminDictionary();
  const t = dict.journal.editor;
  const pickerTitles = dict.journal.pickerTitles;
  const notify = useNotify();
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editorMode, setEditorMode] = useState<'blocks' | 'markdown'>('blocks');
  const [sidePanel, setSidePanel] = useState<'focus' | 'filmstrip' | 'preview'>('focus');
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);

  // Draggable divider between authoring pane and preview.
  const {
    splitRef,
    splitPct,
    dragging,
    onResizerMouseDown,
    onResizerDoubleClick,
    onResizerKeyDown,
  } = useSplitPane();

  const nextBlockIdRef = useRef(1);
  const allocIds = (count: number) =>
    Array.from({ length: count }, () => `blk-${nextBlockIdRef.current++}`);

  const [rawMarkdown, setRawMarkdown] = useState('');
  /** The markdown as last rendered: tells a finished save whether typing went on meanwhile. */
  const latestMarkdown = useLatest(rawMarkdown);
  const [parsed, setParsed] = useState<ParsedJournal>(() => ({
    frontmatter: {},
    blocks: [],
    referencedAssetIds: [],
  }));
  const [history, setHistory] = useState<EditorHistory>(() =>
    createHistory({ frontmatter: {}, blocks: [], blockIds: [] }),
  );
  const blockIds = history.present.blockIds;
  /** Snapshot matching `serverMarkdown.current`, so undoing all edits returns to clean state. */
  const cleanSnapshotRef = useRef<EditorSnapshot | null>(null);

  // In-place insert popover, slash menu & auto-focus tracking
  const [openInsertIdx, setOpenInsertIdx] = useState<number | null>(null);
  const [slashActiveIndex, setSlashActiveIndex] = useState(0);
  const [slashDismissedId, setSlashDismissedId] = useState<string | null>(null);
  const [showRhythmMenu, setShowRhythmMenu] = useState(false);
  const blocksListRef = useRef<HTMLDivElement>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

  // Cached Immich metadata per asset UUID
  const [assetMeta, setAssetMeta] = useState<Record<string, AdminAssetMeta>>({});
  const metaRequestedRef = useRef(new Set<string>());

  // Settings / Metadata Modal
  const [showMetaModal, setShowMetaModal] = useState(false);

  // Asset Picker State
  const [assetPickerTarget, setAssetPickerTarget] = useState<AssetPickTarget | null>(null);

  // Unsaved edits survive leaving the editor — the entry list, a tab link,
  // back, Reload (#592). The markdown is the whole entry; blocks and
  // frontmatter are parsed from it. `serverMarkdown` is what a discard restores.
  const draft = useDraft<string>(`${isPage ? 'page' : 'journal'}-${slug}`, rawMarkdown, dirty);
  const loadDraft = draft.load;
  const serverMarkdown = useRef('');
  /** The file as loaded, sent back on save so a change elsewhere is caught (#601). */
  const versionRef = useRef<string | null>(null);
  const versionedSave = useVersionedSave();

  // Bumped when this entry is restored from a backup, to load it again.
  const [reloadKey, setReloadKey] = useState(0);
  useContentRestored(({ target, slug: restored }) => {
    if (target === (isPage ? 'pages' : 'journal') && restored === slug) setReloadKey((k) => k + 1);
  });

  const hydrateFromMarkdown = (md: string, nextDirty: boolean, isCleanServerMatch: boolean) => {
    const nextParsed = parseJournalMarkdown(md);
    const displayBlocks =
      nextParsed.blocks.length > 0 ? nextParsed.blocks : [createBlock('paragraph')];
    const displayParsed: ParsedJournal = {
      ...nextParsed,
      blocks: displayBlocks,
      referencedAssetIds: collectAssetIds(displayBlocks),
    };
    const ids = allocIds(displayBlocks.length);
    const snap: EditorSnapshot = {
      frontmatter: nextParsed.frontmatter,
      blocks: displayBlocks,
      blockIds: ids,
    };
    cleanSnapshotRef.current = isCleanServerMatch ? snap : null;
    setRawMarkdown(md);
    setParsed(displayParsed);
    setHistory(createHistory(snap));
    setDirty(nextDirty);
  };

  // Load entry. Loading lasts until this URL and reload count have answered;
  // a stale answer (another entry, an earlier reload) is dropped.
  const loadKey = `${reloadKey}:${apiUrl}`;
  const [loaded, setLoaded] = useState<{ key: string; error: string | null } | null>(null);
  const loading = loaded?.key !== loadKey;
  /** Set when the entry could not be fetched; blocks saving over it. */
  const loadError = loading ? null : loaded.error;
  useEffect(() => {
    let live = true;
    type Loaded = { version?: unknown } & Partial<
      Record<'entry' | 'page', { rawMarkdown?: unknown }>
    >;
    adminGet<Loaded>(apiUrl, dict.shell).then((r) => {
      if (!live) return;
      const md = r.data?.[isPage ? 'page' : 'entry']?.rawMarkdown;
      if (r.error !== null || typeof md !== 'string') {
        // An empty editor saved over the entry replaces it with nothing, so
        // this blocks the save rather than only reporting it.
        setLoaded({ key: loadKey, error: r.error ?? t.loadFailedFallback });
        return;
      }
      versionRef.current = typeof r.data.version === 'string' ? r.data.version : null;
      serverMarkdown.current = md;
      const restored = loadDraft(md);
      hydrateFromMarkdown(restored ?? md, restored !== null, restored === null);
      setLoaded({ key: loadKey, error: null });
    });
    return () => {
      live = false;
    };
  }, [loadKey, apiUrl, isPage, loadDraft, dict.shell, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch Immich metadata for referenced story photos (for aspect ratios, Auto-Facts, live map pins).
  useEffect(() => {
    const candidates = Array.from(
      new Set([
        ...parsed.referencedAssetIds,
        ...(parsed.frontmatter.coverAssetId ? [parsed.frontmatter.coverAssetId] : []),
      ]),
    ).filter((id) => UUID_RE.test(id) && !metaRequestedRef.current.has(id));
    if (candidates.length === 0) return;

    const batch = candidates.slice(0, 100);
    for (const id of batch) metaRequestedRef.current.add(id);

    let live = true;
    fetch('/api/admin/assets/meta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: batch }),
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ assets?: Record<string, AdminAssetMeta> }>) : null,
      )
      .then((data) => {
        if (!live || !data?.assets) return;
        setAssetMeta((prev) => ({ ...prev, ...data.assets }));
      })
      .catch(() => {
        // Metadata enrichment is progressive; tests/offline keep working without it.
      });

    return () => {
      live = false;
    };
  }, [parsed.referencedAssetIds, parsed.frontmatter.coverAssetId]);

  // Focus newly inserted or split block's primary input once rendered.
  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (!targetId) return;
    pendingFocusIdRef.current = null;
    const wrapper = blocksListRef.current?.querySelector(`[data-block-id="${targetId}"]`);
    const field = wrapper?.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      'textarea, input[type="text"]',
    );
    field?.focus();
  }, [blockIds]);

  // Close the in-place insert popover or rhythm menu on Escape or outside click.
  useEffect(() => {
    if (openInsertIdx === null && !showRhythmMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openInsertIdx !== null && !target?.closest('.journal-insert-slot.is-open')) {
        setOpenInsertIdx(null);
      }
      if (showRhythmMenu && !target?.closest('.journal-rhythm-wrap')) {
        setShowRhythmMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenInsertIdx(null);
        setShowRhythmMenu(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openInsertIdx, showRhythmMenu]);

  const commitSnapshot = (
    frontmatter: ParsedJournal['frontmatter'],
    blocks: JournalBlock[],
    ids: string[],
    options?: { coalesce?: boolean },
  ) => {
    const updated: ParsedJournal = {
      frontmatter,
      blocks,
      referencedAssetIds: collectAssetIds(blocks),
    };
    const serialized = serializeJournalMarkdown(updated);
    setParsed(updated);
    setRawMarkdown(serialized);
    setHistory((prev) =>
      pushHistory(prev, { frontmatter, blocks, blockIds: ids }, { coalesce: options?.coalesce }),
    );
    setDirty(true);
  };

  const applyHistoryState = (nextHistory: EditorHistory) => {
    const snap = nextHistory.present;
    const updated: ParsedJournal = {
      frontmatter: snap.frontmatter,
      blocks: snap.blocks,
      referencedAssetIds: collectAssetIds(snap.blocks),
    };
    const isClean = snap === cleanSnapshotRef.current;
    const serialized = isClean ? serverMarkdown.current : serializeJournalMarkdown(updated);
    setHistory(nextHistory);
    setParsed(updated);
    setRawMarkdown(serialized);
    setOpenInsertIdx(null);
    setDirty(!isClean && serialized !== serverMarkdown.current);
  };

  const handleUndo = () => {
    const next = undoHistory(history);
    if (next) applyHistoryState(next);
  };

  const handleRedo = () => {
    const next = redoHistory(history);
    if (next) applyHistoryState(next);
  };

  const undoRef = useLatest(handleUndo);
  const redoRef = useLatest(handleRedo);

  // Update markdown and sync blocks
  const handleMarkdownChange = (newMd: string) => {
    const nextParsed = parseJournalMarkdown(newMd);
    const nextIds =
      nextParsed.blocks.length === blockIds.length ? blockIds : allocIds(nextParsed.blocks.length);
    setRawMarkdown(newMd);
    setParsed(nextParsed);
    setHistory((prev) =>
      pushHistory(
        prev,
        { frontmatter: nextParsed.frontmatter, blocks: nextParsed.blocks, blockIds: nextIds },
        { coalesce: true },
      ),
    );
    setDirty(true);
  };

  // Update structured blocks and sync markdown
  const handleBlocksChange = (
    newBlocks: JournalBlock[],
    options?: { ids?: string[]; coalesce?: boolean },
  ) => {
    const ids =
      options?.ids ??
      (newBlocks.length === blockIds.length ? blockIds : allocIds(newBlocks.length));
    commitSnapshot(parsed.frontmatter, newBlocks, ids, { coalesce: options?.coalesce });
  };

  // Update frontmatter
  const handleFrontmatterChange = (
    updates: Partial<ParsedJournal['frontmatter']>,
    options?: { coalesce?: boolean },
  ) => {
    commitSnapshot({ ...parsed.frontmatter, ...updates }, parsed.blocks, blockIds, {
      coalesce: options?.coalesce,
    });
  };

  // Save. `override` is markdown to save instead of the editor's — the page
  // editor's Publish button changes the Draft flag and saves in one go.
  const handleSave = async (override?: string) => {
    // The editor is not rendered in this state, but Cmd+S still reaches here.
    if (loadError) return;
    // Nothing to save: every save rotates a backup, so repeated Cmd+S on an
    // unchanged entry pushed real history out of the ten kept per file.
    if ((!dirty && override === undefined) || saving) return;
    const toSave = override ?? rawMarkdown;

    setSaving(true);
    try {
      const result = await versionedSave(
        apiUrl,
        { rawMarkdown: toSave },
        versionRef,
        isPage ? 'page' : 'entry',
      );

      if (result.kind === 'reload') {
        draft.discard();
        setReloadKey((k) => k + 1);
      } else if (result.kind === 'keep') {
        notify('error', t.conflictKept);
      } else if (result.kind === 'saved') {
        // The file as written, not as sent: a password line is hashed on the
        // way to disk (#690). Taking the sent text as the base would make the
        // next draft look like a conflicting edit from elsewhere.
        const data = result.data as {
          page?: { rawMarkdown?: unknown };
          entry?: { rawMarkdown?: unknown };
        };
        const record = isPage ? data.page : data.entry;
        const written: string =
          typeof record?.rawMarkdown === 'string' ? record.rawMarkdown : toSave;
        serverMarkdown.current = written;
        // Edited while the request was out: those edits are not saved yet, so
        // they stay dirty and are not replaced by the file as written.
        const editedMeanwhile = latestMarkdown.current !== toSave;
        draft.saved(written, editedMeanwhile);
        if (!editedMeanwhile) {
          if (written !== toSave) {
            hydrateFromMarkdown(written, false, true);
          } else {
            cleanSnapshotRef.current = history.present;
            setDirty(false);
          }
        }
      } else if (!reportIfSessionExpired(result.res)) {
        notify('error', result.data?.error || t.saveFailed);
      }
    } catch {
      notify('error', isPage ? t.saveErrorPage : t.saveErrorEntry);
    } finally {
      setSaving(false);
    }
  };

  const saveRef = useLatest(handleSave);

  useUnsavedGuard(dirty);

  const discardDraft = () => {
    draft.discard();
    hydrateFromMarkdown(serverMarkdown.current, false, true);
  };

  const restoreConflictingDraft = () => {
    const value = draft.takeConflicting();
    if (value === null) return;
    hydrateFromMarkdown(value, true, false);
  };

  /*
   * Album blocks are expanded for the preview the way the page expands them,
   * from the admin assets route; until an album has loaded its block simply
   * does not render. The picker's album list is fetched on first use.
   */
  const [albumAssets, setAlbumAssets] = useState<Record<string, AlbumAssetRef[]>>({});
  /** Why an album's photos did not load, shown on its block until they do. */
  const [albumErrors, setAlbumErrors] = useState<Record<string, string>>({});
  const albumRequested = useRef(new Set<string>());
  const [albumList, setAlbumList] = useState<Parameters<typeof AlbumPicker>[0]['albums'] | null>(
    null,
  );
  const [albumPickerTarget, setAlbumPickerTarget] = useState<((albumId: string) => void) | null>(
    null,
  );

  // Keyboard shortcuts: Cmd/Ctrl+S (Save), Cmd/Ctrl+Z / Shift+Z / Ctrl+Y (Undo/Redo), Cmd/Ctrl+Shift+P (Preview), Cmd/Ctrl+Shift+F (Filmstrip)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveRef.current();
        return;
      }
      if (key === 'p' && e.shiftKey) {
        e.preventDefault();
        setSidePanel((prev) => (prev === 'preview' ? 'focus' : 'preview'));
        return;
      }
      if (key === 'f' && e.shiftKey) {
        e.preventDefault();
        setSidePanel((prev) => (prev === 'filmstrip' ? 'focus' : 'filmstrip'));
        return;
      }
      if (editorMode === 'blocks' && !showMetaModal && !assetPickerTarget && !albumPickerTarget) {
        if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) redoRef.current();
          else undoRef.current();
        } else if (key === 'y' && e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          redoRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorMode, showMetaModal, assetPickerTarget, albumPickerTarget, saveRef, undoRef, redoRef]);

  // No cancel on cleanup: this runs again on every edit, and an answer dropped
  // because the author kept typing would never be asked for again, leaving the
  // block "loading" for good. The answer is keyed by album, so it is never stale.
  useEffect(() => {
    for (const block of parsed.blocks) {
      if (block.type !== 'album' || !block.albumId || albumRequested.current.has(block.albumId))
        continue;
      const albumId = block.albumId;
      albumRequested.current.add(albumId);
      adminGet<{ assets: AlbumAssetRef[] }>(
        `/api/admin/albums/${albumId}/assets?types=all&meta=1`,
        dict.shell,
      ).then((r) => {
        if (r.error !== null) {
          // Asked for again on the next edit, a save or a re-pick.
          albumRequested.current.delete(albumId);
          setAlbumErrors((prev) => ({ ...prev, [albumId]: r.error }));
          return;
        }
        setAlbumAssets((prev) => ({ ...prev, [albumId]: r.data.assets }));
        setAlbumErrors(({ [albumId]: _, ...rest }) => rest);
      });
    }
  }, [parsed.blocks, dict.shell]);

  const ensureAlbums = async (): Promise<Parameters<typeof AlbumPicker>[0]['albums'] | null> => {
    if (albumList !== null) return albumList;
    const r = await adminGet<{ albums?: NonNullable<typeof albumList> }>(
      '/api/admin/albums',
      dict.shell,
    );
    if (r.error !== null) {
      notify('error', t.albumListFailed(r.error));
      return null;
    }
    const list = r.data.albums ?? [];
    setAlbumList(list);
    return list;
  };

  // A failed load opens no picker: an empty list would read as "no albums in
  // Immich". The next click tries again.
  const openAlbumPicker = (onSelect: (albumId: string) => void) => {
    void ensureAlbums().then((list) => {
      if (list !== null) setAlbumPickerTarget(() => onSelect);
    });
  };

  // Block manipulation
  /** Page mode: publish or unpublish, saved at once. Same flag as the Draft pill. */
  const handleTogglePublish = () => {
    const updated: ParsedJournal = {
      ...parsed,
      frontmatter: { ...parsed.frontmatter, draft: !parsed.frontmatter.draft },
    };
    const serialized = serializeJournalMarkdown(updated);
    setParsed(updated);
    setRawMarkdown(serialized);
    setHistory((prev) =>
      pushHistory(prev, {
        frontmatter: updated.frontmatter,
        blocks: updated.blocks,
        blockIds,
      }),
    );
    setDirty(true);
    handleSave(serialized);
  };

  const insertBlocksAtIndex = (
    at: number,
    inserted: JournalBlock[],
    options?: { focusFirst?: boolean },
  ) => {
    const newIds = allocIds(inserted.length);
    const clamped = Math.max(0, Math.min(at, parsed.blocks.length));
    const nextBlocks = insertBlocksAt(parsed.blocks, clamped, inserted);
    const nextIds = [...blockIds.slice(0, clamped), ...newIds, ...blockIds.slice(clamped)];
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    setOpenInsertIdx(null);
    if (options?.focusFirst && newIds[0]) {
      pendingFocusIdRef.current = newIds[0];
    }
  };

  const replaceBlockAtIndex = (
    index: number,
    replacement: JournalBlock[],
    options?: { focusFirst?: boolean },
  ) => {
    const newIds = allocIds(replacement.length);
    const nextBlocks = [
      ...parsed.blocks.slice(0, index),
      ...replacement,
      ...parsed.blocks.slice(index + 1),
    ];
    const nextIds = [...blockIds.slice(0, index), ...newIds, ...blockIds.slice(index + 1)];
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    if (options?.focusFirst && newIds[0]) {
      pendingFocusIdRef.current = newIds[0];
    }
  };

  const handleAddBlockAt = (type: JournalBlock['type'], at: number) => {
    insertBlocksAtIndex(at, [createBlock(type)], { focusFirst: true });
  };

  const openPhotoInsertPicker = (
    kindToPick: 'unified' | 'series',
    at: number,
    replaceIndex?: number,
  ) => {
    setOpenInsertIdx(null);
    setAssetPickerTarget({
      title: kindToPick === 'series' ? pickerTitles.photos : pickerTitles.unifiedPhotos,
      min: 1,
      enableAlbumSelection: true,
      onSelectMany: (ids) => {
        const blocksToInsert =
          kindToPick === 'series'
            ? createPhotoBlocks(ids)
            : (() => {
                const block = createUnifiedPhotoBlock(ids);
                return block ? [block] : [];
              })();
        if (blocksToInsert.length === 0) return;
        if (replaceIndex !== undefined) {
          replaceBlockAtIndex(replaceIndex, blocksToInsert);
        } else {
          insertBlocksAtIndex(at, blocksToInsert);
        }
      },
    });
  };

  const handleMoveBlock = (index: number, direction: 'up' | 'down') => {
    const blocks = moveBlock(parsed.blocks, index, direction);
    if (!blocks) return;
    const target = direction === 'up' ? index - 1 : index + 1;
    const ids = arrayMove(blockIds, index, target);
    handleBlocksChange(blocks, { ids, coalesce: false });
  };

  const handleReorderBlock = (from: number, to: number) => {
    handleBlocksChange(arrayMove(parsed.blocks, from, to), {
      ids: arrayMove(blockIds, from, to),
      coalesce: false,
    });
  };

  const handleInsertAssetFromFilmstrip = (assetId: string) => {
    const lastIdx = parsed.blocks.length - 1;
    const last = parsed.blocks[lastIdx];
    if (last?.type === 'photo' && !last.assetId) {
      handleUpdateBlock(lastIdx, { ...last, assetId });
      return;
    }
    insertBlocksAtIndex(parsed.blocks.length, [
      { type: 'photo', assetId, caption: '', layout: 'contained' },
    ]);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const collisionDetection: CollisionDetection = (args) => {
    const activeId = String(args.active.id);
    if (activeId.startsWith('filmstrip:')) {
      const filmstripTargets = args.droppableContainers.filter((c) => {
        const id = String(c.id);
        return id.startsWith('slot:') || id.startsWith('snap:');
      });
      const hit = pointerWithin({ ...args, droppableContainers: filmstripTargets });
      if (hit.length > 0) return hit;
      const slotTargets = args.droppableContainers.filter((c) => String(c.id).startsWith('slot:'));
      return closestCenter({ ...args, droppableContainers: slotTargets });
    }

    const activeIdx = blockIds.indexOf(activeId);
    const activeBlock = activeIdx !== -1 ? parsed.blocks[activeIdx] : undefined;
    if (activeBlock?.type === 'photo' && activeBlock.assetId) {
      const snapTargets = args.droppableContainers.filter((c) => {
        const id = String(c.id);
        return id.startsWith('snap:') && id !== `snap:${activeId}`;
      });
      const snapHit = pointerWithin({ ...args, droppableContainers: snapTargets });
      if (snapHit.length > 0) return snapHit;
    }

    const blockIdSet = new Set(blockIds);
    const blockTargets = args.droppableContainers.filter((c) => blockIdSet.has(String(c.id)));
    return closestCenter({ ...args, droppableContainers: blockTargets });
  };

  const handleDndStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    if (id.startsWith('filmstrip:')) {
      setActiveDrag({ id, kind: 'filmstrip', assetId: id.slice('filmstrip:'.length) });
      return;
    }
    const idx = blockIds.indexOf(id);
    const block = idx !== -1 ? parsed.blocks[idx] : undefined;
    if (block) {
      setActiveDrag({ id, kind: 'block', blockIndex: idx, blockType: block.type });
    }
  };

  const handleDndEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith('filmstrip:')) {
      const assetId = activeId.slice('filmstrip:'.length);
      if (overId.startsWith('slot:')) {
        const at = Number(overId.slice('slot:'.length));
        if (Number.isInteger(at)) {
          insertBlocksAtIndex(at, [{ type: 'photo', assetId, caption: '', layout: 'contained' }]);
        }
        return;
      }
      if (overId.startsWith('snap:')) {
        const targetId = overId.slice('snap:'.length);
        const targetIdx = blockIds.indexOf(targetId);
        const nextBlocks =
          targetIdx !== -1 ? dropAssetOntoBlock(parsed.blocks, targetIdx, assetId) : null;
        if (nextBlocks) {
          handleBlocksChange(nextBlocks, { ids: blockIds, coalesce: false });
        }
      }
      return;
    }

    const from = blockIds.indexOf(activeId);
    if (from === -1) return;

    if (overId.startsWith('snap:')) {
      const targetId = overId.slice('snap:'.length);
      const to = blockIds.indexOf(targetId);
      if (to !== -1 && to !== from) {
        const merged = mergePhotoBlockIntoTarget(parsed.blocks, from, to);
        if (merged) {
          const nextIds = blockIds.filter((_, i) => i !== merged.removedIndex);
          handleBlocksChange(merged.blocks, { ids: nextIds, coalesce: false });
        }
      }
      return;
    }

    const to = blockIds.indexOf(overId);
    if (to !== -1 && from !== to) {
      handleReorderBlock(from, to);
    }
  };

  const handleDeleteBlock = (index: number) => {
    const nextBlocks = parsed.blocks.filter((_, i) => i !== index);
    const nextIds = blockIds.filter((_, i) => i !== index);
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    notify('success', t.blockDeleted, { label: t.undo, run: () => undoRef.current() });
  };

  const handleUpdateBlock = (index: number, updated: JournalBlock) => {
    const prev = parsed.blocks[index];
    const blocks = [...parsed.blocks];
    blocks[index] = updated;
    const isTextEdit =
      prev?.type === updated.type &&
      (updated.type === 'paragraph' || updated.type === 'heading' || updated.type === 'quote');
    if (updated.type === 'paragraph' && !inlineHtmlToMarkdown(updated.html).startsWith('/')) {
      const id = blockIds[index];
      if (slashDismissedId === id) setSlashDismissedId(null);
    }
    setSlashActiveIndex(0);
    handleBlocksChange(blocks, { ids: blockIds, coalesce: isTextEdit });
  };

  const handleSplitParagraph = (index: number, beforeHtml: string, afterHtml: string) => {
    const [newId] = allocIds(1);
    const updatedBlocks = parsed.blocks.map((b, i) =>
      i === index && b.type === 'paragraph' ? { ...b, html: beforeHtml } : b,
    );
    const nextBlocks = insertBlocksAt(updatedBlocks, index + 1, [
      { type: 'paragraph', html: afterHtml },
    ]);
    const nextIds = [...blockIds.slice(0, index + 1), newId, ...blockIds.slice(index + 1)];
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    pendingFocusIdRef.current = newId;
  };

  const handleBackspaceEmpty = (index: number) => {
    if (parsed.blocks.length <= 1) return;
    const targetFocusId = blockIds[Math.max(0, index - 1)];
    const nextBlocks = parsed.blocks.filter((_, i) => i !== index);
    const nextIds = blockIds.filter((_, i) => i !== index);
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    pendingFocusIdRef.current = targetFocusId;
  };

  const handlePairWithNext = (index: number) => {
    const merged = pairWithNextPhoto(parsed.blocks, index);
    if (!merged) return;
    const [newId] = allocIds(1);
    const nextIds = [...blockIds.slice(0, index), newId, ...blockIds.slice(index + 2)];
    handleBlocksChange(merged, { ids: nextIds, coalesce: false });
  };

  const handleSplitPair = (index: number) => {
    const split = splitPhotoPair(parsed.blocks, index);
    if (!split) return;
    const newIds = allocIds(2);
    const nextIds = [...blockIds.slice(0, index), ...newIds, ...blockIds.slice(index + 1)];
    handleBlocksChange(split, { ids: nextIds, coalesce: false });
  };

  const handleShuffleRhythm = (style: RhythmStyle) => {
    const nextBlocks = shuffleStoryPhotoRhythm(parsed.blocks, assetMeta, style);
    const nextIds = allocIds(nextBlocks.length);
    handleBlocksChange(nextBlocks, { ids: nextIds, coalesce: false });
    setShowRhythmMenu(false);
  };

  const slashLabels = useMemo(
    () => ({
      photo: t.slashPhoto,
      heading: t.slashHeading,
      quote: t.slashQuote,
      facts: t.slashFacts,
      album: t.slashAlbum,
      map: t.slashMap,
      empty: t.slashEmpty,
    }),
    [t],
  );

  const handleSlashSelect = (index: number, commandId: SlashCommandId) => {
    setSlashActiveIndex(0);
    setSlashDismissedId(null);
    if (commandId === 'photo-unified') {
      openPhotoInsertPicker('unified', index, index);
      return;
    }
    const typeMap: Record<Exclude<SlashCommandId, 'photo-unified'>, JournalBlock['type']> = {
      heading: 'heading',
      quote: 'quote',
      facts: 'facts',
      album: 'album',
      map: 'map',
    };
    replaceBlockAtIndex(index, [createBlock(typeMap[commandId])], { focusFirst: true });
  };

  const storyPhotoIds = useMemo(() => collectAssetIds(parsed.blocks), [parsed.blocks]);
  const usedAssetIds = useMemo(() => {
    const ids = new Set(storyPhotoIds);
    if (parsed.frontmatter.coverAssetId) ids.add(parsed.frontmatter.coverAssetId);
    return ids;
  }, [storyPhotoIds, parsed.frontmatter.coverAssetId]);
  const firstAlbumId = useMemo(() => {
    const albumBlock = parsed.blocks.find((b) => b.type === 'album' && b.albumId);
    return albumBlock?.type === 'album' ? albumBlock.albumId : undefined;
  }, [parsed.blocks]);
  const storyAssetsMeta = useMemo(
    () => storyPhotoIds.map((id) => assetMeta[id]).filter((m): m is AdminAssetMeta => Boolean(m)),
    [storyPhotoIds, assetMeta],
  );

  const renderInsertSlot = (at: number) => {
    const isOpen = openInsertIdx === at;
    return (
      <InsertSlotDroppable
        at={at}
        canDrop={activeDrag?.kind === 'filmstrip'}
        dropLabel={t.dropPhotoHere}
        isOpen={isOpen}
      >
        <div className="journal-insert-line">
          <button
            type="button"
            className="journal-insert-trigger"
            aria-label={t.insertBlockHere}
            aria-expanded={isOpen}
            title={t.insertBlockHere}
            onClick={() => setOpenInsertIdx(isOpen ? null : at)}
          >
            <IconPlus size={12} />
          </button>
        </div>
        {isOpen && (
          <div className="journal-insert-menu" role="menu" aria-label={t.insertBlockHere}>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => openPhotoInsertPicker('unified', at)}
            >
              <IconCamera size={12} /> {t.addPhotoUnified}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => openPhotoInsertPicker('series', at)}
            >
              <IconCamera size={12} /> {t.addPhotos}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => handleAddBlockAt('paragraph', at)}
            >
              <IconFileText size={12} /> {t.addText}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => handleAddBlockAt('heading', at)}
            >
              <IconSparkles size={12} /> {t.addHeading}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => handleAddBlockAt('quote', at)}
            >
              <IconQuote size={12} /> {t.addQuote}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => handleAddBlockAt('facts', at)}
            >
              <IconColumns size={12} /> {t.addFacts}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() => handleAddBlockAt('album', at)}
            >
              <IconFolder size={12} /> {t.addAlbum}
            </button>
            {!isPage && (
              <button
                type="button"
                className="admin-btn admin-btn-xs"
                onClick={() => handleAddBlockAt('map', at)}
              >
                <IconMap size={12} /> {t.addMap}
              </button>
            )}
          </div>
        )}
      </InsertSlotDroppable>
    );
  };

  if (loading) {
    return (
      <div style={{ padding: '4rem', textAlign: 'center', opacity: 0.6 }}>
        {isPage ? t.openingPage : t.openingEntry}
      </div>
    );
  }

  /**
   * Replaces the editor rather than sitting above it: an empty editor saved
   * over the entry would replace the text with nothing.
   */
  if (loadError) {
    return (
      <div className="admin-error" role="alert">
        <strong>{isPage ? t.loadFailedPage : t.loadFailedEntry}</strong> {loadError}
        <p>{t.loadFailedNote}</p>
        <button
          type="button"
          className="admin-btn admin-btn-primary"
          onClick={() => setReloadKey((k) => k + 1)}
        >
          {dict.shell.loadState.retry}
        </button>{' '}
        <button className="admin-btn admin-btn-secondary" onClick={onBack}>
          {isPage ? t.backToPages : t.backToEntries}
        </button>
      </div>
    );
  }

  const authoringContent =
    editorMode === 'markdown' ? (
      <textarea
        className="journal-raw-markdown-editor"
        value={rawMarkdown}
        onChange={(e) => handleMarkdownChange(e.target.value)}
        placeholder={t.markdownPlaceholder}
      />
    ) : (
      <div className="journal-canvas-column">
        <SortableContext items={blockIds} strategy={verticalListSortingStrategy}>
          <div className="journal-blocks-list" ref={blocksListRef}>
            {renderInsertSlot(0)}
            {parsed.blocks.map((block, idx) => {
              const blockId = blockIds[idx] ?? `blk-${idx}`;
              const nextBlock = parsed.blocks[idx + 1];
              const canPairWithNext = block.type === 'photo' && nextBlock?.type === 'photo';
              const rawParagraph =
                block.type === 'paragraph' ? inlineHtmlToMarkdown(block.html) : '';
              const slashOpen =
                block.type === 'paragraph' &&
                rawParagraph.startsWith('/') &&
                !rawParagraph.includes('\n') &&
                slashDismissedId !== blockId;
              const slashQuery = slashOpen ? rawParagraph.slice(1) : '';
              const isPhotoContainer =
                block.type === 'photo' ||
                block.type === 'photo-pair' ||
                block.type === 'photo-grid';
              const snapMode: 'off' | 'card' | 'strip' = !isPhotoContainer
                ? 'off'
                : activeDrag?.kind === 'filmstrip'
                  ? 'card'
                  : activeDrag?.kind === 'block' &&
                      activeDrag.blockType === 'photo' &&
                      activeDrag.id !== blockId
                    ? 'strip'
                    : 'off';

              return (
                <div key={blockId} data-block-id={blockId}>
                  <PhotoSnapTarget blockId={blockId} mode={snapMode} snapLabel={t.snapToCombine}>
                    <SortableBlockCard
                      index={idx}
                      id={blockId}
                      variant="quiet"
                      badge={<BlockBadge type={block.type} />}
                      actions={
                        <div className="essay-block-actions">
                          <button
                            type="button"
                            className="admin-btn admin-btn-xs"
                            disabled={idx === 0}
                            aria-label={t.moveUp}
                            onClick={() => handleMoveBlock(idx, 'up')}
                          >
                            <IconChevronUp size={12} />
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-xs"
                            disabled={idx === parsed.blocks.length - 1}
                            aria-label={t.moveDown}
                            onClick={() => handleMoveBlock(idx, 'down')}
                          >
                            <IconChevronDown size={12} />
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-xs admin-btn-danger"
                            aria-label={t.deleteBlock}
                            onClick={() => handleDeleteBlock(idx)}
                          >
                            <IconTrash size={12} />
                          </button>
                        </div>
                      }
                    >
                      <BlockFields
                        block={block}
                        onChange={(updated) => handleUpdateBlock(idx, updated)}
                        onPickAsset={setAssetPickerTarget}
                        onPickAlbum={openAlbumPicker}
                        albumAssets={albumAssets}
                        albumErrors={albumErrors}
                        albumList={albumList}
                        mapEnabled={mapEnabled}
                        mapTiles={mapTiles}
                        assetMeta={assetMeta}
                        storyAssetsMeta={storyAssetsMeta}
                        entryPhotoIds={storyPhotoIds}
                        coverAssetId={parsed.frontmatter.coverAssetId}
                        onSetCover={(assetId) =>
                          handleFrontmatterChange({
                            coverAssetId:
                              parsed.frontmatter.coverAssetId === assetId ? undefined : assetId,
                          })
                        }
                        canPairWithNext={canPairWithNext}
                        onPairWithNext={canPairWithNext ? () => handlePairWithNext(idx) : undefined}
                        onSplitPair={
                          block.type === 'photo-pair' ? () => handleSplitPair(idx) : undefined
                        }
                        onSplitParagraph={
                          block.type === 'paragraph'
                            ? (beforeHtml, afterHtml) =>
                                handleSplitParagraph(idx, beforeHtml, afterHtml)
                            : undefined
                        }
                        onBackspaceEmpty={
                          block.type === 'paragraph' ||
                          block.type === 'heading' ||
                          block.type === 'quote'
                            ? () => handleBackspaceEmpty(idx)
                            : undefined
                        }
                        onParagraphKeyDown={
                          slashOpen
                            ? (e) => {
                                const matches = filterSlashCommands(
                                  buildSlashCommands(slashLabels, isPage),
                                  slashQuery,
                                );
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setSlashDismissedId(blockId);
                                } else if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setSlashActiveIndex((i) => i + 1);
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setSlashActiveIndex((i) => i - 1);
                                } else if (
                                  e.key === 'Enter' &&
                                  !e.shiftKey &&
                                  !e.metaKey &&
                                  !e.ctrlKey &&
                                  !e.altKey &&
                                  matches.length > 0
                                ) {
                                  e.preventDefault();
                                  const len = matches.length;
                                  const chosen = matches[((slashActiveIndex % len) + len) % len];
                                  handleSlashSelect(idx, chosen.id);
                                }
                              }
                            : undefined
                        }
                        slashMenu={
                          slashOpen ? (
                            <SlashCommandMenu
                              query={slashQuery}
                              activeIndex={slashActiveIndex}
                              isPage={isPage}
                              labels={slashLabels}
                              onHover={setSlashActiveIndex}
                              onSelect={(cmdId) => handleSlashSelect(idx, cmdId)}
                            />
                          ) : undefined
                        }
                      />
                    </SortableBlockCard>
                  </PhotoSnapTarget>
                  {renderInsertSlot(idx + 1)}
                </div>
              );
            })}
          </div>
        </SortableContext>
      </div>
    );

  return (
    <div className="journal-editor-container">
      {/* Top Bar */}
      <div className="journal-editor-topbar">
        <div className="journal-editor-topbar-left">
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-secondary"
            onClick={onBack}
          >
            {isPage ? t.pages : t.allEntries}
          </button>

          <input
            type="text"
            className="journal-editor-title-input"
            value={parsed.frontmatter.title || ''}
            placeholder={isPage ? t.pageTitlePlaceholder : t.storyTitlePlaceholder}
            aria-label={isPage ? t.pageTitleLabel : t.storyTitleLabel}
            onChange={(e) => handleFrontmatterChange({ title: e.target.value }, { coalesce: true })}
          />

          <div
            className="segmented-control segmented-control--sm"
            role="group"
            aria-label={t.modeLabel}
          >
            <button
              type="button"
              className={`segment-btn ${editorMode === 'blocks' ? 'active' : ''}`}
              aria-pressed={editorMode === 'blocks'}
              onClick={() => {
                if (parsed.blocks.length === 0) {
                  const placeholder = [createBlock('paragraph')];
                  const ids = allocIds(1);
                  setParsed({ ...parsed, blocks: placeholder });
                  setHistory((prev) =>
                    createHistory({
                      frontmatter: prev.present.frontmatter,
                      blocks: placeholder,
                      blockIds: ids,
                    }),
                  );
                }
                setEditorMode('blocks');
              }}
            >
              {t.modeBlocks}
            </button>
            <button
              type="button"
              className={`segment-btn ${editorMode === 'markdown' ? 'active' : ''}`}
              aria-pressed={editorMode === 'markdown'}
              onClick={() => setEditorMode('markdown')}
            >
              {t.modeMarkdown}
            </button>
          </div>
        </div>

        <div className="journal-editor-topbar-right">
          <div
            className="segmented-control segmented-control--sm"
            role="group"
            aria-label={t.sidePanelLabel}
          >
            <button
              type="button"
              className={`segment-btn ${sidePanel === 'focus' ? 'active' : ''}`}
              aria-pressed={sidePanel === 'focus'}
              onClick={() => setSidePanel('focus')}
            >
              {t.panelFocus}
            </button>
            <button
              type="button"
              className={`segment-btn ${sidePanel === 'filmstrip' ? 'active' : ''}`}
              aria-pressed={sidePanel === 'filmstrip'}
              title={`${t.panelFilmstrip} (⌘⇧F)`}
              onClick={() => setSidePanel('filmstrip')}
            >
              <IconFilm size={13} /> {t.panelFilmstrip}
            </button>
            <button
              type="button"
              className={`segment-btn ${sidePanel === 'preview' ? 'active' : ''}`}
              aria-pressed={sidePanel === 'preview'}
              title={`${t.panelPreview} (⌘⇧P)`}
              onClick={() => setSidePanel('preview')}
            >
              <IconEye size={13} /> {t.panelPreview}
            </button>
          </div>

          {editorMode === 'blocks' && storyPhotoIds.length >= 2 && (
            <div className="journal-rhythm-wrap">
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-secondary"
                aria-expanded={showRhythmMenu}
                onClick={() => setShowRhythmMenu((v) => !v)}
              >
                <IconSparkles size={13} /> {t.shuffleRhythm}
              </button>
              {showRhythmMenu && (
                <div className="journal-rhythm-menu" role="menu">
                  <button
                    type="button"
                    className="journal-slash-item"
                    onClick={() => handleShuffleRhythm('editorial')}
                  >
                    {t.rhythmEditorial}
                  </button>
                  <button
                    type="button"
                    className="journal-slash-item"
                    onClick={() => handleShuffleRhythm('magazine')}
                  >
                    {t.rhythmMagazine}
                  </button>
                  <button
                    type="button"
                    className="journal-slash-item"
                    onClick={() => handleShuffleRhythm('cinema')}
                  >
                    {t.rhythmCinema}
                  </button>
                </div>
              )}
            </div>
          )}

          {editorMode === 'blocks' && (
            <div className="journal-history-actions">
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-secondary"
                disabled={!canUndo(history)}
                aria-label={t.undo}
                title={`${t.undo} (⌘Z)`}
                onClick={handleUndo}
              >
                <IconUndo size={14} />
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-secondary"
                disabled={!canRedo(history)}
                aria-label={t.redo}
                title={`${t.redo} (⌘⇧Z)`}
                onClick={handleRedo}
              >
                <IconRedo size={14} />
              </button>
            </div>
          )}

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-secondary"
            onClick={() => setShowMetaModal(true)}
          >
            <IconGear size={14} /> {isPage ? t.pageSettings : t.storySettings}
          </button>

          {isPage && (
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-secondary"
              onClick={handleTogglePublish}
              disabled={saving}
              title={parsed.frontmatter.draft ? t.publishTitle : t.unpublishTitle}
            >
              {parsed.frontmatter.draft ? t.publish : t.unpublish}
            </button>
          )}

          <a
            href={liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-btn admin-btn-sm admin-btn-secondary"
          >
            <IconLink size={14} /> {t.live}
          </a>

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-primary"
            onClick={() => handleSave()}
            disabled={saving || !dirty}
          >
            {saving ? (
              t.saving
            ) : dirty ? (
              t.saveChanges
            ) : (
              <>
                <IconCheck size={14} /> {t.saved}
              </>
            )}
          </button>
        </div>
      </div>

      <DraftNotice
        status={draft.status}
        subject={isPage ? 'page' : 'entry'}
        onDiscard={discardDraft}
        onRestore={restoreConflictingDraft}
        onDismiss={draft.dismiss}
      />

      {/* Single-Pane Editorial Canvas OR Split Filmstrip / Preview */}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDndStart}
        onDragEnd={handleDndEnd}
        onDragCancel={() => setActiveDrag(null)}
      >
        {sidePanel === 'focus' ? (
          <div className="journal-editor-single">
            <div className="journal-editor-pane-left journal-editor-canvas">{authoringContent}</div>
          </div>
        ) : (
          <div
            className={`journal-editor-split${dragging ? ' is-dragging' : ''}`}
            ref={splitRef}
            style={{ ['--journal-split-left' as string]: `${splitPct}%` }}
          >
            <div className="journal-editor-pane-left journal-editor-canvas">{authoringContent}</div>

            <div
              className="journal-editor-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-label={t.resize}
              aria-valuenow={Math.round(splitPct)}
              aria-valuemin={SPLIT_MIN}
              aria-valuemax={SPLIT_MAX}
              tabIndex={0}
              onMouseDown={onResizerMouseDown}
              onDoubleClick={onResizerDoubleClick}
              onKeyDown={onResizerKeyDown}
            >
              <span className="journal-editor-resizer-grip" aria-hidden="true" />
            </div>

            {sidePanel === 'filmstrip' ? (
              <FilmstripPanel
                usedAssetIds={usedAssetIds}
                albumList={albumList}
                onEnsureAlbums={ensureAlbums}
                initialAlbumId={firstAlbumId}
                onInsertAsset={handleInsertAssetFromFilmstrip}
                onMetaLoaded={(incoming) => setAssetMeta((prev) => ({ ...prev, ...incoming }))}
              />
            ) : (
              <JournalPreview
                parsed={parsed}
                albumAssets={albumAssets}
                assetMeta={assetMeta}
                mapTiles={mapTiles}
              />
            )}
          </div>
        )}
        <DragOverlay dropAnimation={null}>
          {activeDrag?.kind === 'filmstrip' ? (
            <div className="journal-drag-overlay-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/thumbnail/${activeDrag.assetId}`} alt="" />
            </div>
          ) : activeDrag?.kind === 'block' ? (
            <div className="journal-drag-overlay-block">
              <BlockBadge type={activeDrag.blockType} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Page settings: a side panel, so editing never means going back (#722). */}
      {showMetaModal && isPage && (
        <PageSettingsPanel
          frontmatter={parsed.frontmatter}
          onChange={handleFrontmatterChange}
          onClose={() => setShowMetaModal(false)}
        />
      )}

      {/* Metadata Modal */}
      {showMetaModal && !isPage && (
        <StorySettingsModal
          frontmatter={parsed.frontmatter}
          fallbackCoverAssetId={findFirstPhotoAssetId(parsed.blocks, (id) => albumAssets[id])}
          onChange={handleFrontmatterChange}
          onPickAsset={setAssetPickerTarget}
          onClose={() => setShowMetaModal(false)}
        />
      )}

      {/* Album Picker Modal */}
      {albumPickerTarget && albumList !== null && (
        <AlbumPicker
          albums={albumList}
          usedAlbumIds={new Set()}
          onSelect={(albumId) => {
            albumPickerTarget(albumId);
            setAlbumPickerTarget(null);
          }}
          onClose={() => setAlbumPickerTarget(null)}
        />
      )}

      {/* Asset Picker Modal */}
      {assetPickerTarget && (
        <AssetPicker
          title={assetPickerTarget.title}
          max={assetPickerTarget.max}
          min={assetPickerTarget.min}
          enableAlbumSelection={assetPickerTarget.enableAlbumSelection}
          onSelect={(id) => {
            assetPickerTarget.onSelect?.(id);
            setAssetPickerTarget(null);
          }}
          onSelectMany={
            assetPickerTarget.onSelectMany &&
            ((ids) => {
              assetPickerTarget.onSelectMany?.(ids);
              setAssetPickerTarget(null);
            })
          }
          onClose={() => setAssetPickerTarget(null)}
        />
      )}
    </div>
  );
}
