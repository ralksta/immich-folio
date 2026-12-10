'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ParsedJournal } from '@/lib/journal';
import { collectAssetIds } from '@/lib/journal';
import { expandAlbumBlocks, type AlbumAssetRef } from '@/lib/journalAlbum';
import { resolveClientMapPins, type AdminAssetMeta } from '@/lib/journalAutoCompose';
import { EssayView } from '@/app/[...path]/EssayView';
import type { PhotoItem } from '@/app/[...path]/PhotoGrid';
import { IconEye } from '../Icons';
import { useAdminDictionary } from '../AdminI18n';
import type { MapTilesConfig } from '@/lib/mapTiles';

interface JournalPreviewProps {
  parsed: ParsedJournal;
  /** Assets of the albums referenced by album blocks, as loaded so far. */
  albumAssets: Record<string, AlbumAssetRef[]>;
  /** Cached Immich metadata (aspect ratios and privacy-quantised map coordinates). */
  assetMeta?: Record<string, AdminAssetMeta>;
  mapTiles?: MapTilesConfig;
}

/**
 * The editor's live preview: the entry rendered through the public
 * `EssayView`, with a desktop/mobile frame (#555). Album blocks are expanded
 * the way the page expands them, photo proportions come from `assetMeta` or
 * thumbnail probing, and map pins resolve live from quantised `assetMeta`.
 */
export function JournalPreview({ parsed, albumAssets, assetMeta, mapTiles }: JournalPreviewProps) {
  const t = useAdminDictionary().journal.preview;
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  /** Fallback ratios measured from thumbnails for assets not yet in `assetMeta`. */
  const [probedRatios, setProbedRatios] = useState<Record<string, number>>({});

  const expandedBlocks = useMemo(
    () => expandAlbumBlocks(parsed.blocks, (id) => albumAssets[id]).blocks,
    [parsed.blocks, albumAssets],
  );
  const previewIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...(parsed.frontmatter.coverAssetId ? [parsed.frontmatter.coverAssetId] : []),
          ...collectAssetIds(expandedBlocks),
        ]),
      ),
    [expandedBlocks, parsed.frontmatter.coverAssetId],
  );

  const previewBlocks = useMemo(() => {
    const entryPhotoIds = collectAssetIds(expandedBlocks);
    return expandedBlocks.map((block) =>
      block.type === 'map'
        ? {
            ...block,
            pins: resolveClientMapPins(block.items, entryPhotoIds, assetMeta ?? {}),
          }
        : block,
    );
  }, [expandedBlocks, assetMeta]);

  const measuredRef = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    for (const id of previewIds) {
      if (!id || assetMeta?.[id]?.aspectRatio || measuredRef.current.has(id)) continue;
      measuredRef.current.add(id);

      const probe = new window.Image();
      probe.onload = () => {
        if (cancelled || !probe.naturalHeight) return;
        setProbedRatios((prev) => ({
          ...prev,
          [id]: probe.naturalWidth / probe.naturalHeight,
        }));
      };
      probe.onerror = () => {
        measuredRef.current.delete(id);
      };
      probe.src = `/api/admin/thumbnail/${id}`;
    }
    return () => {
      cancelled = true;
    };
  }, [previewIds, assetMeta]);

  // Mock PhotoItems for preview
  const previewAssets: PhotoItem[] = previewIds.map((id) => ({
    id,
    type: 'image',
    thumbUrl: `/api/admin/thumbnail/${id}`,
    previewUrl: `/api/admin/thumbnail/${id}`,
    exifUrl: `/api/exif/${id}`,
    aspectRatio: assetMeta?.[id]?.aspectRatio ?? probedRatios[id] ?? 1.5,
  }));

  return (
    <div className="journal-editor-pane-right">
      <div className="journal-preview-bar">
        <span className="journal-preview-bar-label">
          <IconEye size={13} /> {t.label}
        </span>
        {/* Same control and same fix as the editor's mode toggle. */}
        <div
          className="segmented-control segmented-control--sm"
          role="group"
          aria-label={t.widthLabel}
        >
          <button
            type="button"
            className={`segment-btn ${viewport === 'desktop' ? 'active' : ''}`}
            aria-pressed={viewport === 'desktop'}
            onClick={() => setViewport('desktop')}
          >
            {t.desktop}
          </button>
          <button
            type="button"
            className={`segment-btn ${viewport === 'mobile' ? 'active' : ''}`}
            aria-pressed={viewport === 'mobile'}
            onClick={() => setViewport('mobile')}
          >
            {t.mobile}
          </button>
        </div>
      </div>

      <div className={`journal-preview-frame ${viewport}`}>
        <EssayView
          essay={{ ...parsed, blocks: previewBlocks }}
          assets={previewAssets}
          title={parsed.frontmatter.title}
          subtitle={parsed.frontmatter.subtitle}
          mapTiles={mapTiles}
        />
      </div>
    </div>
  );
}
