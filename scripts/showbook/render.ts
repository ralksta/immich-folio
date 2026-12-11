import {
  Lang,
  PERSONAL_PHOTOS,
  PersonalPhotoSpec,
  SHOWBOOK_COPY,
  STUDIO_THEMES,
} from './content.ts';
import { buildShowbookCss } from './styles.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function photoMap(): Record<string, PersonalPhotoSpec> {
  const map: Record<string, PersonalPhotoSpec> = {};
  for (const p of PERSONAL_PHOTOS) {
    map[p.key] = p;
  }
  return map;
}

function renderChromeHead(brand: string, kicker: string): string {
  return `<header class="chrome-head">
    <div class="chrome-brand"><span class="dot"></span>${escapeHtml(brand)}</div>
    <div class="chrome-kicker">${escapeHtml(kicker)}</div>
  </header>`;
}

function renderChromeFoot(leftText: string, pageNum: number, totalPages = 16): string {
  const num = String(pageNum).padStart(2, '0');
  const tot = String(totalPages).padStart(2, '0');
  return `<footer class="chrome-foot">
    <span>${escapeHtml(leftText)}</span>
    <span class="chrome-page"><strong>${num}</strong> / ${tot}</span>
  </footer>`;
}

export function renderShowbookHtml(
  lang: Lang,
  fontCss: string,
  photoUrls: Record<string, string>,
): string {
  const c = SHOWBOOK_COPY[lang];
  const photos = photoMap();
  const css = buildShowbookCss(fontCss);

  const src = (key: string): string => photoUrls[key] || photos[key].fallbackPath;
  const loc = (key: string): string => photos[key].location[lang];
  const exif = (key: string): string => `${photos[key].exif} · ${loc(key)}`;

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>Immich Folio — Showbook (${lang.toUpperCase()})</title>
  <style>${css}</style>
</head>
<body>

  <!-- PAGE 01: COVER (DARK, SPLIT HERO) -->
  <section class="sheet sheet--dark sheet--flush">
    <div class="cover-grid">
      <div class="cover-left">
        <div class="cover-top">
          <div class="cover-brand"><span class="dot dot--lg"></span>${escapeHtml(c.runningBrand)}</div>
          <div class="cover-ver">V0.23.0</div>
        </div>
        <div class="cover-center">
          <div class="kicker"><span class="dot"></span>${escapeHtml(c.cover.kicker)}</div>
          <h1 class="cover-title">${c.cover.titleLines.map(escapeHtml).join('<br />')}</h1>
          <p class="cover-sub">${escapeHtml(c.cover.subtitle)}</p>
        </div>
        <div class="cover-bottom">
          <span>${escapeHtml(c.cover.metaLeft)}</span>
          <span>${escapeHtml(c.cover.metaRight)}</span>
        </div>
      </div>
      <div class="cover-right">
        <img src="${escapeHtml(src('portugal-cliffs'))}" alt="${escapeHtml(loc('portugal-cliffs'))}" />
        <div class="cover-exif-chip">
          <span class="dot"></span>
          <span>${escapeHtml(c.cover.exifLabel + exif('portugal-cliffs'))}</span>
        </div>
      </div>
    </div>
  </section>

  <!-- PAGE 02: MANIFESTO & INDEX (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.manifesto.kicker)}
    <div class="page-body">
      <div class="manifesto-grid">
        <div class="manifesto-left">
          <h2 class="page-title">${escapeHtml(c.manifesto.heading)}</h2>
          <div class="manifesto-copy">
            ${c.manifesto.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>
          <div class="manifesto-plate">
            <div class="frame">
              <img src="${escapeHtml(src('bad-saarow-mist'))}" alt="${escapeHtml(loc('bad-saarow-mist'))}" />
            </div>
            <div class="exif-line">${escapeHtml(c.manifesto.plateCaption + exif('bad-saarow-mist'))}</div>
          </div>
        </div>
        <div class="manifesto-right">
          <div class="index-head">${escapeHtml(c.manifesto.indexHeading)}</div>
          <div class="index-list">
            ${c.manifesto.indexItems
              .map(
                (item) => `<div class="index-row">
                  <span class="index-num">${escapeHtml(item.num)}</span>
                  <div>
                    <span class="index-title">${escapeHtml(item.title)}</span>
                    <span class="index-sub">${escapeHtml(item.sub)}</span>
                  </div>
                  <span class="index-page">${escapeHtml(item.page)}</span>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 2)}
  </section>

  <!-- PAGE 03: 01 PRIVATE BY DESIGN (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.privacy.kicker)}
    <div class="page-body">
      <div class="head-block">
        <h2 class="page-title">${escapeHtml(c.privacy.title)}</h2>
        <p class="page-lead">${escapeHtml(c.privacy.lead)}</p>
      </div>
      <div class="arch-frame">
        <div class="arch-frame__img">
          <img src="/assets/architecture-reverse-proxy.png" alt="Reverse proxy architecture" />
        </div>
        <div class="caption-bar">
          <span><span class="caption-bar__idx">01</span>${escapeHtml(c.privacy.figureLabel)}</span>
          <span>${escapeHtml(c.privacy.figureTag)}</span>
        </div>
      </div>
      <div class="pillars-4">
        ${c.privacy.pillars
          .map(
            (p) => `<div class="pillar">
              <div class="pillar__head"><span class="pillar__num">${escapeHtml(p.num)}</span>${escapeHtml(p.title)}</div>
              <p class="pillar__body">${escapeHtml(p.body)}</p>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 3)}
  </section>

  <!-- PAGE 04: VISUAL INTERLUDE — STAGE & LAYOUTS (DARK, FULLBLEED) -->
  <section class="sheet sheet--dark sheet--flush">
    <div class="interlude">
      <img src="${escapeHtml(src('copenhagen-opera'))}" alt="${escapeHtml(loc('copenhagen-opera'))}" />
      <div class="interlude__scrim"></div>
      <div class="interlude__top">
        <div class="chrome-brand"><span class="dot"></span>${escapeHtml(c.runningBrand)}</div>
        <div class="chrome-kicker" style="color: rgba(244,244,242,0.86);">${escapeHtml(c.interlude.kicker)}</div>
      </div>
      <div class="interlude__bottom">
        <div>
          <div class="kicker" style="color: rgba(244,244,242,0.88);"><span class="dot"></span>${escapeHtml(c.interlude.kicker)}</div>
          <h2 class="interlude__title">${c.interlude.titleLines.map(escapeHtml).join('<br />')}</h2>
          <p class="interlude__sub">${escapeHtml(c.interlude.sub)}</p>
        </div>
        <div class="interlude__exif">${escapeHtml(exif('copenhagen-opera'))} · 04 / 16</div>
      </div>
    </div>
  </section>

  <!-- PAGE 05: 02 HERO ARCHITECTURES (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.heroes.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 3.5mm;">
        <h2 class="page-title">${escapeHtml(c.heroes.title)}</h2>
        <p class="page-lead">${escapeHtml(c.heroes.lead)}</p>
      </div>
      <div class="hero-sheet">
        ${c.heroes.items
          .map(
            (h) => `<div class="hero-card">
              <div class="hero-card__img">
                <img src="${escapeHtml(h.file)}" alt="${escapeHtml(h.name)}" />
              </div>
              <div class="hero-card__meta">
                <div class="hero-card__top">
                  <span class="caption-bar__idx mono" style="font-size: 6.8pt;">${escapeHtml(h.num)}</span>
                  <span class="caption-bar__title">${escapeHtml(h.name)}</span>
                </div>
                <div class="hero-card__desc">${escapeHtml(h.desc)}</div>
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <div class="footnote-bar">${escapeHtml(c.heroes.footnote)}</div>
    </div>
    ${renderChromeFoot(c.editionLabel, 5)}
  </section>

  <!-- PAGE 06: 02 GRID LAYOUTS & RHYTHM (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.grids.kicker)}
    <div class="page-body">
      <div class="grids-top">
        <div>
          <h2 class="page-title">${escapeHtml(c.grids.title)}</h2>
          <p class="page-lead" style="margin-top: 2.8mm;">${escapeHtml(c.grids.lead)}</p>
          <ul class="bullet-list">
            ${c.grids.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        </div>
        <div class="grids-featured">
          <div class="frame">
            <img src="/screenshots/grid-masonry.png" alt="Masonry grid" />
          </div>
          <div class="caption-bar" style="border-left: 0.75px solid var(--rule); border-right: 0.75px solid var(--rule); border-bottom: 0.75px solid var(--rule);">
            <span><span class="caption-bar__idx">01</span>${escapeHtml(c.grids.featuredLabel)}</span>
            <span>${escapeHtml(c.grids.featuredTag)}</span>
          </div>
        </div>
      </div>
      <div class="grids-bottom">
        ${c.grids.others
          .map(
            (g) => `<div class="mini-card">
              <div class="mini-card__img">
                <img src="${escapeHtml(g.file)}" alt="${escapeHtml(g.name)}" />
              </div>
              <div class="mini-card__meta">
                <div><span class="caption-bar__idx mono" style="font-size: 6.4pt;">${escapeHtml(g.num)}</span><span class="caption-bar__title" style="font-size: 7pt;">${escapeHtml(g.name)}</span></div>
                <div class="mini-card__desc">${escapeHtml(g.desc)}</div>
              </div>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 6)}
  </section>

  <!-- PAGE 07: 03 TWELVE THEMES — DARK & LIGHT (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.themesOverview.kicker)}
    <div class="page-body">
      <div class="themes-top">
        <div class="themes-top__copy">
          <div>
            <h2 class="page-title">${escapeHtml(c.themesOverview.title)}</h2>
            <p class="page-lead" style="margin-top: 2.8mm;">${escapeHtml(c.themesOverview.lead)}</p>
          </div>
          <div class="exif-line" style="margin-top: 0; color: var(--fg-2);">
            <span class="dot" style="margin-right: 5px;"></span>${escapeHtml(c.themesOverview.showcaseLabel)}
          </div>
        </div>
        <div class="themes-showcase">
          <div class="themes-showcase__img">
            <img src="/assets/showcase-dark-light.png" alt="Dark and Light mode showcase" />
          </div>
        </div>
      </div>
      <div class="matrix-head">${escapeHtml(c.themesOverview.matrixTitle)}</div>
      <div class="swatch-grid">
        ${STUDIO_THEMES.map(
          (t) => `<div class="swatch-card">
            <div>
              <div class="swatch-card__top">
                <span class="swatch-card__name">${escapeHtml(t.name)}</span>
                <span class="swatch-chips">
                  <span class="swatch-chip" style="background: ${escapeHtml(t.surface)};"></span>
                  <span class="swatch-chip" style="background: ${escapeHtml(t.accent)};"></span>
                </span>
              </div>
              <div class="swatch-card__fonts">${escapeHtml(t.fonts)}</div>
            </div>
            <div class="swatch-card__note">${escapeHtml(t.note[lang])}</div>
          </div>`,
        ).join('')}
        <div class="swatch-card swatch-card--covers">
          <div>
            <div class="swatch-card__top">
              <span class="swatch-card__name">${escapeHtml(c.themesOverview.coverStylesCard.title)}</span>
              <span class="swatch-card__fonts" style="margin-top: 0;">0 % AI · CSS 3D</span>
            </div>
            <div class="swatch-card__fonts">${escapeHtml(c.themesOverview.coverStylesCard.subtitle)}</div>
          </div>
          <div class="swatch-card__note">${escapeHtml(c.themesOverview.coverStylesCard.items)}</div>
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 7)}
  </section>

  <!-- PAGE 08: 03 CURATED PRESETS & CUSTOM TOKENS (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.themesCurated.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 3.5mm;">
        <h2 class="page-title">${escapeHtml(c.themesCurated.title)}</h2>
        <p class="page-lead">${escapeHtml(c.themesCurated.lead)}</p>
      </div>
      <div class="presets-split">
        <div class="presets-left">
          <div class="frame">
            <img src="${escapeHtml(src('berlin-monument-bw'))}" alt="${escapeHtml(loc('berlin-monument-bw'))}" />
          </div>
          <div class="exif-line">${escapeHtml(c.themesCurated.plateCaption + exif('berlin-monument-bw'))}</div>
          <div class="token-box">
            <div class="token-box__title">${escapeHtml(c.themesCurated.customHeading)}</div>
            ${c.themesCurated.customSpecs
              .map(
                (s) => `<div class="token-row">
                  <span class="token-row__k">${escapeHtml(s.key)}</span>
                  <span class="token-row__v">${escapeHtml(s.val)}</span>
                </div>`,
              )
              .join('')}
          </div>
        </div>
        <div class="presets-grid">
          ${c.themesCurated.presets
            .map(
              (p) => `<div class="preset-shot">
                <div class="preset-shot__img">
                  <img src="${escapeHtml(p.file)}" alt="${escapeHtml(p.name)}" />
                </div>
                <div class="caption-bar">
                  <span class="caption-bar__title">${escapeHtml(p.name)}</span>
                  <span>${escapeHtml(p.meta)}</span>
                </div>
              </div>`,
            )
            .join('')}
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 8)}
  </section>

  <!-- PAGE 09: 04 FULLSCREEN LIGHTBOX & EXIF (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.lightbox.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 3.5mm;">
        <h2 class="page-title">${escapeHtml(c.lightbox.title)}</h2>
        <p class="page-lead">${escapeHtml(c.lightbox.lead)}</p>
      </div>
      <div class="lightbox-stage">
        <div class="lightbox-stage__img">
          <img src="/screenshots/lightbox-exif.png" alt="Fullscreen Lightbox with EXIF" />
        </div>
        <div class="caption-bar">
          <span><span class="caption-bar__idx">04</span>${escapeHtml(c.lightbox.figureLabel)}</span>
          <span>${escapeHtml(c.lightbox.figureTag)}</span>
        </div>
      </div>
      <div class="pillars-4" style="margin-top: auto;">
        ${c.lightbox.callouts
          .map(
            (x) => `<div class="pillar">
              <div class="pillar__head"><span class="pillar__num">${escapeHtml(x.num)}</span>${escapeHtml(x.title)}</div>
              <p class="pillar__body">${escapeHtml(x.body)}</p>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 9)}
  </section>

  <!-- PAGE 10: 05 JOURNAL & PHOTO ESSAYS (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.journal.kicker)}
    <div class="page-body">
      <div class="journal-split">
        <div class="journal-left">
          <h2 class="page-title">${escapeHtml(c.journal.title)}</h2>
          <p class="page-lead" style="margin-top: 2.8mm;">${escapeHtml(c.journal.lead)}</p>
          <ul class="bullet-list">
            ${c.journal.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
          <div class="journal-left__thumb">
            <div class="frame">
              <img src="/screenshots/journal-index.png" alt="Journal Index" />
            </div>
            <div class="caption-bar" style="border-left: 0.75px solid var(--rule); border-right: 0.75px solid var(--rule); border-bottom: 0.75px solid var(--rule);">
              <span>${escapeHtml(c.journal.indexCaption)}</span>
            </div>
          </div>
        </div>
        <div class="journal-right">
          <div class="frame">
            <img src="/screenshots/journal-entry.png" alt="Journal Essay Entry" />
          </div>
          <div class="caption-bar" style="border-left: 0.75px solid var(--rule); border-right: 0.75px solid var(--rule); border-bottom: 0.75px solid var(--rule);">
            <span><span class="caption-bar__idx">05</span>${escapeHtml(c.journal.entryCaption)}</span>
            <span>/JOURNAL/[SLUG]</span>
          </div>
          <div class="journal-blocks-3">
            ${c.journal.blocks
              .map(
                (b) => `<div class="pillar">
                  <div class="pillar__head"><span class="pillar__num">${escapeHtml(b.num)}</span>${escapeHtml(b.title)}</div>
                  <p class="pillar__body">${escapeHtml(b.desc)}</p>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 10)}
  </section>

  <!-- PAGE 11: 05 JOURNAL STUDIO (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.journalStudio.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 1.5mm;">
        <h2 class="page-title">${escapeHtml(c.journalStudio.title)}</h2>
        <p class="page-lead">${escapeHtml(c.journalStudio.lead)}</p>
      </div>
      <div class="studio-shots">
        <div class="studio-shot">
          <div class="studio-shot__img">
            <img src="/screenshots/journal-lighttable.png" alt="Journal Lighttable Auto-Compose" />
          </div>
          <div class="caption-bar">
            <span><span class="caption-bar__idx">A</span>${escapeHtml(c.journalStudio.leftCaption)}</span>
          </div>
        </div>
        <div class="studio-shot">
          <div class="studio-shot__img">
            <img src="/screenshots/admin-journal-studio.png" alt="Journal Studio Split-Screen Editor" />
          </div>
          <div class="caption-bar">
            <span><span class="caption-bar__idx">B</span>${escapeHtml(c.journalStudio.rightCaption)}</span>
          </div>
        </div>
      </div>
      <div class="workflows-5">
        ${c.journalStudio.workflows
          .map(
            (w) => `<div class="wf-item">
              <div class="wf-item__head"><span class="wf-item__num">${escapeHtml(w.num)}</span>${escapeHtml(w.title)}</div>
              <div class="wf-item__desc">${escapeHtml(w.desc)}</div>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 11)}
  </section>

  <!-- PAGE 12: 06 CLIENT PROOFING & ORIGINALS DELIVERY (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.proofing.kicker)}
    <div class="page-body">
      <div class="proofing-top">
        <div>
          <h2 class="page-title">${escapeHtml(c.proofing.title)}</h2>
          <p class="page-lead" style="margin-top: 2.2mm;">${escapeHtml(c.proofing.lead)}</p>
          <ul class="bullet-list">
            ${c.proofing.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        </div>
        <div class="proof-plate">
          <div class="proof-plate__img">
            <img src="${escapeHtml(src('hamburg-alster'))}" alt="${escapeHtml(loc('hamburg-alster'))}" />
            <div class="proof-badge"><span>♥</span> ${escapeHtml(c.proofing.sampleBadge.replace('♥ ', ''))}</div>
          </div>
          <div class="caption-bar">
            <span>${escapeHtml(c.proofing.sampleMeta + loc('hamburg-alster'))}</span>
            <span>IPHONE 16 PRO · 15.7MM ƒ/2.8 · ISO 50</span>
          </div>
        </div>
      </div>
      <div class="proofing-diagram">
        <div class="proofing-diagram__img">
          <img src="/assets/workflow-client-proofing.png" alt="Client proofing workflow" />
        </div>
        <div class="caption-bar" style="background: #141414; color: #9c9c96; border-top-color: rgba(255,255,255,0.12);">
          <span><span class="caption-bar__idx">06</span>${escapeHtml(c.proofing.workflowLabel)}</span>
          <span>${escapeHtml(c.proofing.workflowTag)}</span>
        </div>
      </div>
      <div class="highlights-3">
        ${c.proofing.highlights.map((h) => `<div class="hl-pill">${escapeHtml(h)}</div>`).join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 12)}
  </section>

  <!-- PAGE 13: 07 ADMIN STUDIO — VISUAL CONTROL (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.admin.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 1.5mm;">
        <h2 class="page-title">${escapeHtml(c.admin.title)}</h2>
        <p class="page-lead">${escapeHtml(c.admin.lead)}</p>
      </div>
      <div class="admin-split">
        <div class="admin-left">
          <div class="frame">
            <img src="/screenshots/admin-page-builder.png" alt="Admin Page Builder" />
          </div>
          <div class="caption-bar">
            <span><span class="caption-bar__idx">A</span>${escapeHtml(c.admin.builderCaption)}</span>
            <span>/ADMIN</span>
          </div>
          <div class="admin-notes-2">
            ${c.admin.footerNotes
              .map(
                (n) => `<div class="pillar">
                  <div class="pillar__head"><span class="pillar__num">${escapeHtml(n.num)}</span>${escapeHtml(n.title)}</div>
                  <p class="pillar__body">${escapeHtml(n.desc)}</p>
                </div>`,
              )
              .join('')}
          </div>
        </div>
        <div class="admin-right">
          <div class="frame">
            <img src="/screenshots/admin-settings.png" alt="Admin Settings Editor" />
          </div>
          <div class="caption-bar">
            <span><span class="caption-bar__idx">B</span>${escapeHtml(c.admin.settingsCaption)}</span>
          </div>
          <div class="cap-list">
            ${c.admin.capabilities
              .map(
                (cap) => `<div class="cap-row">
                  <div class="cap-row__head"><span class="cap-row__num">${escapeHtml(cap.num)}</span>${escapeHtml(cap.title)}</div>
                  <div class="cap-row__desc">${escapeHtml(cap.desc)}</div>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 13)}
  </section>

  <!-- PAGE 14: 07 COLLECTIONS, ABOUT & WORLD MAP (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.collectionsMap.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 1mm;">
        <h2 class="page-title">${escapeHtml(c.collectionsMap.title)}</h2>
        <p class="page-lead">${escapeHtml(c.collectionsMap.lead)}</p>
      </div>
      <div class="colmap-split">
        <div class="colmap-left">
          <div class="frame">
            <img src="/screenshots/page-collection.png" alt="Collection Subpage" />
          </div>
          <div class="caption-bar" style="border-left: 0.75px solid var(--rule); border-right: 0.75px solid var(--rule); border-bottom: 0.75px solid var(--rule);">
            <span><span class="caption-bar__idx">01</span>${escapeHtml(c.collectionsMap.collectionCaption)}</span>
          </div>
        </div>
        <div class="colmap-right">
          <div class="colmap-right__card">
            <div class="colmap-right__img">
              <img src="/screenshots/page-about.png" alt="About page" />
            </div>
            <div class="caption-bar">
              <span><span class="caption-bar__idx">02</span>${escapeHtml(c.collectionsMap.aboutCaption)}</span>
            </div>
          </div>
          <div class="colmap-right__card">
            <div class="colmap-right__img">
              <img src="/screenshots/page-map.png" alt="World Map page" />
            </div>
            <div class="caption-bar">
              <span><span class="caption-bar__idx">03</span>${escapeHtml(c.collectionsMap.mapCaption)}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="badges-4">
        ${c.collectionsMap.footerBadges
          .map(
            (b) => `<div class="badge-cell">
              <div class="badge-cell__title">${escapeHtml(b.label)}</div>
              <div class="badge-cell__desc">${escapeHtml(b.desc)}</div>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 14)}
  </section>

  <!-- PAGE 15: 08 QUICK START & TECHNICAL SPEC SHEET (LIGHT) -->
  <section class="sheet">
    ${renderChromeHead(c.runningBrand, c.quickstart.kicker)}
    <div class="page-body">
      <div class="head-block" style="margin-bottom: 1.5mm;">
        <h2 class="page-title">${escapeHtml(c.quickstart.title)}</h2>
        <p class="page-lead">${escapeHtml(c.quickstart.lead)}</p>
      </div>
      <div class="quick-split">
        <div>
          <div class="code-card">
            <div class="code-card__head"><span class="dot"></span>${escapeHtml(c.quickstart.composeLabel)}</div>
            <pre><span class="code-kw">services:</span>
  <span class="code-kw">lightbox:</span>
    image: <span class="code-val">ghcr.io/phareworks/immich-folio:latest</span>
    container_name: <span class="code-val">immich-folio</span>
    restart: <span class="code-val">unless-stopped</span>
    ports:
      - <span class="code-val">'7211:7211'</span>
    volumes:
      - <span class="code-val">./content:/app/content</span></pre>
          </div>
          <div class="steps-3">
            ${c.quickstart.steps
              .map(
                (s) => `<div class="step-row">
                  <span class="step-row__num">${escapeHtml(s.num)}</span>
                  <div>
                    <div class="step-row__title">${escapeHtml(s.title)}</div>
                    <div class="step-row__body">${escapeHtml(s.body)}</div>
                  </div>
                </div>`,
              )
              .join('')}
          </div>
        </div>
        <div class="spec-sheet">
          <div class="spec-sheet__head">${escapeHtml(c.quickstart.specHeading)}</div>
          <div class="spec-table">
            ${c.quickstart.specs
              .map(
                (sp) => `<div class="spec-row">
                  <span class="spec-row__k">${escapeHtml(sp.label)}</span>
                  <span class="spec-row__v">${escapeHtml(sp.value)}</span>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
    ${renderChromeFoot(c.editionLabel, 15)}
  </section>

  <!-- PAGE 16: BACKCOVER & COLOPHON (DARK) -->
  <section class="sheet sheet--dark">
    ${renderChromeHead(c.runningBrand, c.colophon.kicker)}
    <div class="page-body">
      <div class="colophon-wrap">
        <div class="colophon-plate">
          <div class="frame">
            <img src="${escapeHtml(src('waren-benches-bw'))}" alt="${escapeHtml(loc('waren-benches-bw'))}" />
          </div>
          <div class="exif-line" style="text-align: center;">${escapeHtml(c.colophon.plateLabel + exif('waren-benches-bw'))}</div>
        </div>
        <div class="colophon-statement">${escapeHtml(c.colophon.statement)}</div>
        <div class="colophon-grid">
          ${c.colophon.meta
            .map(
              (m) => `<div>
                <div class="colophon-cell__k">${escapeHtml(m.label)}</div>
                <div class="colophon-cell__v">${
                  m.href
                    ? `<a href="${escapeHtml(m.href)}">${escapeHtml(m.value)}</a>`
                    : escapeHtml(m.value)
                }</div>
              </div>`,
            )
            .join('')}
        </div>
        <div class="colophon-foot">
          <span><span class="dot" style="margin-right: 6px;"></span>${escapeHtml(c.colophon.footerNote)}</span>
          <span class="chrome-page"><strong>16</strong> / 16</span>
        </div>
      </div>
    </div>
  </section>

</body>
</html>`;
}
