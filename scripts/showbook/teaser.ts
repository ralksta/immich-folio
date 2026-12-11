/**
 * HTML template for the 1600x620 README teaser triptych (`docs/assets/showbook-preview.png`).
 */
export function renderTeaserHtml(
  fontCss: string,
  spreads: { cover: string; themes: string; lightbox: string },
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
${fontCss}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html,
body {
  width: 1600px;
  height: 620px;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 0%, #1c1c1c 0%, #141414 55%, #0e0e0e 100%);
  color: #f4f4f2;
  font-family: 'Archivo', -apple-system, BlinkMacSystemFont, sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: geometricPrecision;
}

.teaser {
  width: 1600px;
  height: 620px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 26px 44px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #e60012;
  flex: none;
}

.dot--sm {
  width: 6px;
  height: 6px;
}

.brand-name {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.18em;
  color: #f4f4f2;
  text-transform: uppercase;
}

.divider {
  width: 1px;
  height: 12px;
  background: rgba(255, 255, 255, 0.18);
}

.mono-meta {
  font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
  font-size: 12px;
  letter-spacing: 0.14em;
  color: #8e8e8e;
  text-transform: uppercase;
}

.mono-meta--right {
  font-size: 11px;
}

.stage {
  flex: 1;
  display: flex;
  align-items: center;
  padding: 26px 44px 18px;
}

.triptych {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 30px;
}

.plate {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.frame {
  width: 100%;
  aspect-ratio: 4 / 3;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow:
    0 22px 48px rgba(0, 0, 0, 0.65),
    0 4px 14px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  background: #121212;
}

.frame--light {
  border-color: rgba(255, 255, 255, 0.18);
}

.frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.caption {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: #9a9a9a;
  text-transform: uppercase;
  white-space: nowrap;
}

.caption .num {
  color: #e60012;
  font-weight: 600;
}

.footbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 44px 22px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.langs {
  font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
  font-size: 11px;
  letter-spacing: 0.16em;
  color: #b8b8b8;
  text-transform: uppercase;
}

.edition {
  display: flex;
  align-items: center;
  gap: 9px;
  font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
  font-size: 11px;
  letter-spacing: 0.16em;
  color: #d4d4d2;
  text-transform: uppercase;
}
</style>
</head>
<body>
  <div class="teaser">
    <header class="topbar">
      <div class="brand">
        <span class="dot"></span>
        <span class="brand-name">IMMICH FOLIO</span>
        <span class="divider"></span>
        <span class="mono-meta">SHOWBOOK · V0.23.0</span>
      </div>
      <div class="mono-meta mono-meta--right">16 PAGES · 4:3 DIGITAL MONOGRAPH · 6 LANGUAGES</div>
    </header>

    <main class="stage">
      <div class="triptych">
        <figure class="plate">
          <div class="frame">
            <img src="${spreads.cover}" alt="Immich Folio Showbook Page 01 Cover" />
          </div>
          <figcaption class="caption"><span class="num">01</span> COVER · STUDIO MODERN</figcaption>
        </figure>

        <figure class="plate">
          <div class="frame frame--light">
            <img src="${spreads.themes}" alt="Immich Folio Showbook Page 07 Fourteen Theme Presets and 3D Album Covers" />
          </div>
          <figcaption class="caption"><span class="num">07</span> 14 THEMES &amp; 3D COVERS</figcaption>
        </figure>

        <figure class="plate">
          <div class="frame">
            <img src="${spreads.lightbox}" alt="Immich Folio Showbook Page 09 Fullscreen Lightbox and EXIF" />
          </div>
          <figcaption class="caption"><span class="num">09</span> LIGHTBOX &amp; FILM-EDGE EXIF</figcaption>
        </figure>
      </div>
    </main>

    <footer class="footbar">
      <div class="langs">EN · DE · FR · ES · IT · NL</div>
      <div class="edition">
        <span class="dot dot--sm"></span>
        <span>FREE PDF EDITION · SELF-HOSTED ON IMMICH</span>
      </div>
    </footer>
  </div>
</body>
</html>`;
}
