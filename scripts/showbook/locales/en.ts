import type { ShowbookCopy } from '../types.ts';

export const en: ShowbookCopy = {
  editionLabel: 'SHOWBOOK · V0.23.0',
  runningBrand: 'IMMICH FOLIO',
  cover: {
    kicker: 'SELF-HOSTED PHOTOGRAPHY PORTFOLIO',
    titleLines: ['YOUR', 'IMMICH', 'ON THE', 'STAGE.'],
    subtitle:
      'Publish curated Immich albums as a fast, gallery-grade portfolio and journal — while your Immich server stays strictly private on your local network.',
    metaLeft: 'EDITION V0.23.0 · STUDIO MODERN',
    metaRight: 'PHOTOGRAPHY · ARCHITECTURE · GUIDE',
    exifLabel: '',
  },
  manifesto: {
    kicker: '00 — MANIFESTO & INDEX',
    heading: 'BUILT FOR PHOTOGRAPHERS WHO OWN THEIR ARCHIVE.',
    paragraphs: [
      'Immich is the finest home for a private photo library, yet sharing work with clients or the public should never mean exposing your primary server.',
      'Immich Folio sits in front as a lean, security-hardened reverse proxy. Every published frame is curated, every asset ID encrypted, and every preset tailored to put photography first.',
      'From a one-line Docker setup to long-form photo essays and private client proofing — everything lives cleanly beside your existing Immich albums.',
    ],
    indexHeading: 'CONTENTS',
    indexItems: [
      {
        num: '01',
        title: 'Private by Design',
        sub: 'Reverse proxy, AES-256 & GDPR fonts',
        page: 'P. 03',
      },
      {
        num: '02',
        title: 'Stage & Layouts',
        sub: '7 heroes, 6 grids & focal control',
        page: 'P. 04',
      },
      {
        num: '03',
        title: 'Fourteen Themes & 3D Covers',
        sub: 'Dark, Light, Atelier, Darkroom & 3D cards',
        page: 'P. 07',
      },
      {
        num: '04',
        title: 'Fullscreen Lightbox',
        sub: 'Film-edge EXIF & 1:1 original zoom',
        page: 'P. 09',
      },
      {
        num: '05',
        title: 'Journal & Photo Essays',
        sub: 'Editorial stories & Journal Studio',
        page: 'P. 10',
      },
      {
        num: '06',
        title: 'Client Proofing',
        sub: 'Private links, webhooks & clean ZIPs',
        page: 'P. 12',
      },
      {
        num: '07',
        title: 'Admin, About & Map',
        sub: 'Visual builder, GPS map & analytics',
        page: 'P. 13',
      },
      {
        num: '08',
        title: 'Quick Start & Specs',
        sub: 'Docker Compose, wizard & reference',
        page: 'P. 15',
      },
    ],
    plateCaption: 'PLATE 01 · ',
  },
  privacy: {
    kicker: '01 — PRIVATE BY DESIGN',
    title: 'PUBLIC STAGE. ZERO SERVER EXPOSURE.',
    lead: 'Visitors talk exclusively to Immich Folio. Your Immich URL, internal network topology and API key never touch the browser — only albums you explicitly publish can ever be resolved.',
    figureLabel: 'FIG. 01 — REVERSE PROXY ARCHITECTURE',
    figureTag: 'LAN ONLY · AES-256 · ZERO EXPOSURE',
    pillars: [
      {
        num: '01',
        title: 'STRICT ALBUM SCOPE',
        body: 'Only albums listed in gallery.yaml or enabled in Admin are reachable. Disabled or unlisted pages stay hidden.',
      },
      {
        num: '02',
        title: 'AES-256 ASSET TOKENS',
        body: 'Raw Immich UUIDs are encrypted server-side into opaque URL tokens. No enumeration, no direct backend IDs.',
      },
      {
        num: '03',
        title: 'LOCAL FONT & IMAGE CACHE',
        body: 'Google Fonts are cached locally in content/.fonts/ so visitors never leak IPs. Stale-while-error keeps galleries online.',
      },
      {
        num: '04',
        title: 'HARDENED DELIVERY',
        body: 'Per-IP sliding-window rate limits, optional pull-CDN mode, health checks and Trivy-scanned ~150 MB containers.',
      },
    ],
  },
  interlude: {
    kicker: '02 — STAGE & LAYOUTS',
    titleLines: ['SEVEN HEROES.', 'SIX GRIDS.'],
    sub: 'One curated Immich archive — adaptable to architectural monographs, street series, or quiet landscape stories.',
  },
  heroes: {
    kicker: '02 — HERO ARCHITECTURES',
    title: 'CHOOSE YOUR OPENING FRAME.',
    lead: 'Seven homepage hero layouts adapt instantly to your visual voice — paired with single-image frames or smooth crossfade carousels from your Immich hero list.',
    items: [
      {
        num: '01',
        name: 'SPLIT',
        desc: 'Indexed nav left, full-bleed plate right',
        file: '/screenshots/hero-split-home.png',
      },
      {
        num: '02',
        name: 'FULLBLEED',
        desc: 'Edge-to-edge opening with frosted nav dock',
        file: '/screenshots/hero-fullbleed-home.png',
      },
      {
        num: '03',
        name: 'MINIMAL',
        desc: 'Centered title card above a calm banner',
        file: '/screenshots/hero-minimal-home.png',
      },
      {
        num: '04',
        name: 'STACKED',
        desc: 'Widescreen hero over an indexed film strip',
        file: '/screenshots/hero-stacked-home.png',
      },
      {
        num: '05',
        name: 'TYPOGRAPHIC',
        desc: 'Pure 8rem type monograph without image clutter',
        file: '/screenshots/hero-typographic-home.png',
      },
      {
        num: '06',
        name: 'MOSAIC',
        desc: 'Asymmetric multi-frame grid with glass title',
        file: '/screenshots/hero-mosaic-home.png',
      },
    ],
    footnote:
      'PLUS 07 COVER (EXPERIMENTAL) — A pure splash title screen with one Enter link into your first collection, keeping the landing frame undisturbed.',
  },
  grids: {
    kicker: '02 — GRID LAYOUTS & RHYTHM',
    title: 'EVERY SERIES DESERVES ITS OWN PACE.',
    lead: 'Set a global grid in settings, override it per collection page, or fine-tune a single album. Natural aspect ratios, focal-point crops and instant ThumbHash blurs keep scrolling effortless.',
    bullets: [
      'Masonry, Uniform, Showcase, Filmstrip, Editorial Flow & Justified Rows',
      'Per-page and per-album overrides for columns, gaps & aspect ratios',
      'Cover focal points keep key subjects centered across cropped cards',
      'Instant ThumbHash placeholders bridge high-res network loads',
    ],
    featuredLabel: 'MASONRY LAYOUT · STUDIO MODERN',
    featuredTag: 'NATURAL ASPECT',
    others: [
      {
        num: '02',
        name: 'UNIFORM',
        desc: 'Fixed aspect cells, tight cadence',
        file: '/screenshots/grid-uniform.png',
      },
      {
        num: '03',
        name: 'SHOWCASE',
        desc: '16:9 lead frame over 3-col grid',
        file: '/screenshots/grid-showcase.png',
      },
      {
        num: '04',
        name: 'FILMSTRIP',
        desc: 'Horizontal scroll with snap',
        file: '/screenshots/grid-filmstrip.png',
      },
      {
        num: '05',
        name: 'EDITORIAL FLOW',
        desc: '21:9 spans & 4:3 pairs',
        file: '/screenshots/grid-editorial-flow.png',
      },
    ],
  },
  themesOverview: {
    kicker: '03 — FOURTEEN THEMES · DARK & LIGHT',
    title: 'FOURTEEN CURATED VOICES. BOTH MODES.',
    lead: 'Every built-in preset ships with tuned dark and light palettes, typography pairings, and optional 3D album covers. Visitors switch modes live while your brand accent holds steady.',
    showcaseLabel: 'FIG. 02 — STUDIO MODERN · DARK MODE VS. LIGHT MODE',
    matrixTitle: 'ALL 14 BUILT-IN PRESETS & 3D COVER STYLES',
    coverStylesCard: {
      title: '6 AI-FREE 3D ALBUM COVER STYLES',
      subtitle: 'Global or per-page · Real album companion photos',
      items:
        'Acrylic Block · Acrylic + Stack · Archival Slipcase · Passepartout Fan · Acrylic Scrub · Light-Table Slides',
    },
  },
  themesCurated: {
    kicker: '03 — CURATED PRESETS & 3D COVERS',
    title: 'START FROM A PRESET. MAKE IT YOURS.',
    lead: 'Each theme goes far beyond colours — from Atelier’s acrylic stacks and Darkroom’s backlit 6×7 slide mounts to ISO 3664 gallery walls in Kunsthalle and washi proportions in Ma.',
    customHeading: 'CUSTOM OVERRIDE TOKENS',
    customSpecs: [
      { key: 'ACCENT', val: 'Any brand hex (#e60012)' },
      { key: 'FONTS', val: '3 Google Font slots, cached locally' },
      { key: '3D COVERS', val: '6 tactile CSS 3D styles + slide imprint' },
      { key: 'TEXTURE', val: 'Optional analog film grain & radius' },
    ],
    plateCaption: 'PLATE 02 · MONOCHROME STUDY · ',
    presets: [
      {
        name: 'ATELIER',
        meta: 'BRUSHED BRASS · ACRYLIC STACK',
        file: '/screenshots/album-cards-acrylic-stack.png',
      },
      {
        name: 'DARKROOM',
        meta: 'KODAK AMBER · 6×7 SLIDES',
        file: '/screenshots/album-cards-slides.png',
      },
      {
        name: 'EDITORIAL',
        meta: 'BODONI MODA · MAGAZINE',
        file: '/screenshots/theme-editorial-home.png',
      },
      {
        name: 'MONOGRAPH',
        meta: 'INSTRUMENT SERIF · BOOK',
        file: '/screenshots/theme-monograph-home.png',
      },
    ],
  },
  lightbox: {
    kicker: '04 — FULLSCREEN LIGHTBOX & EXIF',
    title: 'BUILT FOR CRITICAL INSPECTION.',
    lead: 'Click any frame to enter a distraction-free viewing stage. Preloaded neighbours make stepping through a series instantaneous, while the Studio Modern film-edge strip keeps technical craft one glance away.',
    figureLabel: 'FIG. 03 — LIGHTBOX WITH FILM-EDGE EXIF',
    figureTag: '1:1 ZOOM · PRELOAD · EXIF',
    callouts: [
      {
        num: '01',
        title: '1:1 ORIGINAL ZOOM',
        body: 'Opt-in pixel-accurate zoom lets visitors inspect lens sharpness and grain on full-resolution exports.',
      },
      {
        num: '02',
        title: 'FILM-EDGE EXIF STRIP',
        body: 'Camera body, lens, focal length, aperture, shutter speed, ISO & city rendered in crisp IBM Plex Mono.',
      },
      {
        num: '03',
        title: 'KEYBOARD & SWIPE',
        body: 'Arrow keys, Esc, I to toggle EXIF, touch swipe on mobile, plus shareable #photo-N deep links.',
      },
      {
        num: '04',
        title: 'WATERMARK & PRIVACY',
        body: 'Optional lightbox watermark overlay and toggleable EXIF or GPS stripping per site or album.',
      },
    ],
  },
  journal: {
    kicker: '05 — JOURNAL & PHOTO ESSAYS',
    title: 'LONG-FORM STORIES BESIDE YOUR ALBUMS.',
    lead: 'Turn trips, exhibitions and commissions into editorial photo essays at /journal — combining prose, pull quotes, fact boxes, paired plates and route maps.',
    bullets: [
      'Fullbleed, paired, grid & text blocks in a clean visual rhythm',
      'Draft states, reading times, cover images & per-entry passwords',
      'Embed live slices from any Immich album with GPS pin maps',
      'Any standalone album can also render directly in Photo Essay mode',
    ],
    indexCaption: 'JOURNAL INDEX · READING TIMES & COVER CARDS',
    entryCaption: 'EDITORIAL ESSAY · TYPOGRAPHY & PULL QUOTES',
    blocks: [
      { num: '01', title: 'FULLBLEED & PAIRS', desc: 'Rhythmic 21:9 heroes & 4:3 diptychs' },
      { num: '02', title: 'QUOTES & FACTS', desc: 'Pull quotes & auto-filled metadata' },
      { num: '03', title: 'ALBUMS & GPS MAP', desc: 'Live Immich slices & pinned routes' },
    ],
  },
  journalStudio: {
    kicker: '05 — JOURNAL STUDIO',
    title: 'FIVE WAYS TO COMPOSE A STORY.',
    lead: 'Build essays inside the split-screen Journal Studio with live theme previews — no raw Markdown required unless you want total keyboard control.',
    leftCaption: 'LIGHTTABLE · CURATE & AUTO-GENERATE CHAPTERS',
    rightCaption: 'JOURNAL STUDIO · BLOCK EDITOR & LIVE PREVIEW',
    workflows: [
      { num: '01', title: 'LIGHTTABLE', desc: 'Pick frames & auto-rhythm chapters' },
      { num: '02', title: 'FILMSTRIP DND', desc: 'Drag frames straight into story slots' },
      { num: '03', title: 'LIVE ALBUMS', desc: 'Auto-sync slices of Immich albums' },
      { num: '04', title: 'TEMPLATES', desc: 'Start from wedding, hike or travel kits' },
      { num: '05', title: 'MARKDOWN', desc: 'Plain .md files with live frontmatter' },
    ],
  },
  proofing: {
    kicker: '06 — CLIENT PROOFING & ORIGINALS DELIVERY',
    title: 'FROM CLIENT PICK TO CLEAN DELIVERY.',
    lead: 'Share a private proofing link for an editorial shoot or portrait session. Clients favourite frames server-side, lock their final pick, and trigger an instant webhook ping — ready for Lightroom and clean ZIP delivery.',
    bullets: [
      '192-bit private /proof/<token> links with expiry dates & download limits',
      'Server-saved favourites, lock-on-submit & Discord/Slack/n8n webhooks',
      'One-click Lightroom & CSV filename export for rapid post-production',
      'Per-album originals ZIP with GPS scrubbed from JPEG, HEIC, AVIF, MP4 & MOV',
    ],
    sampleBadge: '♥ 14 SELECTED · CLIENT PROOFING',
    sampleMeta: 'PLATE 03 · ',
    workflowLabel: 'FIG. 04 — END-TO-END CLIENT PROOFING PIPELINE',
    workflowTag: '/PROOF/<TOKEN> · WEBHOOK · GPS-FREE ZIP',
    highlights: [
      'NO CLIENT ACCOUNTS NEEDED',
      'PRIVACY-SAFE GPS SCRUBBING',
      'BROWSER-ONLY QUICK PICKS ALSO INCLUDED',
    ],
  },
  admin: {
    kicker: '07 — ADMIN STUDIO · VISUAL CONTROL',
    title: 'NO YAML EDITING REQUIRED.',
    lead: 'Manage your entire site at /admin while keeping clean YAML files under the hood. Every setting previews visually and backs itself up automatically before touching disk.',
    builderCaption: 'PAGE BUILDER · DRAG & DROP HEROES, SUBPAGES & ALBUMS',
    settingsCaption: 'SETTINGS · THEME, GRID, SEO & PROTECTION',
    capabilities: [
      {
        num: '01',
        title: 'ALBUM PICKER & ORDERING',
        desc: 'Search shared Immich albums & drag a custom opening sequence',
      },
      {
        num: '02',
        title: 'VISUAL PREVIEW CARDS',
        desc: 'Pick heroes, grids, frames & Google snippets visually',
      },
      {
        num: '03',
        title: 'BUILT-IN DIAGNOSTICS',
        desc: 'Live check of Immich connectivity, config & security posture',
      },
      {
        num: '04',
        title: '1-CLICK YAML BACKUPS',
        desc: 'Every save snapshots content/ cleanly for instant rollback',
      },
    ],
    footerNotes: [
      {
        num: '05',
        title: 'LIVE YAML SYNC',
        desc: 'Writes gallery.yaml & settings.yaml directly with zero lock-in',
      },
      {
        num: '06',
        title: 'SEPARATE ADMIN AUTH',
        desc: 'Dedicated admin password & diagnostics isolated from public albums',
      },
    ],
  },
  collectionsMap: {
    kicker: '07 — COLLECTIONS, ABOUT & WORLD MAP',
    title: 'ORGANIZED BY PLACE, STORY & GEOGRAPHY.',
    lead: 'Group albums into clean collection subpages, publish unlisted password-protected client sets, present your gear on a Markdown About page, and chart your travels on an interactive GPS world map.',
    collectionCaption: 'COLLECTION SUBPAGE · GROUPED ALBUMS WITH META BAR',
    aboutCaption: 'ABOUT PAGE · PORTRAIT, BIO & INDEXED GEAR LIST',
    mapCaption: 'WORLD MAP · GPS CLUSTERS & CUSTOM TILE PROVIDERS',
    footerBadges: [
      { label: '6 LANGUAGES', desc: 'EN · DE · FR · ES · IT · NL visitor UI' },
      { label: 'COOKIELESS ANALYTICS', desc: 'Privacy-first local view counts' },
      { label: 'DYNAMIC OG IMAGES', desc: 'Auto-generated album social cards' },
      { label: 'UNLISTED & PASSWORDS', desc: 'Hidden links & per-page protection' },
    ],
  },
  quickstart: {
    kicker: '08 — QUICK START & TECHNICAL SPEC SHEET',
    title: 'LIVE IN TWO MINUTES.',
    lead: 'Deploy a single container next to Immich, run the guided /install wizard with the one-time setup token from your logs, and verify everything anytime with npm run doctor.',
    composeLabel: 'DOCKER-COMPOSE.YML — AMD64 & ARM64',
    steps: [
      {
        num: '01',
        title: 'START CONTAINER',
        body: 'Run docker compose up -d and mount ./content rw.',
      },
      {
        num: '02',
        title: 'RUN /INSTALL WIZARD',
        body: 'Open :7211/install, paste log token, connect Immich.',
      },
      {
        num: '03',
        title: 'CURATE & PUBLISH',
        body: 'Pick albums visually in /admin or run npm run doctor.',
      },
    ],
    specHeading: 'SYSTEM SPECIFICATION',
    specs: [
      { label: 'STACK', value: 'Next.js 16 · React 19 · TypeScript · Vanilla CSS' },
      { label: 'IMAGE', value: 'ghcr.io/phareworks/immich-folio:latest (~150 MB non-root)' },
      { label: 'IMMICH', value: 'Immich Server 3.0+ (local LAN URL + scoped API key)' },
      {
        label: 'THEMING',
        value: '14 dark/light presets · 6 3D cover styles · 7 heroes · 6+ grid layouts',
      },
      { label: 'SECURITY', value: 'Reverse proxy · AES-256 asset tokens · per-IP rate limit' },
      { label: 'DELIVERY', value: 'In-memory TTL cache · stale-while-error · optional CDN' },
      { label: 'LOCALES', value: 'English, Deutsch, Français, Español, Italiano, Nederlands' },
      { label: 'LICENSE', value: 'MIT Open Source · Trivy scanned on every release' },
    ],
  },
  colophon: {
    kicker: 'COLOPHON & CREDITS',
    statement: 'YOUR ARCHIVE STAYS YOURS. YOUR WORK GETS THE LIGHT IT DESERVES.',
    plateLabel: 'CLOSING PLATE · ',
    meta: [
      { label: 'PROJECT', value: 'Immich Folio · Release v0.23.0' },
      {
        label: 'SOURCE',
        value: 'github.com/phareworks/immich-folio',
        href: 'https://github.com/phareworks/immich-folio',
      },
      { label: 'LIVE GALLERY', value: 'gallery.ralfus.de', href: 'https://gallery.ralfus.de' },
      { label: 'PHOTOGRAPHY', value: 'Ralf Ohlenbostel · Leica Q3 & iPhone 16 Pro' },
      { label: 'TYPOGRAPHY', value: 'Archivo & IBM Plex Mono (Studio Modern Preset)' },
      { label: 'LICENSE', value: 'MIT License · Self-hosted for the Immich Community' },
    ],
    footerNote:
      'GENERATED DIRECTLY FROM THE IMMICH FOLIO DESIGN SYSTEM · 240 × 180 MM DIGITAL SHOWBOOK',
  },
};
