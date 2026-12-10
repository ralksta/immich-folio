'use client';

import { useState, useEffect, useRef } from 'react';
import type { ParsedJournal, JournalBlock } from '@/lib/journal';
import {
  parseJournalMarkdown,
  serializeJournalMarkdown,
  collectAssetIds,
  findFirstPhotoAssetId,
} from '@/lib/journal';
import {
  IconFileText,
  IconSparkles,
  IconQuote,
  IconCamera,
  IconArrowLeftRight,
  IconTrash,
  IconChevronUp,
  IconChevronDown,
  IconGear,
  IconLink,
  IconCheck,
  IconGrid,
  IconColumns,
  IconMap,
  IconFolder,
  IconPlus,
  IconUndo,
  IconRedo,
} from '../Icons';
import AssetPicker from '../AssetPicker';
import AlbumPicker from '../AlbumPicker';
import { SortableBlockList, SortableBlockCard } from '../SortableBlocks';
import { arrayMove } from '@dnd-kit/sortable';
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
import {
  createBlock,
  createPhotoBlocks,
  fillAssetSlots,
  insertBlocksAt,
  moveBlock,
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

  // In-place insert popover state & auto-focus tracking
  const [openInsertIdx, setOpenInsertIdx] = useState<number | null>(null);
  const blocksListRef = useRef<HTMLDivElement>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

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

  // Close the in-place insert popover on Escape or outside click.
  useEffect(() => {
    if (openInsertIdx === null) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.journal-insert-slot.is-open')) {
        setOpenInsertIdx(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenInsertIdx(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openInsertIdx]);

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

  // Keyboard shortcuts: Cmd/Ctrl+S (Save) and Cmd/Ctrl+Z / Shift+Z / Ctrl+Y (Undo/Redo in blocks mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveRef.current();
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
        `/api/admin/albums/${albumId}/assets?types=all`,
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

  // A failed load opens no picker: an empty list would read as "no albums in
  // Immich". The next click tries again.
  const openAlbumPicker = (onSelect: (albumId: string) => void) => {
    if (albumList !== null) {
      setAlbumPickerTarget(() => onSelect);
      return;
    }
    adminGet<{ albums?: NonNullable<typeof albumList> }>('/api/admin/albums', dict.shell).then(
      (r) => {
        if (r.error !== null) {
          notify('error', t.albumListFailed(r.error));
          return;
        }
        setAlbumList(r.data.albums ?? []);
        setAlbumPickerTarget(() => onSelect);
      },
    );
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
    // An edit like any other until the save lands: a failed or refused save
    // must leave the flipped flag unsaved, not shown as "Saved" (a success
    // clears it again).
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

  const handleAddBlockAt = (type: JournalBlock['type'], at: number) => {
    insertBlocksAtIndex(at, [createBlock(type)], { focusFirst: true });
  };

  const openPhotoInsertPicker = (kindToPick: 'photo' | 'photos' | 'pair' | 'grid', at: number) => {
    setOpenInsertIdx(null);
    if (kindToPick === 'photo') {
      setAssetPickerTarget({
        title: pickerTitles.storyPhoto,
        enableAlbumSelection: true,
        onSelect: (id) =>
          insertBlocksAtIndex(at, [
            { type: 'photo', assetId: id, caption: '', layout: 'contained' },
          ]),
      });
    } else if (kindToPick === 'photos') {
      setAssetPickerTarget({
        title: pickerTitles.photos,
        enableAlbumSelection: true,
        onSelectMany: (ids) => insertBlocksAtIndex(at, createPhotoBlocks(ids)),
      });
    } else if (kindToPick === 'pair') {
      setAssetPickerTarget({
        title: pickerTitles.pair,
        max: 2,
        min: 2,
        enableAlbumSelection: true,
        onSelectMany: (ids) =>
          insertBlocksAtIndex(at, [
            {
              type: 'photo-pair',
              assetIds: [ids[0] ?? '', ids[1] ?? ''],
              caption: '',
            },
          ]),
      });
    } else {
      setAssetPickerTarget({
        title: pickerTitles.grid,
        min: 3,
        enableAlbumSelection: true,
        onSelectMany: (ids) =>
          insertBlocksAtIndex(at, [
            {
              type: 'photo-grid',
              assetIds: fillAssetSlots(['', '', ''], ids),
              caption: '',
            },
          ]),
      });
    }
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

  const renderInsertSlot = (at: number) => {
    const isOpen = openInsertIdx === at;
    return (
      <div className={`journal-insert-slot${isOpen ? ' is-open' : ''}`}>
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
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => openPhotoInsertPicker('photo', at)}
            >
              <IconCamera size={12} /> {t.addPhoto}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => openPhotoInsertPicker('photos', at)}
            >
              <IconCamera size={12} /> {t.addPhotos}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => openPhotoInsertPicker('pair', at)}
            >
              <IconArrowLeftRight size={12} /> {t.addPair}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => openPhotoInsertPicker('grid', at)}
            >
              <IconGrid size={12} /> {t.addGrid}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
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
      </div>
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

          {/* The admin's segmented control (QA A-18). As `admin-btn-xs` buttons the
              active one never showed: `.admin-btn-xs` sets its own background
              after `.admin-btn-primary`, so both modes looked identical. */}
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

      {/* Split Screen */}
      <div
        className={`journal-editor-split${dragging ? ' is-dragging' : ''}`}
        ref={splitRef}
        style={{ ['--journal-split-left' as string]: `${splitPct}%` }}
      >
        {/* Left: Authoring Pane */}
        <div className="journal-editor-pane-left">
          {editorMode === 'markdown' ? (
            <textarea
              className="journal-raw-markdown-editor"
              value={rawMarkdown}
              onChange={(e) => handleMarkdownChange(e.target.value)}
              placeholder={t.markdownPlaceholder}
            />
          ) : (
            <div>
              {/* Add Block Toolbar */}
              <div className="essay-toolbar-sticky">
                <span className="essay-toolbar-label">{t.addBlock}</span>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs"
                  onClick={() => handleAddBlockAt('paragraph', parsed.blocks.length)}
                >
                  <IconFileText size={13} /> {t.addText}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs"
                  onClick={() => handleAddBlockAt('heading', parsed.blocks.length)}
                >
                  <IconSparkles size={13} /> {t.addHeading}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs"
                  onClick={() => handleAddBlockAt('quote', parsed.blocks.length)}
                >
                  <IconQuote size={13} /> {t.addQuote}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs"
                  onClick={() => handleAddBlockAt('facts', parsed.blocks.length)}
                >
                  <IconColumns size={13} /> {t.addFacts}
                </button>
                <div className="essay-toolbar-divider" />
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-primary"
                  onClick={() => openPhotoInsertPicker('photo', parsed.blocks.length)}
                >
                  <IconCamera size={13} /> {t.addPhoto}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-primary"
                  onClick={() => openPhotoInsertPicker('photos', parsed.blocks.length)}
                >
                  <IconCamera size={13} /> {t.addPhotos}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-primary"
                  onClick={() => openPhotoInsertPicker('pair', parsed.blocks.length)}
                >
                  <IconArrowLeftRight size={13} /> {t.addPair}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-primary"
                  onClick={() => openPhotoInsertPicker('grid', parsed.blocks.length)}
                >
                  <IconGrid size={13} /> {t.addGrid}
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-primary"
                  onClick={() => handleAddBlockAt('album', parsed.blocks.length)}
                >
                  <IconFolder size={13} /> {t.addAlbum}
                </button>
                {/* No map block on content pages in v1 (#722). */}
                {!isPage && (
                  <button
                    type="button"
                    className="admin-btn admin-btn-xs"
                    onClick={() => handleAddBlockAt('map', parsed.blocks.length)}
                  >
                    <IconMap size={13} /> {t.addMap}
                  </button>
                )}
              </div>

              {/* Blocks List */}
              <SortableBlockList
                count={parsed.blocks.length}
                ids={blockIds}
                onReorder={handleReorderBlock}
              >
                <div className="journal-blocks-list" ref={blocksListRef}>
                  {renderInsertSlot(0)}
                  {parsed.blocks.map((block, idx) => {
                    const blockId = blockIds[idx] ?? `blk-${idx}`;
                    return (
                      <div key={blockId} data-block-id={blockId}>
                        <SortableBlockCard
                          index={idx}
                          id={blockId}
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
                          />
                        </SortableBlockCard>
                        {renderInsertSlot(idx + 1)}
                      </div>
                    );
                  })}
                </div>
              </SortableBlockList>
            </div>
          )}
        </div>

        {/* Draggable divider */}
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

        {/* Right: Live Preview Pane */}
        <JournalPreview parsed={parsed} albumAssets={albumAssets} mapTiles={mapTiles} />
      </div>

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
