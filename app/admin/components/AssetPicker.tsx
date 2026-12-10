'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useModalDialog } from '@/hooks/useModalDialog';
import { canSelectMore, matchesQuery, toggleSelection } from '@/lib/admin/assetSelection';
import { IconCheck, IconFolder, IconImage, IconSearch, IconSparkles, IconStar } from './Icons';
import { useScrollLock } from './useScrollLock';
import AlbumPicker from './AlbumPicker';
import { useAdminDictionary } from './AdminI18n';
import { adminGet } from './useAdminFetch';

interface AssetInfo {
  id: string;
  originalFileName: string;
  fileCreatedAt: string;
  isFavorite: boolean;
}

interface Props {
  /** Single-select: called with the one asset picked; the caller closes the picker. */
  onSelect?: (assetId: string) => void;
  /**
   * Multi-select (#602): tiles toggle, and a confirm button hands over every
   * picked asset in the order they were picked. Takes precedence over `onSelect`.
   */
  onSelectMany?: (assetIds: string[]) => void;
  /** Most assets `onSelectMany` accepts; unlimited when omitted. */
  max?: number;
  /** Minimum selections required before confirming a multi-select picker. */
  min?: number;
  onClose: () => void;
  currentAssetIds?: string[];
  albumId?: string;
  /** Restrict selection to the given album, with no library or UUID fallback. */
  albumOnly?: boolean;
  /** Preselect assets when reopening a multi-select picker. */
  initialSelectedAssetIds?: string[];
  /** Allow choosing an Immich album as another source in the picker. */
  enableAlbumSelection?: boolean;
  title?: string;
}

type Tab = 'album' | 'favorites' | 'all';

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Remember the last source/album chosen across picker openings in the same
 * session so adding several photos from an album doesn't snap back to Favorites.
 */
let lastPickerSource: { tab: Tab; albumId?: string } | null = null;

export function resetLastPickerSource() {
  lastPickerSource = null;
}

function resolveInitialSource(
  albumId: string | undefined,
  albumOnly: boolean,
  enableAlbumSelection: boolean,
): { tab: Tab; albumId?: string } {
  if (albumOnly || albumId) return { tab: 'album', albumId };
  if (lastPickerSource) {
    if (lastPickerSource.tab === 'album') {
      if (enableAlbumSelection && lastPickerSource.albumId) {
        return { tab: 'album', albumId: lastPickerSource.albumId };
      }
      return { tab: 'favorites', albumId: undefined };
    }
    return { tab: lastPickerSource.tab, albumId: lastPickerSource.albumId };
  }
  return { tab: 'favorites', albumId: undefined };
}

