'use client';

import type { ReactNode } from 'react';
import {
  collectAssetIds,
  isValidCoordinate,
  renderInlineMarkdown,
  type JournalBlock,
  type MapItem,
} from '@/lib/journal';
import type { AlbumAssetRef } from '@/lib/journalAlbum';
import {
  buildAutoFacts,
  resolveClientMapPins,
  type AdminAssetMeta,
} from '@/lib/journalAutoCompose';
import { escapeHtml } from '@/lib/escapeHtml';
import type { MapTilesConfig } from '@/lib/mapTiles';
import type AlbumPicker from '../AlbumPicker';
import { LeafletMap } from '@/components/LeafletMap';
import {
  IconArrowLeftRight,
  IconCamera,
  IconChevronDown,
  IconChevronUp,
  IconFolder,
  IconMap,
  IconPlus,
  IconSparkles,
  IconStar,
  IconX,
} from '../Icons';
import { InlineMarkdownField } from '../InlineMarkdownField';
import { fillAssetSlots, isLegacyAssetRef, reorderGridPhotos, swapPairPhotos } from './blockOps';
import { useAdminDictionary } from '../AdminI18n';

/** What the asset picker is opened for: its title, and where the pick goes. */
export interface AssetPickTarget {
  title: string;
  onSelect?: (assetId: string) => void;
  /** Multi-select: several picks confirmed at once (#602). */
  onSelectMany?: (assetIds: string[]) => void;
  /** Most assets `onSelectMany` takes. */
  max?: number;
  /** Minimum assets required to confirm a multi-select pick. */
  min?: number;
  /** Offer album browsing alongside the library sources. */
  enableAlbumSelection?: boolean;
}

interface BlockFieldsProps {
  block: JournalBlock;
  onChange: (block: JournalBlock) => void;
  onPickAsset: (target: AssetPickTarget) => void;
  onPickAlbum: (onSelect: (albumId: string) => void) => void;
  /** Assets of the albums referenced by album blocks, as loaded so far. */
  albumAssets: Record<string, AlbumAssetRef[]>;
  /** Why an album's photos did not load, by album ID. */
  albumErrors?: Record<string, string>;
  /** The picker's album list, once fetched — used for the album's name. */
  albumList: Parameters<typeof AlbumPicker>[0]['albums'] | null;
  mapEnabled?: boolean;
  mapTiles?: MapTilesConfig;
  /** Split a paragraph on double-Enter into two separate paragraph blocks. */
  onSplitParagraph?: (beforeHtml: string, afterHtml: string) => void;
  /** Delete an empty text/heading/quote block on Backspace. */
  onBackspaceEmpty?: () => void;
  /** Optional key handler for slash command navigation inside paragraph fields. */
  onParagraphKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => void;
  /** Floating slash menu rendered directly under a `/` paragraph. */
  slashMenu?: ReactNode;
  /** Cached Immich metadata keyed by asset UUID. */
  assetMeta?: Record<string, AdminAssetMeta>;
  /** Ordered metadata for story photos (used for Auto-Facts and live map pins). */
  storyAssetsMeta?: AdminAssetMeta[];
  /** Entry photo IDs in reading order (used for `all-photos` map pins). */
  entryPhotoIds?: string[];
  /** Current entry cover asset ID, if set. */
  coverAssetId?: string;
  onSetCover?: (assetId: string) => void;
  /** Merge this photo block with the adjacent following photo block into a pair. */
  canPairWithNext?: boolean;
  onPairWithNext?: () => void;
  /** Split a `photo-pair` into two single `photo` blocks. */
  onSplitPair?: () => void;
}

const PHOTO_LAYOUTS = ['contained', 'wide', 'fullbleed'] as const;

/**
 * The editorial canvas form of one block in the journal editor (#555).
 * Every edit goes out through `onChange` as a whole new block; the editor owns
 * the block list and its order.
 */
