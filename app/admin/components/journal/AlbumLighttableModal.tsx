'use client';

import { useEffect, useMemo, useState } from 'react';
import { useModalDialog } from '@/hooks/useModalDialog';
import {
  summarizeAutoCompose,
  type AdminAssetMeta,
  type AutoComposeOptions,
} from '@/lib/journalAutoCompose';
import { IconCheck, IconSearch, IconStar, IconX } from '../Icons';
import { useScrollLock } from '../useScrollLock';
import { useAdminDictionary } from '../AdminI18n';
import { adminGet } from '../useAdminFetch';

interface AlbumLighttableModalProps {
  albumId: string;
  albumName?: string;
  title?: string;
  initialSelectedAssetIds?: string[];
  initialOptions?: Partial<AutoComposeOptions>;
  mapEnabled?: boolean;
  onConfirm: (result: { assets: AdminAssetMeta[]; options: AutoComposeOptions }) => void;
  onClose: () => void;
}

type DayFilter = 'all' | string;

export function AlbumLighttableModal({
  albumId,
  albumName,
  title,
  initialSelectedAssetIds = [],
  initialOptions,
  mapEnabled = true,
  onConfirm,
  onClose,
}: AlbumLighttableModalProps) {
  useScrollLock(true);
  const cardRef = useModalDialog(onClose);
  const dict = useAdminDictionary();
  const t = dict.journal.lighttable;

  const [assets, setAssets] = useState<AdminAssetMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedAssetIds);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [query, setQuery] = useState('');

  const [autoRhythm, setAutoRhythm] = useState(initialOptions?.autoRhythm ?? true);
  const [autoChapters, setAutoChapters] = useState(initialOptions?.autoChapters ?? true);
  const [autoFacts, setAutoFacts] = useState(initialOptions?.autoFacts ?? true);
  const [autoMap, setAutoMap] = useState(initialOptions?.autoMap ?? true);
  const [useDescriptions, setUseDescriptions] = useState(
    initialOptions?.useDescriptionsAsCaptions ?? false,
  );

  useEffect(() => {
    let live = true;
    adminGet<{ assets: AdminAssetMeta[] }>(
      `/api/admin/albums/${albumId}/assets?meta=1`,
      dict.shell,
    ).then((r) => {
      if (!live) return;
      if (r.error !== null) {
        setLoadError(r.error);
      } else {
        setAssets(r.data.assets ?? []);
      }
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [albumId, dict.shell]);

  const distinctDays = useMemo(() => {
    const days = new Set<string>();
    for (const a of assets) {
      const d = (a.captureTime || a.fileCreatedAt)?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
      if (d) days.add(d);
    }
    return Array.from(days).sort();
  }, [assets]);

  const favCount = useMemo(() => assets.filter((a) => a.isFavorite).length, [assets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (favoritesOnly && !a.isFavorite) return false;
      if (dayFilter !== 'all') {
        const d = (a.captureTime || a.fileCreatedAt)?.slice(0, 10);
        if (d !== dayFilter) return false;
      }
      if (q) {
        const hay = [a.originalFileName, a.city, a.country, a.description]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, favoritesOnly, dayFilter, query]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAssets = useMemo(() => {
    const byId = new Map(assets.map((a) => [a.id, a]));
    return selectedIds.map((id) => byId.get(id)).filter((a): a is AdminAssetMeta => Boolean(a));
  }, [assets, selectedIds]);

  const summary = useMemo(
    () =>
      summarizeAutoCompose(selectedAssets, {
        autoRhythm,
        autoChapters,
        autoFacts,
        autoMap,
        mapEnabled,
        labels: dict.journal.autoComposeLabels,
      }),
    [selectedAssets, autoRhythm, autoChapters, autoFacts, autoMap, mapEnabled, dict],
  );

  const toggleAsset = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectVisible = () => {
    setSelectedIds((prev) => {
      const next = [...prev];
      const seen = new Set(prev);
      for (const item of visible) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          next.push(item.id);
        }
      }
      return next;
    });
  };

  return (
    <div className="picker-overlay" onClick={onClose}>
      <div
        className="asset-picker-modal journal-lighttable-modal"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lighttable-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="picker-header">
          <div>
            <h3 id="lighttable-title">{title || t.title(albumName)}</h3>
            {assets.length > 0 && (
              <span className="journal-lighttable-sub">
                {t.albumStats(assets.length, favCount)}
              </span>
            )}
          </div>
          <button
            type="button"
            className="admin-btn-icon"
            onClick={onClose}
            aria-label={dict.common.close}
          >
            <IconX size={14} />
          </button>
        </div>

        {/* Filters */}
        <div className="journal-lighttable-filters">
          <div className="asset-picker-tabs">
            <button
              type="button"
              className={`asset-picker-tab${!favoritesOnly ? ' active' : ''}`}
              aria-pressed={!favoritesOnly}
              onClick={() => setFavoritesOnly(false)}
            >
              {t.filterAll(assets.length)}
            </button>
            {favCount > 0 && (
              <button
                type="button"
                className={`asset-picker-tab${favoritesOnly ? ' active' : ''}`}
                aria-pressed={favoritesOnly}
                onClick={() => setFavoritesOnly(true)}
              >
                <IconStar size={13} /> {t.filterFavorites(favCount)}
              </button>
            )}
            {distinctDays.length >= 2 && (
              <select
                aria-label={t.filterByDay}
                className="admin-input journal-lighttable-day-select"
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
              >
                <option value="all">{t.allDays(distinctDays.length)}</option>
                {distinctDays.map((day, idx) => (
                  <option key={day} value={day}>
                    {t.dayOption(idx + 1, day)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="journal-lighttable-search-row">
            <div className="asset-picker-search" style={{ flex: 1, margin: 0 }}>
              <IconSearch size={14} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="asset-picker-search-input"
              />
            </div>
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-secondary"
              disabled={visible.length === 0}
              onClick={selectVisible}
            >
              {t.selectVisible(visible.length)}
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                className="admin-btn admin-btn-xs admin-btn-secondary"
                onClick={() => setSelectedIds([])}
              >
                {t.clear}
              </button>
            )}
          </div>
        </div>

        {/* Grid */}
        <div className="asset-picker-grid" role="group" aria-label={t.gridLabel}>
          {loadError ? (
            <p className="empty-hint" role="alert">
              {loadError}
            </p>
          ) : loading ? (
            <div className="asset-picker-loading">
              <div className="admin-spinner" />
            </div>
          ) : visible.length === 0 ? (
            <p className="empty-hint">{t.noMatch}</p>
          ) : (
            visible.map((asset) => {
              const order = selectedIds.indexOf(asset.id);
              const isSelected = selectedSet.has(asset.id);
              const metaParts = [
                asset.originalFileName,
                asset.city,
                asset.captureTime?.slice(0, 10),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <button
                  type="button"
                  key={asset.id}
                  className={`asset-picker-tile${isSelected ? ' selected' : ''}`}
                  aria-pressed={isSelected}
                  aria-label={metaParts}
                  title={metaParts}
                  onClick={() => toggleAsset(asset.id)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/admin/thumbnail/${asset.id}`} alt="" loading="lazy" />
                  {isSelected && (
                    <span className="asset-picker-order-badge" aria-hidden="true">
                      {order + 1}
                    </span>
                  )}
                  {asset.isFavorite && (
                    <span className="asset-picker-fav-badge" aria-hidden="true">
                      <IconStar size={14} />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Smart Draft Options + Confirm */}
        <div className="journal-lighttable-footer">
          <div className="journal-lighttable-toggles">
            <label className="journal-lighttable-toggle">
              <input
                type="checkbox"
                checked={autoRhythm}
                onChange={(e) => setAutoRhythm(e.target.checked)}
              />
              {t.toggleRhythm}
            </label>
            <label className="journal-lighttable-toggle">
              <input
                type="checkbox"
                checked={autoChapters}
                onChange={(e) => setAutoChapters(e.target.checked)}
              />
              {t.toggleChapters}
            </label>
            <label className="journal-lighttable-toggle">
              <input
                type="checkbox"
                checked={autoFacts}
                onChange={(e) => setAutoFacts(e.target.checked)}
              />
              {t.toggleFacts}
            </label>
            {mapEnabled && (
              <label className="journal-lighttable-toggle">
                <input
                  type="checkbox"
                  checked={autoMap}
                  onChange={(e) => setAutoMap(e.target.checked)}
                />
                {t.toggleMap}
              </label>
            )}
            {summary.descriptionCount > 0 && (
              <label className="journal-lighttable-toggle">
                <input
                  type="checkbox"
                  checked={useDescriptions}
                  onChange={(e) => setUseDescriptions(e.target.checked)}
                />
                {t.toggleDescriptions(summary.descriptionCount)}
              </label>
            )}
          </div>

          <div className="journal-lighttable-confirm-row">
            <span className="journal-lighttable-summary" aria-live="polite">
              {selectedAssets.length > 0 ? t.summaryText(summary) : t.pickPrompt}
            </span>
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-primary"
              disabled={selectedAssets.length === 0}
              onClick={() =>
                onConfirm({
                  assets: selectedAssets,
                  options: {
                    autoRhythm,
                    autoChapters,
                    autoFacts,
                    autoMap,
                    useDescriptionsAsCaptions: useDescriptions,
                  },
                })
              }
            >
              <IconCheck size={14} /> {t.confirm(selectedAssets.length)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