export default function AssetPicker({
  onSelect,
  onSelectMany,
  max,
  min,
  onClose,
  currentAssetIds = [],
  albumId,
  albumOnly = false,
  initialSelectedAssetIds = [],
  enableAlbumSelection = false,
  title,
}: Props) {
  useScrollLock(true);
  const cardRef = useModalDialog(onClose);
  const dict = useAdminDictionary();
  const t = dict.pickers.assetPicker;
  const multi = onSelectMany !== undefined;
  const initialSource = resolveInitialSource(albumId, albumOnly, enableAlbumSelection);
  const [tab, setTab] = useState<Tab>(initialSource.tab);
  const [activeAlbumId, setActiveAlbumId] = useState(initialSource.albumId);
  const [albumList, setAlbumList] = useState<Parameters<typeof AlbumPicker>[0]['albums'] | null>(
    null,
  );
  const [showAlbumPicker, setShowAlbumPicker] = useState(false);
  const [albumLoadError, setAlbumLoadError] = useState<string | null>(null);
  const [assets, setAssets] = useState<AssetInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'text' | 'smart'>('text');
  const [smartFallback, setSmartFallback] = useState(false);
  const [selected, setSelected] = useState<string[]>(initialSelectedAssetIds);
  const [uuidInput, setUuidInput] = useState('');
  const [uuidError, setUuidError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  /**
   * Bumped each time the list starts over (tab, album or search changed). A
   * request is only allowed to touch the list while its generation is current:
   * without this, a slow Favorites answer landing after a switch to All Photos
   * replaced that tab's photos, and ended its spinner early.
   */
  const generation = useRef(0);
  const currentIds = useMemo(() => new Set(currentAssetIds), [currentAssetIds]);

  async function openAlbumPicker() {
    if (albumList === null) {
      const r = await adminGet<{ albums?: NonNullable<typeof albumList> }>(
        '/api/admin/albums',
        dict.shell,
      );
      setAlbumLoadError(r.error);
      if (r.error !== null) return;
      setAlbumList(r.data.albums ?? []);
    }
    setShowAlbumPicker(true);
  }

  // Debounce typing into the query the fetch runs on.
  useEffect(() => {
    const t = setTimeout(() => setQuery(queryInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [queryInput]);

  // The album tab loads the album whole and filters locally; the library tabs
  // search server-side, since they are paged.
  const serverQuery = tab === 'album' ? '' : query;

  const loadAssets = useCallback(
    async (pageNum: number, append: boolean = false) => {
      // A fresh list starts a generation; a further page belongs to the current one.
      const gen = append ? generation.current : ++generation.current;
      const current = () => gen === generation.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setLoadError(null);
        // A "load more" of the previous list will not clear this itself.
        setLoadingMore(false);
      }

      let url: string;
      if (tab === 'album' && activeAlbumId) {
        url = `/api/admin/albums/${activeAlbumId}/assets`;
      } else {
        const params = new URLSearchParams({
          page: pageNum.toString(),
          favorites: tab === 'favorites' ? 'true' : 'false',
        });
        if (serverQuery) {
          params.set('q', serverQuery);
          if (searchMode === 'smart') params.set('mode', 'smart');
        }
        url = `/api/admin/assets?${params}`;
      }
      const r = await adminGet<{
        assets: AssetInfo[];
        nextPage: unknown;
        smartFallback?: boolean;
      }>(url, dict.shell);
      if (!current()) return;
      if (r.error !== null) {
        setLoadError(r.error);
      } else {
        const data = r.data;
        const incoming = data.assets ?? [];
        setAssets((prev) => {
          if (!append) return incoming;
          // Merged filename + description pages can overlap across pages.
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...incoming.filter((a) => !seen.has(a.id))];
        });
        setSmartFallback(Boolean(data.smartFallback));
        setHasMore(data.nextPage !== null);
        setPage(pageNum);
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [tab, activeAlbumId, serverQuery, searchMode, dict.shell],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new source starts an empty list and loads it; paging appends to it, so it stays a function (#821)
    setAssets([]);
    setPage(1);
    setHasMore(false);
    loadAssets(1);
  }, [loadAssets]);

  const visible = tab === 'album' ? assets.filter((a) => matchesQuery(a, query)) : assets;

  // Infinite scroll
  function handleScroll() {
    if (!listRef.current || loadingMore || !hasMore) return;
    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    if (scrollHeight - scrollTop - clientHeight < 200) {
      loadAssets(page + 1, true);
    }
  }

  function pick(id: string) {
    if (currentIds.has(id)) return;
    if (multi) setSelected((s) => toggleSelection(s, id, { disabled: currentIds, max }));
    else onSelect?.(id);
  }

  function confirm() {
    if (multi && selected.length > 0 && selected.length >= (min ?? 0)) onSelectMany(selected);
  }

  function handleUuidSubmit(e: React.FormEvent) {
    e.preventDefault();
    const uuid = uuidInput.trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(uuid)) {
      setUuidError(t.invalidUuid);
      return;
    }
    setUuidError('');
    if (multi) {
      setSelected((s) => toggleSelection(s, uuid.toLowerCase(), { disabled: currentIds, max }));
      setUuidInput('');
    } else {
      onSelect?.(uuid);
    }
  }

  function formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '';
    }
  }

  const full = multi && !canSelectMore(selected, max);
  const selectionHint =
    selected.length === 0
      ? min && min > 1
        ? t.pickAtLeast(min)
        : max && max > 1
          ? t.pickUpTo(max)
          : t.pickPhotos
      : t.selectedCount(
          selected.length,
          max && max > 1 ? max : null,
          min && selected.length < min ? min : null,
        );

  return (
    <div className="picker-overlay" onClick={onClose}>
      <div
        className="asset-picker-modal"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="asset-picker-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="picker-header">
          <h3 id="asset-picker-title">{title || t.defaultTitle}</h3>
          <button className="admin-btn-icon" onClick={onClose} aria-label={dict.common.close}>
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="asset-picker-tabs">
          {enableAlbumSelection && (
            <button
              className={`asset-picker-tab ${tab === 'album' ? 'active' : ''}`}
              aria-pressed={tab === 'album'}
              onClick={() => void openAlbumPicker()}
            >
              <IconFolder size={14} />
              {t.tabs.albums}
            </button>
          )}
          {activeAlbumId && !enableAlbumSelection && (
            <button
              className={`asset-picker-tab ${tab === 'album' ? 'active' : ''}`}
              aria-pressed={tab === 'album'}
              onClick={() => setTab('album')}
            >
              <IconFolder size={14} />
              {t.tabs.thisAlbum}
            </button>
          )}
          {!albumOnly && (
            <>
              <button
                className={`asset-picker-tab ${tab === 'favorites' ? 'active' : ''}`}
                aria-pressed={tab === 'favorites'}
                onClick={() => {
                  setTab('favorites');
                  if (!albumOnly) lastPickerSource = { tab: 'favorites', albumId: activeAlbumId };
                }}
              >
                <IconStar size={14} />
                {t.tabs.favorites}
              </button>
              <button
                className={`asset-picker-tab ${tab === 'all' ? 'active' : ''}`}
                aria-pressed={tab === 'all'}
                onClick={() => {
                  setTab('all');
                  if (!albumOnly) lastPickerSource = { tab: 'all', albumId: activeAlbumId };
                }}
              >
                <IconImage size={14} />
                {t.tabs.allPhotos}
              </button>
            </>
          )}
        </div>
        {albumLoadError && (
          <p className="empty-hint" role="alert">
            {albumLoadError}
          </p>
        )}

        {/* Search */}
        <div className="asset-picker-search">
          <IconSearch size={14} />
          <input
            type="search"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            onKeyDown={(e) => {
              // Enter in the field searches at once instead of submitting anything.
              if (e.key === 'Enter') {
                e.preventDefault();
                setQuery(queryInput.trim());
              }
            }}
            maxLength={100}
            placeholder={
              tab === 'album'
                ? t.filterAlbumPlaceholder
                : searchMode === 'smart'
                  ? t.smartSearchPlaceholder
                  : t.searchPlaceholder
            }
            aria-label={t.searchLabel}
            className="asset-picker-search-input"
          />
          {tab !== 'album' && (
            <button
              type="button"
              className={`admin-btn admin-btn-xs ${searchMode === 'smart' ? 'admin-btn-primary' : ''}`}
              aria-pressed={searchMode === 'smart'}
              title={t.smartSearchHint}
              onClick={() => setSearchMode((m) => (m === 'smart' ? 'text' : 'smart'))}
            >
              <IconSparkles size={12} />
              {t.smartSearchToggle}
            </button>
          )}
        </div>
        {tab !== 'album' && searchMode === 'smart' && smartFallback && serverQuery && (
          <p className="empty-hint" style={{ padding: '0.25rem 1rem 0', margin: 0 }}>
            {t.smartSearchFallback}
          </p>
        )}

        {/* Asset Grid */}
        <div
          className="asset-picker-grid"
          ref={listRef}
          onScroll={handleScroll}
          role="group"
          aria-label={t.gridLabel}
        >
          {loadError && (
            <p className="empty-hint" role="alert">
              {loadError}
            </p>
          )}
          {loading ? (
            <div className="asset-picker-loading">
              <div className="admin-spinner" />
            </div>
          ) : visible.length === 0 ? (
            <p className="empty-hint">
              {query ? t.noMatch(query) : tab === 'favorites' ? t.noFavorites : t.noPhotos}
            </p>
          ) : (
            <>
              {visible.map((asset) => {
                const isUsed = currentIds.has(asset.id);
                const order = selected.indexOf(asset.id);
                const isSelected = order !== -1;
                const blocked = isUsed || (full && !isSelected);
                const label = t.tileLabel(
                  asset.originalFileName,
                  formatDate(asset.fileCreatedAt),
                  isUsed,
                );
                return (
                  <button
                    type="button"
                    key={asset.id}
                    className={`asset-picker-tile ${isUsed ? 'used' : ''} ${
                      isSelected ? 'selected' : ''
                    }`}
                    onClick={() => pick(asset.id)}
                    disabled={blocked}
                    aria-pressed={multi ? isSelected : undefined}
                    aria-label={label}
                    title={`${asset.originalFileName}\n${formatDate(asset.fileCreatedAt)}`}
                  >
                    <img src={`/api/admin/thumbnail/${asset.id}`} alt="" loading="lazy" />
                    {isUsed && (
                      <span className="asset-picker-used-badge" aria-hidden="true">
                        <IconCheck size={11} />
                      </span>
                    )}
                    {isSelected && (
                      <span className="asset-picker-order-badge" aria-hidden="true">
                        {max === 1 ? <IconCheck size={11} /> : order + 1}
                      </span>
                    )}
                    {asset.isFavorite && !isUsed && (
                      <span className="asset-picker-fav-badge" aria-hidden="true">
                        <IconStar size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
              {loadingMore && (
                <div className="asset-picker-loading-more">
                  <div className="admin-spinner" />
                </div>
              )}
            </>
          )}
        </div>

        {/* Selection bar (multi-select) */}
        {multi && (
          <div className="asset-picker-selection">
            <span aria-live="polite">{selectionHint}</span>
            {selected.length > 0 && (
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                onClick={() => setSelected([])}
              >
                {t.clear}
              </button>
            )}
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-primary"
              disabled={selected.length === 0 || selected.length < (min ?? 0)}
              onClick={confirm}
            >
              {t.addPhotos(selected.length)}
            </button>
          </div>
        )}

        {/* UUID Fallback */}
        {!albumOnly && (
          <div className="asset-picker-uuid-section">
            <form onSubmit={handleUuidSubmit} className="asset-picker-uuid-form">
              <input
                type="text"
                value={uuidInput}
                onChange={(e) => {
                  setUuidInput(e.target.value);
                  setUuidError('');
                }}
                placeholder={t.uuidPlaceholder}
                aria-label={t.uuidLabel}
                className="asset-picker-uuid-input"
              />
              <button type="submit" className="admin-btn admin-btn-sm" disabled={!uuidInput.trim()}>
                {dict.common.add}
              </button>
            </form>
            {uuidError && <span className="asset-picker-uuid-error">{uuidError}</span>}
          </div>
        )}
      </div>
      {showAlbumPicker && albumList && (
        <div onClick={(event) => event.stopPropagation()}>
          <AlbumPicker
            albums={albumList}
            usedAlbumIds={new Set()}
            onSelect={(id) => {
              setActiveAlbumId(id);
              setTab('album');
              if (!albumOnly) lastPickerSource = { tab: 'album', albumId: id };
              setQueryInput('');
              setQuery('');
              setShowAlbumPicker(false);
            }}
            onClose={() => setShowAlbumPicker(false)}
          />
        </div>
      )}
    </div>
  );
}
