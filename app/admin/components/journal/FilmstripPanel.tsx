'use client';

import { useEffect, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import type { AdminAssetMeta } from '@/lib/journalAutoCompose';
import { matchesQuery } from '@/lib/admin/assetSelection';
import { IconCheck, IconFolder, IconImage, IconSearch, IconSparkles, IconStar } from '../Icons';
import { useAdminDictionary } from '../AdminI18n';
import { adminGet } from '../useAdminFetch';
import { useLatest } from '../useLatest';

export interface FilmstripAsset {
  id: string;
  originalFileName: string;
  fileCreatedAt: string;
  isFavorite?: boolean;
  aspectRatio?: number;
  captureTime?: string;
  city?: string;
  country?: string;
  camera?: string;
  lens?: string;
  focalLength?: number;
  description?: string;
  lat?: number;
  lng?: number;
}

export interface FilmstripAlbumSummary {
  id: string;
  albumName: string;
  assetCount: number;
}

interface FilmstripPanelProps {
  usedAssetIds: Set<string>;
  albumList: FilmstripAlbumSummary[] | null;
  onEnsureAlbums: () => Promise<FilmstripAlbumSummary[] | null>;
  initialAlbumId?: string;
  onInsertAsset: (assetId: string) => void;
  onMetaLoaded?: (assets: Record<string, AdminAssetMeta>) => void;
}

type FilmstripTab = 'album' | 'favorites' | 'all';

interface FeedState {
  key: string;
  assets: FilmstripAsset[];
  page: number;
  hasMore: boolean;
  error: string | null;
  smartFallback: boolean;
}

const SEARCH_DEBOUNCE_MS = 300;

function DraggableFilmstripTile({
  asset,
  used,
  usedLabel,
  onInsert,
}: {
  asset: FilmstripAsset;
  used: boolean;
  usedLabel: string;
  onInsert: (assetId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `filmstrip:${asset.id}`,
    data: { kind: 'filmstrip-asset', assetId: asset.id },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`journal-filmstrip-tile${used ? ' is-used' : ''}${isDragging ? ' is-dragging' : ''}`}
      onClick={() => onInsert(asset.id)}
      title={asset.originalFileName || asset.id}
      aria-label={`${asset.originalFileName || asset.id}${used ? ` (${usedLabel})` : ''}`}
      {...listeners}
      {...attributes}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/admin/thumbnail/${asset.id}`}
        alt={asset.originalFileName || ''}
        loading="lazy"
        draggable={false}
      />
      {asset.isFavorite && (
        <span className="journal-filmstrip-badge journal-filmstrip-fav" aria-hidden="true">
          <IconStar size={10} />
        </span>
      )}
      {used && (
        <span className="journal-filmstrip-badge journal-filmstrip-used" title={usedLabel}>
          <IconCheck size={10} />
        </span>
      )}
    </button>
  );
}

export function FilmstripPanel({
  usedAssetIds,
  albumList,
  onEnsureAlbums,
  initialAlbumId,
  onInsertAsset,
  onMetaLoaded,
}: FilmstripPanelProps) {
  const dict = useAdminDictionary();
  const t = dict.journal.editor;
  const pt = dict.pickers.assetPicker;

  const [tab, setTab] = useState<FilmstripTab>(initialAlbumId ? 'album' : 'favorites');
  const [activeAlbumId, setActiveAlbumId] = useState(initialAlbumId ?? '');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'text' | 'smart'>('text');
  const [loadingMore, setLoadingMore] = useState(false);

  const [feed, setFeed] = useState<FeedState>({
    key: '',
    assets: [],
    page: 1,
    hasMore: false,
    error: null,
    smartFallback: false,
  });

  const onEnsureAlbumsRef = useLatest(onEnsureAlbums);
  const onMetaLoadedRef = useLatest(onMetaLoaded);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    if (tab === 'album' && albumList === null) {
      void onEnsureAlbumsRef.current();
    }
  }, [tab, albumList, onEnsureAlbumsRef]);

  const serverQuery = tab === 'album' ? '' : query;
  const waitingForAlbumPick = tab === 'album' && !activeAlbumId;
  const requestKey = waitingForAlbumPick
    ? '__album_unselected__'
    : `${tab}:${tab === 'album' ? activeAlbumId : ''}:${serverQuery}:${searchMode}`;
  const isLoading = !waitingForAlbumPick && feed.key !== requestKey;

  useEffect(() => {
    if (waitingForAlbumPick) return;
    let live = true;

    let url: string;
    if (tab === 'album') {
      url = `/api/admin/albums/${activeAlbumId}/assets?types=all&meta=1`;
    } else {
      const params = new URLSearchParams({
        page: '1',
        favorites: tab === 'favorites' ? 'true' : 'false',
      });
      if (serverQuery) {
        params.set('q', serverQuery);
        if (searchMode === 'smart') params.set('mode', 'smart');
      }
      url = `/api/admin/assets?${params}`;
    }

    adminGet<{
      assets: Array<FilmstripAsset & { type?: string }>;
      nextPage: unknown;
      smartFallback?: boolean;
    }>(url, dict.shell).then((r) => {
      if (!live) return;
      if (r.error !== null) {
        setFeed({
          key: requestKey,
          assets: [],
          page: 1,
          hasMore: false,
          error: r.error,
          smartFallback: false,
        });
        return;
      }
      const incoming = r.data.assets ?? [];
      if (tab === 'album' && onMetaLoadedRef.current) {
        const metaMap: Record<string, AdminAssetMeta> = {};
        for (const a of incoming) {
          metaMap[a.id] = {
            id: a.id,
            type: a.type ?? 'IMAGE',
            originalFileName: a.originalFileName ?? '',
            fileCreatedAt: a.fileCreatedAt ?? '',
            isFavorite: Boolean(a.isFavorite),
            ...(a.aspectRatio !== undefined ? { aspectRatio: a.aspectRatio } : {}),
            ...(a.captureTime !== undefined ? { captureTime: a.captureTime } : {}),
            ...(a.city !== undefined ? { city: a.city } : {}),
            ...(a.country !== undefined ? { country: a.country } : {}),
            ...(a.camera !== undefined ? { camera: a.camera } : {}),
            ...(a.lens !== undefined ? { lens: a.lens } : {}),
            ...(a.focalLength !== undefined ? { focalLength: a.focalLength } : {}),
            ...(a.description !== undefined ? { description: a.description } : {}),
            ...(a.lat !== undefined ? { lat: a.lat } : {}),
            ...(a.lng !== undefined ? { lng: a.lng } : {}),
          };
        }
        if (Object.keys(metaMap).length > 0) {
          onMetaLoadedRef.current(metaMap);
        }
      }
      setFeed({
        key: requestKey,
        assets: incoming,
        page: 1,
        hasMore: r.data.nextPage !== null && r.data.nextPage !== undefined,
        error: null,
        smartFallback: Boolean(r.data.smartFallback),
      });
    });

    return () => {
      live = false;
    };
  }, [
    tab,
    activeAlbumId,
    serverQuery,
    searchMode,
    waitingForAlbumPick,
    requestKey,
    dict.shell,
    onMetaLoadedRef,
  ]);

  async function handleLoadMore() {
    if (loadingMore || !feed.hasMore || tab === 'album') return;
    const nextPage = feed.page + 1;
    setLoadingMore(true);
    const params = new URLSearchParams({
      page: nextPage.toString(),
      favorites: tab === 'favorites' ? 'true' : 'false',
    });
    if (serverQuery) {
      params.set('q', serverQuery);
      if (searchMode === 'smart') params.set('mode', 'smart');
    }
    const r = await adminGet<{
      assets: FilmstripAsset[];
      nextPage: unknown;
      smartFallback?: boolean;
    }>(`/api/admin/assets?${params}`, dict.shell);
    setLoadingMore(false);
    if (r.error !== null) return;
    setFeed((prev) => {
      if (prev.key !== requestKey) return prev;
      const seen = new Set(prev.assets.map((a) => a.id));
      return {
        ...prev,
        page: nextPage,
        hasMore: r.data.nextPage !== null && r.data.nextPage !== undefined,
        assets: [...prev.assets, ...(r.data.assets ?? []).filter((a) => !seen.has(a.id))],
      };
    });
  }

  const visibleAssets = waitingForAlbumPick
    ? []
    : tab === 'album' && query
      ? feed.assets.filter((a) =>
          matchesQuery({ originalFileName: a.originalFileName ?? '' }, query),
        )
      : feed.assets;

  return (
    <aside className="journal-filmstrip-pane" aria-label={t.panelFilmstrip}>
      <div className="journal-filmstrip-header">
        <div className="journal-filmstrip-tabs" role="tablist" aria-label={t.panelFilmstrip}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'album'}
            className={`admin-btn admin-btn-xs ${tab === 'album' ? 'admin-btn-primary' : ''}`}
            onClick={() => {
              setTab('album');
              if (albumList === null) void onEnsureAlbums();
            }}
          >
            <IconFolder size={12} /> {pt.tabs.albums}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'favorites'}
            className={`admin-btn admin-btn-xs ${tab === 'favorites' ? 'admin-btn-primary' : ''}`}
            onClick={() => setTab('favorites')}
          >
            <IconStar size={12} /> {pt.tabs.favorites}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            className={`admin-btn admin-btn-xs ${tab === 'all' ? 'admin-btn-primary' : ''}`}
            onClick={() => setTab('all')}
          >
            <IconImage size={12} /> {pt.tabs.allPhotos}
          </button>
        </div>

        {tab === 'album' && (
          <div className="journal-filmstrip-album-select">
            <select
              className="admin-input"
              aria-label={t.filmstripAlbumSelect}
              value={activeAlbumId}
              onChange={(e) => setActiveAlbumId(e.target.value)}
            >
              <option value="">{t.filmstripChooseAlbum}</option>
              {(albumList ?? []).map((album) => (
                <option key={album.id} value={album.id}>
                  {album.albumName} ({album.assetCount})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="journal-filmstrip-search">
          <IconSearch size={13} />
          <input
            type="search"
            className="asset-picker-search-input"
            value={queryInput}
            maxLength={100}
            placeholder={
              tab === 'album'
                ? pt.filterAlbumPlaceholder
                : searchMode === 'smart'
                  ? pt.smartSearchPlaceholder
                  : pt.searchPlaceholder
            }
            aria-label={pt.searchLabel}
            onChange={(e) => setQueryInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setQuery(queryInput.trim());
              }
            }}
          />
          {tab !== 'album' && (
            <button
              type="button"
              className={`admin-btn admin-btn-xs ${searchMode === 'smart' ? 'admin-btn-primary' : ''}`}
              aria-pressed={searchMode === 'smart'}
              title={pt.smartSearchHint}
              onClick={() => setSearchMode((m) => (m === 'smart' ? 'text' : 'smart'))}
            >
              <IconSparkles size={12} /> {pt.smartSearchToggle}
            </button>
          )}
        </div>

        {tab !== 'album' && searchMode === 'smart' && feed.smartFallback && serverQuery && (
          <p className="journal-filmstrip-notice">{pt.smartSearchFallback}</p>
        )}
        <p className="journal-filmstrip-hint">{t.filmstripHint}</p>
      </div>

      <div className="journal-filmstrip-scroll">
        {feed.error && !waitingForAlbumPick && (
          <p className="empty-hint" role="alert">
            {feed.error}
          </p>
        )}
        {waitingForAlbumPick ? (
          <p className="empty-hint">{t.filmstripChooseAlbum}</p>
        ) : isLoading ? (
          <p className="empty-hint">{t.filmstripLoading}</p>
        ) : visibleAssets.length === 0 ? (
          <p className="empty-hint">{t.filmstripEmpty}</p>
        ) : (
          <>
            <div className="journal-filmstrip-grid">
              {visibleAssets.map((asset) => (
                <DraggableFilmstripTile
                  key={asset.id}
                  asset={asset}
                  used={usedAssetIds.has(asset.id)}
                  usedLabel={t.filmstripUsedBadge}
                  onInsert={onInsertAsset}
                />
              ))}
            </div>
            {feed.hasMore && tab !== 'album' && (
              <div className="journal-filmstrip-more">
                <button
                  type="button"
                  className="admin-btn admin-btn-xs admin-btn-secondary"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  {loadingMore ? t.filmstripLoading : t.filmstripLoadMore}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