export function BlockFields({
  block,
  onChange,
  onPickAsset,
  onPickAlbum,
  albumAssets,
  albumErrors,
  albumList,
  mapEnabled,
  mapTiles,
  onSplitParagraph,
  onBackspaceEmpty,
  onParagraphKeyDown,
  slashMenu,
  assetMeta,
  storyAssetsMeta,
  entryPhotoIds,
  coverAssetId,
  onSetCover,
  canPairWithNext,
  onPairWithNext,
  onSplitPair,
}: BlockFieldsProps) {
  const dict = useAdminDictionary();
  const t = dict.journal.blocks;
  const pickerTitles = dict.journal.pickerTitles;

  return (
    <div className="journal-block-body">
      {block.type === 'heading' && (
        <div className="journal-quiet-heading-row">
          <input
            type="text"
            className={`journal-quiet-heading journal-quiet-heading--h${block.level}`}
            placeholder={t.headingPlaceholder}
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            onKeyDown={(e) => {
              if (
                onBackspaceEmpty &&
                e.key === 'Backspace' &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                block.text.length === 0
              ) {
                e.preventDefault();
                onBackspaceEmpty();
              }
            }}
          />
          <div
            className="segmented-control segmented-control--sm journal-heading-levels"
            role="group"
            aria-label={t.headingLevel}
          >
            {([1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`segment-btn${block.level === lvl ? ' active' : ''}`}
                aria-pressed={block.level === lvl}
                onClick={() => onChange({ ...block, level: lvl })}
              >
                H{lvl}
              </button>
            ))}
          </div>
        </div>
      )}

      {block.type === 'paragraph' && (
        <div className="journal-quiet-paragraph-wrap">
          <InlineMarkdownField
            multiline
            autoGrow
            aria-label={t.text}
            className="journal-quiet-paragraph"
            rows={1}
            placeholder={t.textPlaceholder}
            html={block.html}
            onChange={(html) => onChange({ ...block, html })}
            onSplitParagraph={onSplitParagraph}
            onBackspaceEmpty={onBackspaceEmpty}
            onKeyDown={onParagraphKeyDown}
          />
          {slashMenu}
        </div>
      )}

      {block.type === 'quote' && (
        <div className="journal-quiet-quote">
          <InlineMarkdownField
            multiline
            autoGrow
            className="journal-quiet-quote-text"
            rows={1}
            html={block.text}
            placeholder={t.quotePlaceholder}
            onChange={(text) => onChange({ ...block, text })}
            onBackspaceEmpty={onBackspaceEmpty}
          />
          <input
            type="text"
            className="journal-quiet-quote-author"
            value={block.author || ''}
            placeholder={t.authorPlaceholder}
            onChange={(e) => onChange({ ...block, author: e.target.value })}
          />
        </div>
      )}

      {block.type === 'photo' && isLegacyAssetRef(block.assetId) && (
        <p className="journal-block-warning">{t.legacyRef(block.assetId)}</p>
      )}

      {block.type === 'photo' && (
        <div
          className={`journal-canvas-photo journal-canvas-photo--${block.layout}`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === '1') onChange({ ...block, layout: 'contained' });
            else if (e.key === '2') onChange({ ...block, layout: 'wide' });
            else if (e.key === '3') onChange({ ...block, layout: 'fullbleed' });
          }}
        >
          <div className="journal-canvas-photo-stage">
            <button
              type="button"
              className="journal-canvas-photo-trigger"
              aria-label={block.assetId ? t.changePhoto : t.pickPhoto}
              onClick={() =>
                onPickAsset({
                  title: pickerTitles.storyPhoto,
                  enableAlbumSelection: true,
                  onSelect: (id) => onChange({ ...block, assetId: id }),
                })
              }
            >
              {block.assetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/admin/thumbnail/${block.assetId}`}
                  alt=""
                  style={
                    assetMeta?.[block.assetId]?.aspectRatio
                      ? { aspectRatio: `${assetMeta[block.assetId].aspectRatio}` }
                      : undefined
                  }
                />
              ) : (
                <span className="journal-canvas-photo-empty">{t.pick}</span>
              )}
            </button>

            <div className="journal-photo-pill" role="toolbar" aria-label={t.photoLayout}>
              <div className="segmented-control segmented-control--sm">
                {PHOTO_LAYOUTS.map((layout, idx) => (
                  <button
                    key={layout}
                    type="button"
                    className={`segment-btn${block.layout === layout ? ' active' : ''}`}
                    aria-pressed={block.layout === layout}
                    title={`${layout} (${idx + 1})`}
                    onClick={() => onChange({ ...block, layout })}
                  >
                    {layout === 'contained'
                      ? t.pillContained
                      : layout === 'wide'
                        ? t.pillWide
                        : t.pillFullbleed}
                  </button>
                ))}
              </div>

              {block.assetId && onSetCover && (
                <button
                  type="button"
                  className={`admin-btn admin-btn-xs${
                    coverAssetId === block.assetId ? ' admin-btn-primary' : ''
                  }`}
                  aria-pressed={coverAssetId === block.assetId}
                  onClick={() => onSetCover(block.assetId)}
                >
                  <IconStar size={11} /> {t.setCover}
                </button>
              )}

              {canPairWithNext && onPairWithNext && (
                <button type="button" className="admin-btn admin-btn-xs" onClick={onPairWithNext}>
                  <IconArrowLeftRight size={11} /> {t.pairWithNext}
                </button>
              )}

              <button
                type="button"
                className="admin-btn admin-btn-xs"
                onClick={() =>
                  onPickAsset({
                    title: pickerTitles.storyPhoto,
                    enableAlbumSelection: true,
                    onSelect: (id) => onChange({ ...block, assetId: id }),
                  })
                }
              >
                {t.replacePhoto}
              </button>
            </div>
          </div>

          <div className="journal-canvas-caption-row">
            <InlineMarkdownField
              className="journal-quiet-caption"
              placeholder={t.captionPlaceholder}
              html={block.caption}
              onChange={(caption) => onChange({ ...block, caption })}
            />
            {block.assetId && assetMeta?.[block.assetId]?.description && !block.caption && (
              <button
                type="button"
                className="admin-btn admin-btn-xs"
                onClick={() =>
                  onChange({
                    ...block,
                    caption: renderInlineMarkdown(assetMeta[block.assetId]!.description!),
                  })
                }
              >
                <IconSparkles size={11} /> {t.useImmichCaption}
              </button>
            )}
          </div>
        </div>
      )}

      {block.type === 'photo-pair' && block.assetIds.some(isLegacyAssetRef) && (
        <p className="journal-block-warning">
          {t.legacyRefs(block.assetIds.filter(isLegacyAssetRef))}
        </p>
      )}

      {block.type === 'photo-pair' && (
        <div className="journal-canvas-pair">
          <div className="journal-canvas-pair-grid">
            {[0, 1].map((pIdx) => (
              <button
                type="button"
                key={pIdx}
                className="journal-canvas-pair-tile"
                aria-label={
                  block.assetIds[pIdx] ? t.changePairPhoto(pIdx + 1) : t.pickPairPhoto(pIdx + 1)
                }
                onClick={() =>
                  onPickAsset({
                    title: pickerTitles.pairPhoto(pIdx + 1),
                    enableAlbumSelection: true,
                    onSelect: (id) => {
                      const newIds = [...block.assetIds] as [string, string];
                      newIds[pIdx] = id;
                      onChange({ ...block, assetIds: newIds });
                    },
                  })
                }
              >
                {block.assetIds[pIdx] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/admin/thumbnail/${block.assetIds[pIdx]}`} alt="" />
                ) : (
                  <span className="journal-canvas-photo-empty">{t.pickPairSlot(pIdx + 1)}</span>
                )}
              </button>
            ))}
          </div>
          <div className="journal-canvas-pair-actions">
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onPickAsset({
                  title: pickerTitles.pair,
                  max: 2,
                  enableAlbumSelection: true,
                  onSelectMany: (ids) => {
                    const base = ids.length >= 2 ? ['', ''] : [...block.assetIds];
                    const [a, b] = fillAssetSlots(base, ids, 2);
                    onChange({ ...block, assetIds: [a ?? '', b ?? ''] });
                  },
                })
              }
            >
              <IconCamera size={12} /> {t.pickBoth}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              disabled={!block.assetIds[0] && !block.assetIds[1]}
              onClick={() => onChange(swapPairPhotos(block))}
            >
              <IconArrowLeftRight size={12} /> {t.swapPair}
            </button>
            {onSplitPair && (
              <button type="button" className="admin-btn admin-btn-xs" onClick={onSplitPair}>
                {t.splitPair}
              </button>
            )}
          </div>
          <InlineMarkdownField
            className="journal-quiet-caption"
            placeholder={t.pairCaptionPlaceholder}
            html={block.caption}
            onChange={(caption) => onChange({ ...block, caption })}
          />
        </div>
      )}

      {block.type === 'photo-grid' && block.assetIds.some(isLegacyAssetRef) && (
        <p className="journal-block-warning">
          {t.legacyRefs(block.assetIds.filter(isLegacyAssetRef))}
        </p>
      )}

      {block.type === 'photo-grid' && (
        <div className="journal-canvas-grid">
          <div className="journal-grid-tiles">
            {block.assetIds.map((assetId, pIdx) => (
              <div key={pIdx} className="journal-grid-tile">
                <div
                  className="journal-grid-tile-pick"
                  onClick={() =>
                    onPickAsset({
                      title: pickerTitles.gridPhoto(pIdx + 1),
                      enableAlbumSelection: true,
                      onSelect: (id) => {
                        const newIds = [...block.assetIds];
                        newIds[pIdx] = id;
                        onChange({ ...block, assetIds: newIds });
                      },
                    })
                  }
                >
                  {assetId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/admin/thumbnail/${assetId}`} alt={t.thumb} />
                  ) : (
                    <span>{t.pickGridSlot(pIdx + 1)}</span>
                  )}
                </div>
                <div className="journal-grid-tile-controls">
                  {pIdx > 0 && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-xs"
                      aria-label={t.movePhotoLeft(pIdx + 1)}
                      onClick={() => onChange(reorderGridPhotos(block, pIdx, pIdx - 1))}
                    >
                      ‹
                    </button>
                  )}
                  {pIdx < block.assetIds.length - 1 && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-xs"
                      aria-label={t.movePhotoRight(pIdx + 1)}
                      onClick={() => onChange(reorderGridPhotos(block, pIdx, pIdx + 1))}
                    >
                      ›
                    </button>
                  )}
                  {block.assetIds.length > 3 && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-xs"
                      aria-label={t.removePhoto(pIdx + 1)}
                      onClick={() =>
                        onChange({
                          ...block,
                          assetIds: block.assetIds.filter((_, i) => i !== pIdx),
                        })
                      }
                    >
                      <IconX size={11} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onChange({
                  ...block,
                  assetIds: [...block.assetIds, ''],
                })
              }
            >
              <IconPlus size={12} /> {t.addPhoto}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onPickAsset({
                  title: pickerTitles.grid,
                  enableAlbumSelection: true,
                  onSelectMany: (ids) =>
                    onChange({ ...block, assetIds: fillAssetSlots(block.assetIds, ids) }),
                })
              }
            >
              <IconCamera size={12} /> {t.pickSeveral}
            </button>
            <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>{t.gridHint}</span>
          </div>
          <InlineMarkdownField
            className="journal-quiet-caption"
            placeholder={t.gridCaptionPlaceholder}
            html={block.caption}
            onChange={(caption) => onChange({ ...block, caption })}
          />
        </div>
      )}

      {block.type === 'facts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {block.items.map((item, fIdx) => (
            <div key={fIdx} className="journal-facts-row">
              <input
                type="text"
                className="admin-input"
                placeholder={t.factLabelPlaceholder}
                value={item.label}
                onChange={(e) =>
                  onChange({
                    ...block,
                    items: block.items.map((it, i) =>
                      i === fIdx ? { ...it, label: e.target.value } : it,
                    ),
                  })
                }
              />
              <InlineMarkdownField
                className="admin-input"
                placeholder={t.factValuePlaceholder}
                html={item.value}
                onChange={(value) =>
                  onChange({
                    ...block,
                    items: block.items.map((it, i) => (i === fIdx ? { ...it, value } : it)),
                  })
                }
              />
              <button
                type="button"
                className="admin-btn admin-btn-xs"
                aria-label={t.removeFact(fIdx + 1)}
                disabled={block.items.length <= 1}
                onClick={() =>
                  onChange({
                    ...block,
                    items: block.items.filter((_, i) => i !== fIdx),
                  })
                }
              >
                <IconX size={11} />
              </button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { label: '', value: '' }],
                })
              }
            >
              <IconPlus size={12} /> {t.addFact}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              disabled={!storyAssetsMeta || storyAssetsMeta.length === 0}
              onClick={() => {
                if (!storyAssetsMeta?.length) return;
                const autoRows = buildAutoFacts(storyAssetsMeta, dict.journal.autoComposeLabels);
                if (autoRows.length === 0) return;
                const existingLabels = new Set(
                  block.items.map((it) => it.label.trim().toLowerCase()),
                );
                const kept = block.items.filter((it) => it.label.trim() || it.value.trim());
                const merged = [
                  ...kept,
                  ...autoRows.filter((row) => !existingLabels.has(row.label.toLowerCase())),
                ];
                onChange({ ...block, items: merged.length > 0 ? merged : autoRows });
              }}
            >
              <IconSparkles size={12} /> {t.fillFactsFromPhotos}
            </button>
          </div>
        </div>
      )}

      {block.type === 'album' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div className="journal-album-row">
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-primary"
              onClick={() => onPickAlbum((albumId) => onChange({ ...block, albumId }))}
            >
              <IconFolder size={12} />{' '}
              {block.albumId
                ? (albumList?.find((a) => a.id === block.albumId)?.albumName ?? t.changeAlbum)
                : t.pickAlbum}
            </button>
            {block.albumId && (
              <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                {albumAssets[block.albumId]
                  ? t.albumPhotoCount(albumAssets[block.albumId].length)
                  : (albumErrors?.[block.albumId] ?? t.albumLoading)}
              </span>
            )}
          </div>
          <div className="journal-album-row">
            <label className="journal-album-field">
              {t.count}
              <input
                type="number"
                min={1}
                className="admin-input"
                placeholder={t.countAll}
                value={block.count ?? ''}
                onChange={(e) =>
                  onChange({
                    ...block,
                    count: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
            </label>
            <label className="journal-album-field">
              {t.skip}
              <input
                type="number"
                min={0}
                className="admin-input"
                placeholder="0"
                value={block.skip ?? ''}
                onChange={(e) =>
                  onChange({
                    ...block,
                    skip: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
            </label>
            <label className="journal-album-field">
              {t.layout}
              <select
                className="admin-input"
                value={block.layout}
                onChange={(e) =>
                  onChange({
                    ...block,
                    layout: e.target.value as 'grid' | 'pairs' | 'wide' | 'smart',
                  })
                }
              >
                <option value="grid">{t.albumLayoutGrid}</option>
                <option value="pairs">{t.albumLayoutPairs}</option>
                <option value="wide">{t.albumLayoutWide}</option>
                <option value="smart">{t.albumLayoutSmart}</option>
              </select>
            </label>
          </div>
          <InlineMarkdownField
            className="journal-quiet-caption"
            placeholder={t.albumCaptionPlaceholder}
            html={block.caption}
            onChange={(caption) => onChange({ ...block, caption: caption || undefined })}
          />
          <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>{t.albumHint}</span>
        </div>
      )}

      {block.type === 'map' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {mapEnabled === false && <p className="journal-block-warning">{t.mapOff}</p>}
          {mapEnabled !== false && (
            <div className="journal-editor-map-wrap">
              <LeafletMap
                className="journal-editor-map"
                embedded
                fitMaxZoom={13}
                tileConfig={mapTiles}
                line={block.line}
                markers={resolveClientMapPins(
                  block.items,
                  entryPhotoIds ?? collectAssetIds([]),
                  assetMeta ?? {},
                ).map((pin, i) => ({
                  lat: pin.lat,
                  lng: pin.lng,
                  html: `<div class="map-marker">${i + 1}</div>`,
                  ...(pin.label
                    ? {
                        label: pin.label,
                        popupHtml: `<div class="map-popup"><div class="map-popup__body"><h3 class="map-popup__city">${escapeHtml(pin.label)}</h3></div></div>`,
                      }
                    : {}),
                }))}
                onMapClick={(lat, lng) =>
                  onChange({
                    ...block,
                    items: [...block.items, { kind: 'point', lat, lng }],
                  })
                }
              />
              <span className="journal-editor-map-hint">{t.mapClickHint}</span>
            </div>
          )}

          <InlineMarkdownField
            className="journal-quiet-caption"
            placeholder={t.mapCaptionPlaceholder}
            html={block.caption}
            onChange={(caption) => onChange({ ...block, caption })}
          />

          {block.items.map((item, mIdx) => {
            const setItem = (next: MapItem) =>
              onChange({
                ...block,
                items: block.items.map((it, i) => (i === mIdx ? next : it)),
              });
            const move = (dir: -1 | 1) => {
              const items = [...block.items];
              const target = mIdx + dir;
              if (target < 0 || target >= items.length) return;
              [items[mIdx], items[target]] = [items[target], items[mIdx]];
              onChange({ ...block, items });
            };
            return (
              <div key={mIdx} className="journal-map-row">
                <span className="journal-map-index">{mIdx + 1}</span>
                {item.kind === 'point' && (
                  <>
                    <input
                      type="text"
                      className="admin-input"
                      placeholder={t.pointLabelPlaceholder}
                      value={item.label ?? ''}
                      onChange={(e) => setItem({ ...item, label: e.target.value || undefined })}
                    />
                    <input
                      type="number"
                      step="any"
                      className="admin-input journal-map-coord"
                      placeholder={t.lat}
                      aria-label={t.latitude}
                      value={Number.isFinite(item.lat) ? item.lat : ''}
                      onChange={(e) => setItem({ ...item, lat: parseFloat(e.target.value) })}
                    />
                    <input
                      type="number"
                      step="any"
                      className="admin-input journal-map-coord"
                      placeholder={t.lng}
                      aria-label={t.longitude}
                      value={Number.isFinite(item.lng) ? item.lng : ''}
                      onChange={(e) => setItem({ ...item, lng: parseFloat(e.target.value) })}
                    />
                  </>
                )}
                {item.kind === 'photo' && (
                  <div
                    className="journal-map-photo"
                    onClick={() =>
                      onPickAsset({
                        title: pickerTitles.mapPhoto,
                        enableAlbumSelection: true,
                        onSelect: (id) => setItem({ kind: 'photo', assetId: id }),
                      })
                    }
                  >
                    {item.assetId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/admin/thumbnail/${item.assetId}`} alt={t.thumb} />
                    ) : (
                      <span>{t.pickPhotoTile}</span>
                    )}
                  </div>
                )}
                {item.kind === 'all-photos' && (
                  <span className="journal-map-all">{t.allPhotosItem}</span>
                )}
                <div className="essay-block-actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn-xs"
                    disabled={mIdx === 0}
                    aria-label={t.movePinUp}
                    onClick={() => move(-1)}
                  >
                    <IconChevronUp size={12} />
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-xs"
                    disabled={mIdx === block.items.length - 1}
                    aria-label={t.movePinDown}
                    onClick={() => move(1)}
                  >
                    <IconChevronDown size={12} />
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-xs admin-btn-danger"
                    aria-label={t.removePin}
                    onClick={() =>
                      onChange({
                        ...block,
                        items: block.items.filter((_, i) => i !== mIdx),
                      })
                    }
                  >
                    <IconX size={11} />
                  </button>
                </div>
              </div>
            );
          })}

          {block.items.some((it) => it.kind === 'point' && !isValidCoordinate(it.lat, it.lng)) && (
            <p className="journal-block-warning">{t.invalidCoordinates}</p>
          )}

          <div
            style={{
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { kind: 'point', lat: Number.NaN, lng: Number.NaN }],
                })
              }
            >
              <IconPlus size={12} /> {t.addPoint}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              onClick={() =>
                onPickAsset({
                  title: pickerTitles.mapPhoto,
                  enableAlbumSelection: true,
                  onSelect: (id) =>
                    onChange({
                      ...block,
                      items: [...block.items, { kind: 'photo', assetId: id }],
                    }),
                })
              }
            >
              <IconCamera size={12} /> {t.addPhotoPin}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-xs"
              disabled={block.items.some((it) => it.kind === 'all-photos')}
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { kind: 'all-photos' }],
                })
              }
            >
              <IconMap size={12} /> {t.addAllPhotos}
            </button>
            <label className="journal-map-line-toggle">
              <input
                type="checkbox"
                checked={block.line}
                onChange={(e) => onChange({ ...block, line: e.target.checked })}
              />
              {t.connectLine}
            </label>
          </div>

          <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>{t.mapHint}</span>
        </div>
      )}
    </div>
  );
}
