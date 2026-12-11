export const ALL_LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl'] as const;

export type Lang = (typeof ALL_LANGS)[number];

export interface PersonalPhotoSpec {
  key: string;
  uuid: string;
  slug: string;
  exif: string;
  location: Record<Lang, string>;
  fallbackPath: string;
}

export interface ThemeSwatch {
  id: string;
  name: string;
  accent: string;
  surface: string;
  fonts: string;
  note: Record<Lang, string>;
}

export interface IndexItem {
  num: string;
  title: string;
  sub: string;
  page: string;
}

export interface SpecItem {
  label: string;
  value: string;
  detail?: string;
}

export interface ShowbookCopy {
  editionLabel: string;
  runningBrand: string;
  cover: {
    kicker: string;
    titleLines: [string, string, string, string];
    subtitle: string;
    metaLeft: string;
    metaRight: string;
    exifLabel: string;
  };
  manifesto: {
    kicker: string;
    heading: string;
    paragraphs: [string, string, string];
    indexHeading: string;
    indexItems: IndexItem[];
    plateCaption: string;
  };
  privacy: {
    kicker: string;
    title: string;
    lead: string;
    figureLabel: string;
    figureTag: string;
    pillars: { num: string; title: string; body: string }[];
  };
  interlude: {
    kicker: string;
    titleLines: [string, string];
    sub: string;
  };
  heroes: {
    kicker: string;
    title: string;
    lead: string;
    items: { num: string; name: string; desc: string; file: string }[];
    footnote: string;
  };
  grids: {
    kicker: string;
    title: string;
    lead: string;
    bullets: string[];
    featuredLabel: string;
    featuredTag: string;
    others: { num: string; name: string; desc: string; file: string }[];
  };
  themesOverview: {
    kicker: string;
    title: string;
    lead: string;
    showcaseLabel: string;
    matrixTitle: string;
    coverStylesCard: {
      title: string;
      subtitle: string;
      items: string;
    };
  };
  themesCurated: {
    kicker: string;
    title: string;
    lead: string;
    customHeading: string;
    customSpecs: { key: string; val: string }[];
    plateCaption: string;
    presets: { name: string; meta: string; file: string }[];
  };
  lightbox: {
    kicker: string;
    title: string;
    lead: string;
    figureLabel: string;
    figureTag: string;
    callouts: { num: string; title: string; body: string }[];
  };
  journal: {
    kicker: string;
    title: string;
    lead: string;
    bullets: string[];
    indexCaption: string;
    entryCaption: string;
    blocks: { num: string; title: string; desc: string }[];
  };
  journalStudio: {
    kicker: string;
    title: string;
    lead: string;
    leftCaption: string;
    rightCaption: string;
    workflows: { num: string; title: string; desc: string }[];
  };
  proofing: {
    kicker: string;
    title: string;
    lead: string;
    bullets: string[];
    sampleBadge: string;
    sampleMeta: string;
    workflowLabel: string;
    workflowTag: string;
    highlights: string[];
  };
  admin: {
    kicker: string;
    title: string;
    lead: string;
    builderCaption: string;
    settingsCaption: string;
    capabilities: { num: string; title: string; desc: string }[];
    footerNotes: { num: string; title: string; desc: string }[];
  };
  collectionsMap: {
    kicker: string;
    title: string;
    lead: string;
    collectionCaption: string;
    aboutCaption: string;
    mapCaption: string;
    footerBadges: { label: string; desc: string }[];
  };
  quickstart: {
    kicker: string;
    title: string;
    lead: string;
    composeLabel: string;
    steps: { num: string; title: string; body: string }[];
    specHeading: string;
    specs: SpecItem[];
  };
  colophon: {
    kicker: string;
    statement: string;
    plateLabel: string;
    meta: { label: string; value: string; href?: string }[];
    footerNote: string;
  };
}
