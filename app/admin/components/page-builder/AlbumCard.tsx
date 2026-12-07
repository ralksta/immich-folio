'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DEFAULT_ALBUM_SORT } from '@/lib/albumSort';
import {
  IconCamera,
  IconEyeOff,
  IconGripVertical,
  IconImage,
  IconLock,
  IconPencil,
  IconQrCode,
  IconTrash,
} from '../Icons';
import { useAdminDictionary } from '../AdminI18n';
import type { AlbumEntry } from './types';

export function SortableAlbumCard({
  album,
  index,
  name,
  count,
  thumbnailId,
  onRemove,
  onEdit,
  onShare,
  highlighted,
}: {
  album: AlbumEntry;
  index: number;
  name: string;
  count: number;
  thumbnailId: string | null;
  onRemove: () => void;
  onEdit: () => void;
  onShare?: () => void;
  highlighted?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `album-${album.id}-${index}`,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <AlbumCard
        album={album}
        name={name}
        count={count}
        thumbnailId={thumbnailId}
        onRemove={onRemove}
        onEdit={onEdit}
        onShare={onShare}
        dragListeners={{ ...attributes, ...listeners }}
        highlighted={highlighted}
      />
    </div>
  );
}

interface AlbumCardProps {
  album: AlbumEntry;
  name: string;
  count: number;
  thumbnailId: string | null;
  onRemove: () => void;
  onEdit: () => void;
  onShare?: () => void;
  dragListeners?: Record<string, unknown>;
  /** Marked briefly when a diagnostics link pointed at this album. */
  highlighted?: boolean;
}

export default function AlbumCard({
  album,
  name,
  count,
  thumbnailId,
  onRemove,
  onEdit,
  onShare,
  dragListeners,
  highlighted,
}: AlbumCardProps) {
  const dict = useAdminDictionary();
  const t = dict.pages.albumCard;
  const heroThumb = album.heroImage || thumbnailId;
  const hasPassword = !!album.password;
  const hasTitleOverride = !!album.title;

  return (
    <div
      className={`album-tile ${hasPassword ? 'has-password' : ''} ${highlighted ? 'album-tile--linked' : ''}`}
      data-album-id={album.id}
    >
      <div className="album-tile-cover">
        {dragListeners && (
          <div
            className="album-tile-drag"
            {...dragListeners}
            aria-label={t.reorder(name)}
            title={t.dragToReorder}
          >
            <IconGripVertical size={18} className="svg-icon svg-drag" />
          </div>
        )}
        {heroThumb ? (
          <img src={`/api/admin/thumbnail/${heroThumb}`} alt="" loading="lazy" />
        ) : (
          <div className="album-tile-placeholder">
            <IconCamera />
          </div>
        )}
        <div className="album-tile-overlay">
          {onShare && (
            <button
              className="album-tile-btn"
              onClick={onShare}
              title={dict.pages.shareDialog.shareButton}
              aria-label={dict.pages.shareDialog.shareButton}
            >
              <IconQrCode size={14} />
            </button>
          )}
          <button className="album-tile-btn" onClick={onEdit} title={t.editDetails}>
            <IconPencil size={14} />
          </button>
          <button
            className="album-tile-btn album-tile-btn-danger"
            onClick={onRemove}
            title={t.removeAlbum}
          >
            <IconTrash size={14} />
          </button>
        </div>
      </div>
      <div className="album-tile-info">
        <div className="album-tile-title-row">
          <span
            className={`album-tile-name ${hasTitleOverride ? 'custom-title' : ''}`}
            title={album.title || name}
          >
            {album.title || name}
          </span>
          <div className="album-tile-badges">
            {album.hidden && (
              <span className="badge badge-unlisted" title={t.unlisted}>
                <IconEyeOff size={12} />
              </span>
            )}
            {hasPassword && (
              <span className="badge badge-password" title={t.passwordProtected}>
                <IconLock size={12} />
              </span>
            )}
            {album.heroImage && (
              <span className="badge badge-hero" title={t.customHero}>
                <IconImage size={12} />
              </span>
            )}
            {album.sort && album.sort !== DEFAULT_ALBUM_SORT && (
              <span className="badge badge-sort" title={t.photoOrder(dict.pages.sort[album.sort])}>
                {album.sort === 'manual' ? (
                  <IconGripVertical size={18} className="svg-icon svg-drag" />
                ) : (
                  album.sort
                )}
              </span>
            )}
          </div>
        </div>
        <span className="album-tile-count">{t.photos(count)}</span>
      </div>
    </div>
  );
}
