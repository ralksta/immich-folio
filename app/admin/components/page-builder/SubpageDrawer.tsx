'use client';

import {
  DndContext,
  closestCenter,
  type DragEndEvent,
  type SensorDescriptor,
  type SensorOptions,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { EssayBlockEditor } from '../EssayBlockEditor';
import GridOverrideFields from '../fields/GridOverrideFields';
import {
  IconBan,
  IconBook,
  IconEyeOff,
  IconGlobe,
  IconPencil,
  IconQrCode,
  IconSearch,
  IconTrash,
  IconX,
} from '../Icons';
import { SortableAlbumCard } from './AlbumCard';
import SubpagePreview from './SubpagePreview';
import PasswordField from '../fields/PasswordField';
import ZoomOverrideField from '../fields/ZoomOverrideField';
import {
  normalizeSubpageGrid,
  type ActiveEditAlbumAddress,
  type AlbumEntry,
  type HeroPickerTarget,
  type ImmichAlbumInfo,
  type PickerTarget,
  type Section,
  type Subpage,
} from './types';
import {
  COVER_GRID_COLUMNS_MAX,
  COVER_GRID_COLUMNS_MIN,
  COVER_GRID_GAP_MAX,
  PHOTO_GRID_COLUMNS_MAX,
  PHOTO_GRID_COLUMNS_MIN,
  PHOTO_GRID_GAP_MAX,
  slugify,
} from '@/lib/config/schema';
import { VALID_ALBUM_CARD_STYLES } from '@/lib/config/theme';
import { useAdminDictionary } from '../AdminI18n';
import { PAGE_LAYOUTS } from '@/lib/admin/layouts';

interface SubpageDrawerProps {
  sp: Subpage;
  spIndex: number;
  /** 1-based position among the enabled subpages; undefined while disabled. */
  kickerIndex?: number;
  immichAlbums: ImmichAlbumInfo[];
  sensors: SensorDescriptor<SensorOptions>[];
  drawerMode: 'edit' | 'preview';
  onDrawerModeChange: (mode: 'edit' | 'preview') => void;
  onClose: () => void;
  updateSubpage: (index: number, updates: Partial<Subpage>) => void;
  removeSubpage: (index: number) => void;
  addSection: (subpageIndex: number) => void;
  removeSection: (subpageIndex: number, sectionIndex: number) => void;
  updateSection: (subpageIndex: number, sectionIndex: number, updates: Partial<Section>) => void;
  removeSubpageAlbum: (subpageIndex: number, albumIndex: number) => void;
  removeSectionAlbum: (subpageIndex: number, sectionIndex: number, albumIndex: number) => void;
  onAlbumDragEnd: (event: DragEndEvent) => void;
  onSectionAlbumDragEnd: (sectionIndex: number, event: DragEndEvent) => void;
  onPickAlbum: (target: PickerTarget | null) => void;
  onEditAlbum: (address: ActiveEditAlbumAddress | null) => void;
  onShareAlbum?: (album: AlbumEntry, name: string) => void;
  onShareSubpage?: () => void;
  onPickHero: (target: HeroPickerTarget | null) => void;
  getAlbumName: (id: string) => string;
  getAlbumCount: (id: string) => number;
  getAlbumThumbnailId: (id: string) => string | null;
  /** Album to mark, when the sheet was opened from a diagnostics link. */
  highlightedAlbumId?: string | null;
  /**
   * Rendered as the page builder's right-hand panel (UX stage 4) instead of
   * a slide-over: no backdrop, no close or Done, the structure list beside
   * it is how you move on.
   */
  inline?: boolean;
}

/**
 * The subpage sheet: metadata, layout, and the albums on one page.
 *
 * The gallery state stays in PageBuilder — this drawer renders the subpage it
 * is handed and reports every edit back through the callbacks above, so it
 * changes nothing on its own.
 */
export default function SubpageDrawer({
  sp,
  spIndex,
  kickerIndex,
  immichAlbums,
  sensors,
  drawerMode,
  onDrawerModeChange,
  onClose,
  updateSubpage,
  removeSubpage,
  addSection,
  removeSection,
  updateSection,
  removeSubpageAlbum,
  removeSectionAlbum,
  onAlbumDragEnd,
  onSectionAlbumDragEnd,
  onPickAlbum,
  onEditAlbum,
  onShareAlbum,
  onShareSubpage,
  onPickHero,
  getAlbumName,
  getAlbumCount,
  getAlbumThumbnailId,
  highlightedAlbumId,
  inline = false,
}: SubpageDrawerProps) {
  const dict = useAdminDictionary();
  const t = dict.pages.subpageDrawer;
  const cardStyleLabels = dict.settings.theme.albumCardStyles;
  const sheet = (
    <div
      className={`subpage-drawer-container${inline ? ' subpage-drawer-container--inline' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="subpage-drawer-header">
        <div className="subpage-drawer-title-group">
          <span className="subpage-drawer-breadcrumb">{t.breadcrumb}</span>
          <h3 className="subpage-drawer-title">{sp.title || sp.name || t.untitled}</h3>
        </div>
        <div className="subpage-drawer-header-actions">
          <div className="segmented-control segmented-control--sm" role="group" aria-label={t.view}>
            <button
              type="button"
              className={`segment-btn ${drawerMode === 'edit' ? 'active' : ''}`}
              aria-pressed={drawerMode === 'edit'}
              onClick={() => onDrawerModeChange('edit')}
            >
              <IconPencil size={14} /> {dict.common.edit}
            </button>
            <button
              type="button"
              className={`segment-btn ${drawerMode === 'preview' ? 'active' : ''}`}
              aria-pressed={drawerMode === 'preview'}
              onClick={() => onDrawerModeChange('preview')}
            >
              <IconSearch size={14} /> {t.livePreview}
            </button>
          </div>

          <a
            href={`/${slugify(sp.name)}?fresh=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-btn admin-btn-xs admin-btn-ghost"
            title={t.openLive}
          >
            /{slugify(sp.name)} ↗
          </a>
          {onShareSubpage && (
            <button
              type="button"
              className="admin-btn admin-btn-xs admin-btn-secondary"
              onClick={onShareSubpage}
              title={dict.pages.shareDialog.shareButton}
            >
              <IconQrCode size={13} /> {dict.pages.shareDialog.shareButton}
            </button>
          )}
          {!inline && (
            <button className="admin-btn-icon" onClick={() => onClose()} title={t.close}>
              <IconX size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="subpage-drawer-body">
        {drawerMode === 'preview' ? (
          <SubpagePreview sp={sp} immichAlbums={immichAlbums} index={kickerIndex} />
        ) : (
          <div className="admin-sheet-columns admin-sheet-columns--settings-aside">
            <div className="admin-sheet-col">
              <div className="subpage-drawer-section">
                <div className="admin-field">
                  <label htmlFor="subpage-name">{t.pageName}</label>
                  <div className="input-slug-wrapper">
                    <input
                      id="subpage-name"
                      className="subpage-name-input"
                      value={sp.name}
                      onChange={(e) => updateSubpage(spIndex, { name: e.target.value })}
                      placeholder={t.pageNamePlaceholder}
                    />
                    <span className="input-slug-preview">/{slugify(sp.name)}</span>
                  </div>
                </div>
              </div>

              {/* Subpage metadata */}
              <div className="subpage-drawer-section">
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="subpage-display-title">{t.displayTitle}</label>
                    <input
                      id="subpage-display-title"
                      value={sp.title || ''}
                      onChange={(e) =>
                        updateSubpage(spIndex, { title: e.target.value || undefined })
                      }
                      // Short enough for the half-width column at any size; the
                      // old "Display title (defaults to name)" was cut off (A-18).
                      placeholder={t.displayTitlePlaceholder}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="subpage-subtitle">{t.subtitle}</label>
                    <input
                      id="subpage-subtitle"
                      value={sp.subtitle || ''}
                      onChange={(e) =>
                        updateSubpage(spIndex, {
                          subtitle: e.target.value || undefined,
                        })
                      }
                      placeholder={t.subtitlePlaceholder}
                    />
                  </div>
                </div>
                <div className="admin-field" style={{ marginTop: '1rem' }}>
                  <span className="admin-field-label">{t.visibility}</span>
                  {/*
                            One field, three states — enabled/hidden are two YAML flags,
                            but for the owner it is a single question: how visible is
                            this page? Splitting it across two toggles produced
                            contradictory copy ("Disabled (Hidden)" vs "Unlisted").
                          */}
                  {(
                    [
                      {
                        key: 'published',
                        active: sp.enabled !== false && sp.hidden !== true,
                        icon: <IconGlobe size={15} />,
                        iconColor: '#4ade80',
                        title: t.visibilityOptions.published.title,
                        desc: t.visibilityOptions.published.desc,
                        patch: { enabled: true, hidden: false },
                      },
                      {
                        key: 'unlisted',
                        active: sp.enabled !== false && sp.hidden === true,
                        icon: <IconEyeOff size={15} />,
                        iconColor: '#fbbf24',
                        title: t.visibilityOptions.unlisted.title,
                        desc: t.visibilityOptions.unlisted.desc,
                        patch: { enabled: true, hidden: true },
                      },
                      {
                        key: 'disabled',
                        active: sp.enabled === false,
                        icon: <IconBan size={15} />,
                        iconColor: '#f87171',
                        title: t.visibilityOptions.disabled.title,
                        desc: t.visibilityOptions.disabled.desc,
                        patch: { enabled: false, hidden: false },
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`admin-toggle-card ${opt.active ? 'active' : ''}`}
                      onClick={() => updateSubpage(spIndex, opt.patch)}
                      aria-pressed={opt.active}
                      style={{
                        padding: '10px 14px',
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        marginBottom: '6px',
                      }}
                    >
                      <div className="toggle-card-info" style={{ textAlign: 'left' }}>
                        <span
                          className="toggle-card-title"
                          style={{
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <span
                            style={{ color: opt.iconColor, display: 'inline-flex' }}
                            aria-hidden="true"
                          >
                            {opt.icon}
                          </span>
                          {opt.title}
                        </span>
                        <span
                          className="toggle-card-desc"
                          style={{
                            fontSize: '0.8rem',
                            display: 'block',
                            opacity: 0.75,
                          }}
                        >
                          {opt.desc}
                        </span>
                      </div>
                      <div className={`switch-toggle ${opt.active ? 'on' : ''}`}>
                        <span className="switch-slider" />
                      </div>
                    </button>
                  ))}

                  {/* Password lives in the same group: it is the access half
                              of "who gets to see this page". Applies to Published and
                              Unlisted; a Disabled page 404s before the gate. */}
                  <div style={{ marginTop: '6px' }}>
                    <PasswordField
                      value={sp.password}
                      onChange={(password) => updateSubpage(spIndex, { password })}
                      placeholder={t.passwordPlaceholder}
                      label={t.pagePassword}
                      disabled={sp.enabled === false}
                    />
                  </div>
                </div>
                <div className="admin-field" style={{ marginTop: '1rem' }}>
                  <label htmlFor="subpage-page-layout-style">{t.layoutStyle}</label>
                  <select
                    id="subpage-page-layout-style"
                    aria-label={t.layoutStyleAria}
                    value={sp.grid?.layout || 'masonry'}
                    onChange={(e) => {
                      const newLayout = e.target.value;
                      updateSubpage(spIndex, {
                        grid: { ...(sp.grid || {}), layout: newLayout },
                      });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '6px',
                      width: '100%',
                      fontSize: '0.9rem',
                    }}
                  >
                    {/*
                              Plain text, no emoji: an <option> cannot contain markup, so the
                              SVG icon set is not available here — and a decorative emoji is
                              not a substitute for it.
                            */}
                    {PAGE_LAYOUTS.map((id) => (
                      <option key={id} value={id}>
                        {dict.common.layouts[id].label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Zoom belongs to the album viewer; a photo essay has none. */}
                {sp.grid?.layout !== 'essay' && sp.essayText == null && !sp.essayFile && (
                  <div style={{ marginTop: '1rem' }}>
                    <ZoomOverrideField
                      id="subpage-zoom"
                      value={sp.zoom}
                      onChange={(zoom) => updateSubpage(spIndex, { zoom })}
                      inheritLabel={t.zoomInherit}
                      hint={t.zoomHint}
                    />
                  </div>
                )}

                {/* Album cover grid — hidden in essay mode, which
                                  renders a story instead of a cover grid. The
                                  album count is deliberately not checked: it
                                  changes in this very drawer, and a field that
                                  vanishes while you edit is worse than one that
                                  has no effect yet. */}
                {sp.grid?.layout !== 'essay' && sp.essayText == null && (
                  <>
                    <div className="admin-field" style={{ marginTop: '1rem' }}>
                      <label htmlFor="subpage-cover-style">{t.coverStyle}</label>
                      <select
                        id="subpage-cover-style"
                        value={sp.coverStyle ?? ''}
                        onChange={(e) =>
                          updateSubpage(spIndex, {
                            coverStyle: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">{t.coverStyleInherit}</option>
                        {VALID_ALBUM_CARD_STYLES.map((style) => (
                          <option key={style} value={style}>
                            {cardStyleLabels[style].label}
                          </option>
                        ))}
                      </select>
                      <p className="admin-field-hint">{t.coverStyleHint}</p>
                    </div>

                    <GridOverrideFields
                      label={t.coverGrid}
                      hint={t.coverGridHint}
                      columnsMin={COVER_GRID_COLUMNS_MIN}
                      columnsMax={COVER_GRID_COLUMNS_MAX}
                      gapMax={COVER_GRID_GAP_MAX}
                      value={sp.coverGrid}
                      onChange={(next) =>
                        updateSubpage(spIndex, {
                          coverGrid: normalizeSubpageGrid(next),
                        })
                      }
                    />
                  </>
                )}

                {/* Photo grid — the albums opened from this page.
                                  Separate from the cover grid above: one field
                                  used to drive both, so a cover gap retuned
                                  every photo grid on the page (#523). */}
                {sp.essayText == null && (
                  <GridOverrideFields
                    label={t.photoGrid}
                    hint={t.photoGridHint}
                    columnsMin={PHOTO_GRID_COLUMNS_MIN}
                    columnsMax={PHOTO_GRID_COLUMNS_MAX}
                    gapMax={PHOTO_GRID_GAP_MAX}
                    value={sp.grid}
                    onChange={(next) =>
                      updateSubpage(spIndex, { grid: normalizeSubpageGrid(next) })
                    }
                  />
                )}
              </div>

              {/* Visual Photo Essay Builder (if layout === 'essay') */}
              {(sp.grid?.layout === 'essay' || sp.essayText != null) && (
                <div className="subpage-drawer-section">
                  <div className="drawer-section-heading">
                    <h4>
                      <IconBook size={16} /> {t.essayHeading}
                    </h4>
                    <p>{t.essayIntro}</p>
                  </div>

                  <EssayBlockEditor
                    markdown={sp.essayText || ''}
                    onChange={(newMarkdown) => updateSubpage(spIndex, { essayText: newMarkdown })}
                    onSelectPhoto={(callback) => {
                      onPickHero({
                        albumId: undefined,
                        title: t.essayPickerTitle,
                        onSelect: (assetId) => {
                          callback(assetId);
                          onPickHero(null);
                        },
                      });
                    }}
                  />
                </div>
              )}
            </div>

            <div className="admin-sheet-col admin-sheet-col--divided">
              {/* Albums (when no sections exist, or when legacy loose albums are still present) */}
              {(!sp.sections || sp.sections.length === 0 || sp.albums.length > 0) && (
                <div className="subpage-albums">
                  <div className="subpage-albums-header">
                    <span>{t.albums}</span>
                    {(!sp.sections || sp.sections.length === 0) && (
                      <button
                        className="admin-btn admin-btn-xs admin-btn-primary"
                        onClick={() => onPickAlbum({ type: 'subpage', subpageIndex: spIndex })}
                      >
                        {t.addAlbum}
                      </button>
                    )}
                  </div>
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={onAlbumDragEnd}
                  >
                    <SortableContext
                      items={sp.albums.map((a, i) => `album-${a.id}-${i}`)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="album-list">
                        {sp.albums.length === 0 && <p className="empty-hint">{t.noAlbums}</p>}
                        {sp.albums.map((album, aIndex) => (
                          <SortableAlbumCard
                            key={`${album.id}-${aIndex}`}
                            album={album}
                            index={aIndex}
                            name={getAlbumName(album.id)}
                            count={getAlbumCount(album.id)}
                            thumbnailId={getAlbumThumbnailId(album.id)}
                            highlighted={album.id === highlightedAlbumId}
                            onRemove={() => removeSubpageAlbum(spIndex, aIndex)}
                            onShare={
                              onShareAlbum
                                ? () => onShareAlbum(album, getAlbumName(album.id))
                                : undefined
                            }
                            onEdit={() =>
                              onEditAlbum({
                                type: 'subpage',
                                subpageIndex: spIndex,
                                albumIndex: aIndex,
                              })
                            }
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                </div>
              )}

              {/* Sections */}
              {sp.sections && sp.sections.length > 0 && (
                <div className="subpage-sections">
                  {sp.sections.map((sec, secIndex) => (
                    <div key={secIndex} className="section-card">
                      <div className="section-header">
                        <input
                          className="section-title-input"
                          value={sec.title}
                          onChange={(e) =>
                            updateSection(spIndex, secIndex, {
                              title: e.target.value,
                            })
                          }
                          placeholder={t.sectionTitle}
                          aria-label={t.sectionTitle}
                        />
                        <button
                          className="admin-btn-icon"
                          onClick={() => removeSection(spIndex, secIndex)}
                          title={t.removeSection}
                        >
                          <IconX size={14} />
                        </button>
                      </div>
                      <div className="admin-field">
                        <input
                          value={sec.description || ''}
                          onChange={(e) =>
                            updateSection(spIndex, secIndex, {
                              description: e.target.value || undefined,
                            })
                          }
                          placeholder={t.sectionDescPlaceholder}
                          aria-label={t.sectionDesc}
                          className="section-desc-input"
                        />
                      </div>
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(event) => onSectionAlbumDragEnd(secIndex, event)}
                      >
                        <SortableContext
                          items={sec.albums.map((a, i) => `album-${a.id}-${i}`)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="album-list">
                            {sec.albums.map((album, aIndex) => (
                              <SortableAlbumCard
                                key={`${album.id}-${aIndex}`}
                                album={album}
                                index={aIndex}
                                name={getAlbumName(album.id)}
                                count={getAlbumCount(album.id)}
                                thumbnailId={getAlbumThumbnailId(album.id)}
                                highlighted={album.id === highlightedAlbumId}
                                onRemove={() => removeSectionAlbum(spIndex, secIndex, aIndex)}
                                onShare={
                                  onShareAlbum
                                    ? () => onShareAlbum(album, getAlbumName(album.id))
                                    : undefined
                                }
                                onEdit={() =>
                                  onEditAlbum({
                                    type: 'section',
                                    subpageIndex: spIndex,
                                    sectionIndex: secIndex,
                                    albumIndex: aIndex,
                                  })
                                }
                              />
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                      <button
                        className="admin-btn admin-btn-xs"
                        onClick={() =>
                          onPickAlbum({
                            type: 'section',
                            subpageIndex: spIndex,
                            sectionIndex: secIndex,
                          })
                        }
                      >
                        {t.addAlbum}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="subpage-actions" style={{ marginTop: '1rem' }}>
                <button
                  className="admin-btn admin-btn-xs admin-btn-secondary"
                  onClick={() => addSection(spIndex)}
                >
                  {t.addSection}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="subpage-drawer-footer">
        <button
          className="admin-btn admin-btn-danger admin-btn-sm"
          onClick={() => {
            removeSubpage(spIndex);
            onClose();
          }}
        >
          <IconTrash size={14} /> {t.deleteSubpage}
        </button>
        {!inline && (
          <button className="admin-btn admin-btn-primary admin-btn-sm" onClick={() => onClose()}>
            {t.done}
          </button>
        )}
      </div>
    </div>
  );

  if (inline) return sheet;
  return (
    <div className="subpage-drawer-backdrop" onClick={() => onClose()}>
      {sheet}
    </div>
  );
}
