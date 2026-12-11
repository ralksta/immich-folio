import type { AlbumSortMode } from '@/lib/albumSort';

export interface AlbumEntry {
  id: string;
  title?: string;
  description?: string;
  password?: string;
  heroImage?: string;
  sort?: AlbumSortMode;
  /** Pinned asset UUIDs for `sort: manual`; everything else follows automatically. */
  assetOrder?: string[];
  /** EXPERIMENTAL: per-album grid override (layout only in the UI for now) */
  grid?: { columns?: number; gap?: number; aspectRatio?: string; layout?: string };
  /** EXPERIMENTAL: focal point for the cover crop, e.g. "50% 25%" or "top" */
  coverPosition?: string;
  /**
   * Map precision for this album: `exact`, `city`, `country` or `hidden` (#469).
   *
   * Carried verbatim rather than narrowed. The builder has no UI for it yet, so
   * its only job is to hand back exactly what it was given — including a value
   * this version does not recognise, which deriveGallery() is the right place
   * to reject.
   */
  location?: string;
  /** Whether visitors may download the originals from this album (#475). */
  download?: boolean;
  /**
   * Lightbox zoom for this album: true/false override the page and the site,
   * undefined inherits (#467).
   */
  zoom?: boolean;
  /**
   * Unlisted standalone album: reachable at its own URL, absent from nav,
   * sitemap and map. Only standalone entries show the control; the value is
   * carried through on other entries so a save cannot drop it.
   */
  hidden?: boolean;
  /**
   * Custom URL slug for a standalone album. Empty means "derive it from the
   * title"; only the standalone album drawer exposes it.
   */
  slug?: string;
}

export interface Section {
  title: string;
  description?: string;
  albums: AlbumEntry[];
}

export interface Subpage {
  name: string;
  title?: string;
  subtitle?: string;
  password?: string;
  enabled?: boolean;
  /**
   * Client proofing on this page, overriding the site-wide setting in either
   * direction. No control in the builder yet; carried so a save keeps it.
   */
  proofing?: boolean;
  /**
   * Lightbox zoom for the albums on this page, over the site setting in either
   * direction; undefined inherits (#467).
   */
  zoom?: boolean;
  /** EXPERIMENTAL: reachable by direct link, but not shown in navigation */
  hidden?: boolean;
  essayText?: string;
  essayFile?: string;
  sections?: Section[];
  albums: AlbumEntry[];
  /** Photo grid for the albums on this page (and the page layout style). */
  grid?: { columns?: number; gap?: number; aspectRatio?: string; layout?: string };
  /** The album-cover tiles on this page only (#523). */
  coverGrid?: { columns?: number; gap?: number; aspectRatio?: string; layout?: string };
  /** Per-subpage 3D album cover style override. */
  coverStyle?: string;
  /** Map precision for every album here that does not set its own (#469). */
  location?: string;
}

/**
 * The cover grid a subpage renders with when its gallery.yaml predates #523.
 *
 * Back then one `grid` key sized both the covers and the photos, so the values
 * a user typed into "Album Cover Grid" live there. Seeding the new field from
 * them means the drawer shows what the page actually renders, and the first
 * save writes the split out explicitly. Only the two keys the cover grid reads
 * are carried over — `layout` and `aspectRatio` never reached the covers.
 */
export function seedCoverGrid(grid: Subpage['grid']): Subpage['coverGrid'] {
  if (!grid) return undefined;
  return normalizeSubpageGrid({ columns: grid.columns, gap: grid.gap });
}

/**
 * Drops keys the editor cleared so an emptied field never persists as `null`
 * in gallery.yaml, and returns undefined once nothing is left — `handleSave`
 * only writes `grid` when it is truthy.
 */
export function normalizeSubpageGrid(grid: Subpage['grid']): Subpage['grid'] {
  if (!grid) return undefined;
  const next = { ...grid };
  for (const key of Object.keys(next) as Array<keyof typeof next>) {
    const value = next[key];
    if (value === undefined || value === '') delete next[key];
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export interface ActiveEditAlbumAddress {
  type: 'standalone' | 'subpage' | 'section';
  subpageIndex?: number;
  sectionIndex?: number;
  albumIndex: number;
}

export interface ImmichAlbumInfo {
  id: string;
  albumName: string;
  description: string;
  thumbnailAssetId: string | null;
  assetCount: number;
  isConfigured: boolean;
}

/** Where the album picker inserts the album it returns. */
export interface PickerTarget {
  type: 'standalone' | 'subpage' | 'section';
  subpageIndex?: number;
  sectionIndex?: number;
}

export interface HeroPickerTarget {
  albumId?: string;
  /** Single pick; the picker closes after it. */
  onSelect?: (assetId: string) => void;
  /** Multi-select: several picks confirmed at once (#602). */
  onSelectMany?: (assetIds: string[]) => void;
  currentAssetIds?: string[];
  title?: string;
}

export interface OrderEditorTarget {
  albumId: string;
  albumName: string;
  assetOrder: string[];
  onSave: (assetOrder: string[]) => void;
}
