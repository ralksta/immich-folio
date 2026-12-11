export function buildShowbookCss(fontCss: string): string {
  return `
${fontCss}

@page {
  size: 240mm 180mm;
  margin: 0;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

html,
body {
  width: 240mm;
  background: #121212;
  font-family: 'Archivo', -apple-system, BlinkMacSystemFont, sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: geometricPrecision;
}

.sheet {
  --bg: #fafaf8;
  --bg-elev: #ffffff;
  --bg-tint: #f1f1ec;
  --fg: #161614;
  --fg-2: #5a5a55;
  --fg-muted: #8a8a84;
  --rule: rgba(22, 22, 20, 0.12);
  --rule-strong: rgba(22, 22, 20, 0.24);
  --accent: #c8000f;
  --frame-bg: #ecece6;

  width: 240mm;
  height: 179.9mm;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 10.5mm 13mm 9.5mm 13mm;
  background: var(--bg);
  color: var(--fg);
  break-after: page;
  page-break-after: always;
}

.sheet:last-child {
  break-after: auto;
  page-break-after: auto;
}

.sheet--dark {
  --bg: #121212;
  --bg-elev: #191919;
  --bg-tint: #0d0d0d;
  --fg: #f4f4f2;
  --fg-2: #a0a09a;
  --fg-muted: #6e6e68;
  --rule: rgba(255, 255, 255, 0.11);
  --rule-strong: rgba(255, 255, 255, 0.22);
  --accent: #e60012;
  --frame-bg: #0b0b0b;
}

.sheet--flush {
  padding: 0;
}

/* ── Typography Helpers ──────────────────────────────────── */
.mono {
  font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
}

.dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}

.dot--lg {
  width: 8px;
  height: 8px;
}

.kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7.2pt;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--fg-2);
}

.kicker--accent {
  color: var(--accent);
}

.page-title {
  font-family: 'Archivo', sans-serif;
  font-size: 20pt;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.02;
  text-transform: uppercase;
  color: var(--fg);
}

.page-title--lg {
  font-size: 24pt;
}

.page-lead {
  font-size: 8.8pt;
  font-weight: 300;
  line-height: 1.52;
  color: var(--fg-2);
  max-width: 145mm;
}

/* ── Running Chrome ──────────────────────────────────────── */
.chrome-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 2.8mm;
  margin-bottom: 4.5mm;
  border-bottom: 0.75px solid var(--rule);
  flex-shrink: 0;
}

.chrome-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: 'Archivo', sans-serif;
  font-size: 7.5pt;
  font-weight: 600;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--fg);
}

.chrome-kicker {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7pt;
  font-weight: 400;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--fg-2);
}

.chrome-foot {
  margin-top: auto;
  padding-top: 2.8mm;
  border-top: 0.75px solid var(--rule);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.8pt;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fg-muted);
  flex-shrink: 0;
}

.chrome-page strong {
  color: var(--accent);
  font-weight: 500;
}

.page-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ── Framed Media ────────────────────────────────────────── */
.frame {
  border: 0.75px solid var(--rule);
  background: var(--frame-bg);
  overflow: hidden;
  position: relative;
}

.frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.frame--contain img {
  object-fit: contain;
}

.caption-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2mm 2.8mm;
  border-top: 0.75px solid var(--rule);
  background: var(--bg-elev);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.5pt;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--fg-2);
}

.caption-bar__idx {
  color: var(--accent);
  font-weight: 500;
  margin-right: 4px;
}

.caption-bar__title {
  color: var(--fg);
  font-family: 'Archivo', sans-serif;
  font-weight: 600;
  font-size: 7.4pt;
  letter-spacing: 0.08em;
}

.exif-line {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.5pt;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fg-muted);
  margin-top: 2mm;
}

/* ── Page 01: Cover (Split Hero) ─────────────────────────── */
.cover-grid {
  display: grid;
  grid-template-columns: 45% 55%;
  width: 100%;
  height: 100%;
}

.cover-left {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 13mm 11mm 11mm 13mm;
  background: var(--bg);
  border-right: 0.75px solid var(--rule);
}

.cover-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 4mm;
  border-bottom: 0.75px solid var(--rule);
}

.cover-brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 8.5pt;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}

.cover-ver {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7pt;
  letter-spacing: 0.16em;
  color: var(--accent);
}

.cover-center {
  margin: auto 0;
  padding: 6mm 0;
}

.cover-title {
  margin-top: 4.5mm;
  font-size: 38pt;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 0.93;
  text-transform: uppercase;
  color: var(--fg);
}

.cover-sub {
  margin-top: 5.5mm;
  font-size: 8.8pt;
  font-weight: 300;
  line-height: 1.55;
  color: var(--fg-2);
}

.cover-bottom {
  padding-top: 4mm;
  border-top: 0.75px solid var(--rule);
  display: flex;
  flex-direction: column;
  gap: 1.5mm;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.7pt;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--fg-muted);
}

.cover-right {
  position: relative;
  height: 100%;
  overflow: hidden;
  background: #0b0b0b;
}

.cover-right img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 42%;
  display: block;
}

.cover-exif-chip {
  position: absolute;
  left: 6mm;
  bottom: 6.5mm;
  background: rgba(12, 12, 12, 0.86);
  border: 0.75px solid rgba(255, 255, 255, 0.16);
  padding: 2mm 3.2mm;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6pt;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  color: #f4f4f2;
}

/* ── Page 02: Manifesto & Index ──────────────────────────── */
.manifesto-grid {
  display: grid;
  grid-template-columns: 1.03fr 0.97fr;
  gap: 10mm;
  flex: 1;
  min-height: 0;
}

.manifesto-left {
  display: flex;
  flex-direction: column;
}

.manifesto-copy {
  margin-top: 3.5mm;
  display: flex;
  flex-direction: column;
  gap: 2.4mm;
  font-size: 8.5pt;
  font-weight: 300;
  line-height: 1.5;
  color: var(--fg-2);
}

.manifesto-plate {
  margin-top: auto;
}

.manifesto-plate .frame {
  width: 86mm;
  aspect-ratio: 3 / 2;
  height: auto;
  background: var(--frame-bg);
}

.manifesto-plate .frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

.manifesto-plate .exif-line {
  font-size: 5.9pt;
  white-space: nowrap;
  margin-bottom: 1.5mm;
}

.manifesto-right {
  display: flex;
  flex-direction: column;
  border-left: 0.75px solid var(--rule);
  padding-left: 9mm;
}

.index-head {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7pt;
  font-weight: 500;
  letter-spacing: 0.2em;
  color: var(--accent);
  margin-bottom: 2.5mm;
}

.index-list {
  border-top: 0.75px solid var(--rule);
  display: flex;
  flex-direction: column;
  flex: 1;
}

.index-row {
  display: grid;
  grid-template-columns: 8mm 1fr auto;
  align-items: baseline;
  gap: 2.5mm;
  padding: 2.85mm 0;
  border-bottom: 0.75px solid var(--rule);
}

.index-num {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7.5pt;
  font-weight: 500;
  color: var(--accent);
}

.index-title {
  font-size: 9.2pt;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--fg);
}

.index-sub {
  display: block;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.5pt;
  letter-spacing: 0.06em;
  color: var(--fg-muted);
  margin-top: 0.7mm;
}

.index-page {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7.2pt;
  letter-spacing: 0.12em;
  color: var(--fg-2);
}

/* ── Page 03: Privacy Architecture ───────────────────────── */
.head-block {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 8mm;
  align-items: end;
  margin-bottom: 4.5mm;
  flex-shrink: 0;
}

.arch-frame {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #0d0d0d;
  border: 0.75px solid var(--rule);
}

.arch-frame__img {
  flex: 1;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  background: #0d0d0d;
}

.arch-frame__img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 50%;
  display: block;
}

.pillars-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4.5mm;
  margin-top: 4.5mm;
  flex-shrink: 0;
}

.pillar {
  border-top: 0.75px solid var(--rule-strong);
  padding-top: 2.5mm;
}

.pillar__head {
  display: flex;
  align-items: center;
  gap: 5px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.8pt;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--fg);
  margin-bottom: 1.5mm;
}

.pillar__num {
  color: var(--accent);
}

.pillar__body {
  font-size: 7.5pt;
  font-weight: 300;
  line-height: 1.44;
  color: var(--fg-2);
}

/* ── Page 04: Visual Interlude ───────────────────────────── */
.interlude {
  position: relative;
  width: 100%;
  height: 100%;
  background: #0b0b0b;
}

.interlude img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 45%;
  display: block;
}

.interlude__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(10, 10, 10, 0.92) 0%,
    rgba(10, 10, 10, 0.62) 26%,
    rgba(10, 10, 10, 0.12) 48%,
    rgba(10, 10, 10, 0) 65%
  );
}

.interlude__top {
  position: absolute;
  top: 10.5mm;
  left: 13mm;
  right: 13mm;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 2.5mm;
  border-bottom: 0.75px solid rgba(255, 255, 255, 0.22);
  color: #f4f4f2;
}

.interlude__bottom {
  position: absolute;
  left: 13mm;
  right: 13mm;
  bottom: 11mm;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10mm;
}

.interlude__title {
  margin-top: 2.5mm;
  font-size: 36pt;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 0.94;
  text-transform: uppercase;
  color: #f4f4f2;
}

.interlude__sub {
  margin-top: 3mm;
  font-size: 8.8pt;
  font-weight: 300;
  line-height: 1.48;
  color: rgba(244, 244, 242, 0.85);
  max-width: 118mm;
}

.interlude__exif {
  background: rgba(12, 12, 12, 0.82);
  border: 0.75px solid rgba(255, 255, 255, 0.18);
  padding: 2.4mm 3.4mm;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #f4f4f2;
  white-space: nowrap;
}

/* ── Page 05: Hero Contact Sheet ─────────────────────────── */
.hero-sheet {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2.8mm 3.8mm;
  align-content: start;
}

.hero-card {
  display: flex;
  flex-direction: column;
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
}

.hero-card__img {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #121212;
  overflow: hidden;
}

.hero-card__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.hero-card__meta {
  padding: 1.4mm 2.3mm;
  border-top: 0.75px solid var(--rule);
  display: flex;
  flex-direction: column;
  gap: 0.4mm;
}

.hero-card__top {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.hero-card__desc {
  font-size: 6.9pt;
  font-weight: 300;
  color: var(--fg-2);
}

.footnote-bar {
  margin-top: auto;
  padding: 1.7mm 2.8mm;
  border-left: 2px solid var(--accent);
  background: var(--bg-tint);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  letter-spacing: 0.06em;
  color: var(--fg-2);
  flex-shrink: 0;
}

/* ── Page 06: Grids & Rhythm ─────────────────────────────── */
.grids-top {
  display: grid;
  grid-template-columns: 0.92fr 1.08fr;
  gap: 7mm;
  align-items: start;
  flex-shrink: 0;
}

.bullet-list {
  margin-top: 3mm;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1.8mm;
  border-top: 0.75px solid var(--rule);
  padding-top: 2.4mm;
}

.bullet-list li {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 7.7pt;
  font-weight: 300;
  line-height: 1.4;
  color: var(--fg-2);
}

.bullet-list li::before {
  content: '';
  width: 4px;
  height: 4px;
  background: var(--accent);
  margin-top: 4.5px;
  flex-shrink: 0;
}

.grids-featured .frame {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #121212;
}

.grids-featured .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.grids-bottom {
  margin-top: auto;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3.5mm;
  flex-shrink: 0;
}

.mini-card {
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
}

.mini-card__img {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #121212;
  overflow: hidden;
}

.mini-card__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.mini-card__meta {
  padding: 1.8mm 2.2mm;
  border-top: 0.75px solid var(--rule);
}

.mini-card__desc {
  font-size: 6.7pt;
  color: var(--fg-2);
  margin-top: 0.5mm;
}

/* ── Page 07: Twelve Themes Matrix ───────────────────────── */
.themes-top {
  display: grid;
  grid-template-columns: 0.76fr 1.24fr;
  gap: 5.5mm;
  align-items: stretch;
  margin-bottom: 3mm;
  flex-shrink: 0;
}

.themes-top__copy {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.themes-showcase {
  border: 0.75px solid var(--rule);
  background: #141414;
  display: flex;
  flex-direction: column;
}

.themes-showcase__img {
  aspect-ratio: 16 / 9;
  height: auto;
  background: #141414;
  overflow: hidden;
}

.themes-showcase__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.matrix-head {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: var(--fg-2);
  margin-bottom: 1.8mm;
  flex-shrink: 0;
}

.swatch-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 2mm;
  flex: 1;
  min-height: 0;
}

.swatch-card {
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
  padding: 1.4mm 2mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.swatch-card--covers {
  grid-column: span 2;
  border-color: var(--accent);
  background: rgba(230, 0, 18, 0.04);
}

.swatch-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.swatch-card__name {
  font-size: 7.4pt;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--fg);
}

.swatch-chips {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.swatch-chip {
  width: 10px;
  height: 7px;
  border: 0.5px solid rgba(128, 128, 128, 0.35);
}

.swatch-card__fonts {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 5.7pt;
  letter-spacing: 0.04em;
  color: var(--accent);
  margin-top: 0.4mm;
}

.swatch-card__note {
  font-size: 6pt;
  font-weight: 300;
  line-height: 1.24;
  color: var(--fg-2);
  margin-top: 0.5mm;
}

/* ── Page 08: Curated Presets (Dark) ─────────────────────── */
.presets-split {
  display: grid;
  grid-template-columns: 0.72fr 1.28fr;
  gap: 6.5mm;
  flex: 1;
  min-height: 0;
}

.presets-left {
  display: flex;
  flex-direction: column;
}

.presets-left .frame {
  width: 100%;
  aspect-ratio: 1757 / 1440;
  height: auto;
  max-height: 60mm;
  background: #0e0e0e;
}

.presets-left .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.token-box {
  margin-top: auto;
  border-top: 0.75px solid var(--rule);
}

.token-box__title {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  letter-spacing: 0.16em;
  color: var(--accent);
  padding: 2.2mm 0 1.5mm;
}

.token-row {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  padding: 1.6mm 0;
  border-top: 0.75px solid var(--rule);
  font-size: 7pt;
}

.token-row__k {
  font-family: 'IBM Plex Mono', monospace;
  color: var(--fg-muted);
  font-size: 6.4pt;
  letter-spacing: 0.08em;
}

.token-row__v {
  color: var(--fg);
  font-weight: 400;
  text-align: right;
}

.presets-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3.5mm;
  align-content: start;
}

.preset-shot {
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
}

.preset-shot .caption-bar {
  font-size: 5.9pt;
  letter-spacing: 0.08em;
  padding: 1.9mm 2.4mm;
  white-space: nowrap;
}

.preset-shot__img {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #121212;
  overflow: hidden;
}

.preset-shot__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

/* ── Page 09: Fullscreen Lightbox ────────────────────────── */
.lightbox-stage {
  margin: 0 auto;
  width: 138mm;
  border: 0.75px solid var(--rule-strong);
  background: #090909;
  flex-shrink: 0;
}

.lightbox-stage__img {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #090909;
  overflow: hidden;
}

.lightbox-stage__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

/* ── Page 10: Journal & Photo Essays ─────────────────────── */
.journal-split {
  display: grid;
  grid-template-columns: 0.80fr 1.20fr;
  gap: 6mm;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.journal-left {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.journal-left__thumb {
  margin-top: auto;
}

.journal-left__thumb .frame {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #121212;
}

.journal-left__thumb .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.journal-right {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.journal-right .frame {
  aspect-ratio: 16 / 10;
  height: auto;
  flex: none;
  background: #121212;
}

.journal-right .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.journal-blocks-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3.5mm;
  margin-top: auto;
  padding-top: 2.5mm;
}

/* ── Page 11: Journal Studio ─────────────────────────────── */
.studio-shots {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4.5mm;
  margin-top: 3.5mm;
  align-items: start;
  flex: none;
}

.studio-shot {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
}

.studio-shot__img {
  aspect-ratio: 2880 / 1720;
  height: auto;
  flex: none;
  background: #0d0d0d;
  overflow: hidden;
}

.studio-shot__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.workflows-5 {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 3.5mm;
  margin-top: auto;
  flex-shrink: 0;
}

.wf-item {
  border-top: 0.75px solid var(--rule-strong);
  padding-top: 2mm;
}

.wf-item__head {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--fg);
}

.wf-item__num {
  color: var(--accent);
  margin-right: 4px;
}

.wf-item__desc {
  margin-top: 1mm;
  font-size: 6.9pt;
  font-weight: 300;
  line-height: 1.36;
  color: var(--fg-2);
}

/* ── Page 12: Client Proofing ────────────────────────────── */
.proofing-top {
  display: grid;
  grid-template-columns: 1.16fr 0.84fr;
  gap: 6.5mm;
  align-items: start;
  flex-shrink: 0;
}

.proof-plate {
  position: relative;
  border: 0.75px solid var(--rule-strong);
  background: var(--bg-elev);
}

.proof-plate .caption-bar {
  font-size: 5.8pt;
  letter-spacing: 0.07em;
  padding: 1.9mm 2.5mm;
  white-space: nowrap;
}

.proof-plate__img {
  aspect-ratio: 4 / 3;
  height: auto;
  position: relative;
  overflow: hidden;
  background: #141414;
}

.proof-plate__img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.proof-badge {
  position: absolute;
  top: 3.5mm;
  right: 3.5mm;
  background: rgba(18, 18, 18, 0.88);
  border: 0.75px solid rgba(255, 255, 255, 0.22);
  color: #f4f4f2;
  padding: 1.6mm 2.8mm;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.4pt;
  letter-spacing: 0.12em;
}

.proof-badge span {
  color: #e60012;
}

.proofing-diagram {
  margin-top: 4mm;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 0.75px solid var(--rule);
  background: #0d0d0d;
}

.proofing-diagram__img {
  flex: 1;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  background: #0d0d0d;
}

.proofing-diagram__img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 51%;
  display: block;
}

.highlights-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4mm;
  margin-top: 3mm;
  flex-shrink: 0;
}

.hl-pill {
  border-left: 2px solid var(--accent);
  background: var(--bg-tint);
  padding: 1.8mm 2.6mm;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.4pt;
  letter-spacing: 0.1em;
  color: var(--fg);
}

/* ── Page 13: Admin Studio ───────────────────────────────── */
.admin-split {
  display: grid;
  grid-template-columns: 1.18fr 0.82fr;
  gap: 5.5mm;
  margin-top: 3mm;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.admin-left {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.admin-left .frame {
  aspect-ratio: 16 / 10;
  height: auto;
  flex: none;
  background: #0d0d0d;
}

.admin-left .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.admin-notes-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4mm;
  margin-top: auto;
}

.admin-right {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.admin-right .frame {
  aspect-ratio: 16 / 10;
  height: auto;
  background: #0d0d0d;
}

.admin-right .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.cap-list {
  margin-top: auto;
  border-top: 0.75px solid var(--rule);
}

.cap-row {
  padding: 2mm 0;
  border-bottom: 0.75px solid var(--rule);
}

.cap-row__head {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--fg);
}

.cap-row__num {
  color: var(--accent);
  margin-right: 4px;
}

.cap-row__desc {
  margin-top: 0.6mm;
  font-size: 7pt;
  font-weight: 300;
  line-height: 1.35;
  color: var(--fg-2);
}

/* ── Page 14: Collections, About & Map ───────────────────── */
.colmap-split {
  display: grid;
  grid-template-columns: 1.18fr 0.82fr;
  grid-template-rows: minmax(0, 1fr);
  gap: 5mm;
  margin-top: 3mm;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.colmap-left {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.colmap-left .frame {
  flex: 1;
  min-height: 0;
  background: #121212;
  display: flex;
  align-items: center;
  justify-content: center;
}

.colmap-left .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.colmap-right {
  display: flex;
  flex-direction: column;
  gap: 3mm;
  min-height: 0;
  overflow: hidden;
}

.colmap-right__card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 0.75px solid var(--rule);
  background: var(--bg-elev);
  overflow: hidden;
}

.colmap-right__img {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: #121212;
}

.colmap-right__img img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.colmap-right__card .caption-bar,
.colmap-left .caption-bar {
  font-size: 6pt;
  letter-spacing: 0.08em;
  padding: 1.7mm 2.5mm;
  white-space: nowrap;
}

.badges-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3.5mm;
  margin-top: 3.8mm;
  flex-shrink: 0;
}

.badge-cell {
  border-top: 0.75px solid var(--rule-strong);
  padding-top: 1.8mm;
}

.badge-cell__title {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--accent);
}

.badge-cell__desc {
  margin-top: 0.6mm;
  font-size: 6.9pt;
  font-weight: 300;
  color: var(--fg-2);
}

/* ── Page 15: Quick Start & Spec Sheet ───────────────────── */
.quick-split {
  display: grid;
  grid-template-columns: 0.92fr 1.08fr;
  gap: 7mm;
  margin-top: 4mm;
  flex: 1;
  min-height: 0;
}

.code-card {
  background: #121212;
  color: #f4f4f2;
  border: 0.75px solid var(--rule-strong);
}

.code-card__head {
  padding: 2mm 3.2mm;
  border-bottom: 0.75px solid rgba(255, 255, 255, 0.12);
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.4pt;
  letter-spacing: 0.14em;
  color: #9c9c96;
}

.code-card pre {
  padding: 3.5mm 3.8mm;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7.4pt;
  line-height: 1.55;
  color: #f4f4f2;
  white-space: pre;
}

.code-kw {
  color: #e60012;
}

.code-val {
  color: #c8d3b0;
}

.steps-3 {
  margin-top: 4mm;
  border-top: 0.75px solid var(--rule);
}

.step-row {
  display: grid;
  grid-template-columns: 8mm 1fr;
  gap: 2mm;
  padding: 2.3mm 0;
  border-bottom: 0.75px solid var(--rule);
}

.step-row__num {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7.2pt;
  font-weight: 500;
  color: var(--accent);
}

.step-row__title {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.9pt;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--fg);
}

.step-row__body {
  font-size: 7.4pt;
  font-weight: 300;
  color: var(--fg-2);
  margin-top: 0.6mm;
}

.spec-sheet {
  display: flex;
  flex-direction: column;
}

.spec-sheet__head {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 7pt;
  font-weight: 500;
  letter-spacing: 0.18em;
  color: var(--accent);
  padding-bottom: 2mm;
  border-bottom: 0.75px solid var(--rule-strong);
}

.spec-table {
  display: flex;
  flex-direction: column;
}

.spec-row {
  display: grid;
  grid-template-columns: 24mm 1fr;
  gap: 3mm;
  padding: 2.6mm 0;
  border-bottom: 0.75px solid var(--rule);
  align-items: baseline;
}

.spec-row__k {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.6pt;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: var(--fg-muted);
}

.spec-row__v {
  font-size: 7.8pt;
  font-weight: 400;
  line-height: 1.38;
  color: var(--fg);
}

/* ── Page 16: Backcover & Colophon ───────────────────────── */
.colophon-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
  justify-content: space-between;
}

.colophon-plate {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 1.5mm;
}

.colophon-plate .frame {
  width: 108mm;
  aspect-ratio: 2023 / 1440;
  height: auto;
  background: #0e0e0e;
}

.colophon-plate .frame img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.colophon-plate .exif-line {
  white-space: nowrap;
  text-align: center;
}

.colophon-statement {
  text-align: center;
  font-size: 13pt;
  font-weight: 500;
  letter-spacing: -0.01em;
  text-transform: uppercase;
  color: var(--fg);
  margin: 3mm auto 0;
  max-width: 165mm;
}

.colophon-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3.5mm 7mm;
  border-top: 0.75px solid var(--rule);
  border-bottom: 0.75px solid var(--rule);
  padding: 3.5mm 0;
}

.colophon-cell__k {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.2pt;
  letter-spacing: 0.15em;
  color: var(--fg-muted);
}

.colophon-cell__v {
  margin-top: 0.8mm;
  font-size: 7.7pt;
  font-weight: 400;
  color: var(--fg);
}

.colophon-cell__v a {
  color: var(--fg);
  text-decoration: none;
  border-bottom: 0.75px solid var(--accent);
  padding-bottom: 1px;
}

.colophon-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 6.4pt;
  letter-spacing: 0.14em;
  color: var(--fg-muted);
}
`;
}
