# Immich Folio

**Turn your Immich albums into a public photography portfolio — without ever exposing your Immich server to the internet.**

<p>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/phareworks/immich-folio" alt="MIT License" /></a>
  <a href="https://github.com/phareworks/immich-folio/releases"><img src="https://img.shields.io/github/v/release/phareworks/immich-folio" alt="Latest release" /></a>
</p>

<p align="center">
  <img src="docs/screenshots/header.png" width="100%" alt="Immich Folio — the public gallery, an album grid, and the admin page builder" />
</p>

A self-hosted portfolio powered by [Immich](https://immich.app). It acts as a **secure reverse proxy** between your visitors and your private Immich instance: your Immich server stays on your local network, completely invisible to the outside world, while your albums are published as a gallery you control.

<p align="center">
  <img src="docs/assets/architecture-reverse-proxy.png" width="100%" alt="How Immich Folio works: visitors reach the public portfolio over the internet while Immich Folio talks to your private Immich server on the local network only" />
</p>

**Latest: v0.23.0** — configurable map tile providers at runtime, fixed local webfont caching across all 12 presets, and a broad UX, accessibility & light-mode polish pass. → [Release notes](https://github.com/phareworks/immich-folio/releases/latest)

## Features

- **Albums as pages** — group Immich albums into subpages, standalone albums and a hero, all defined in `content/gallery.yaml` or built in the admin panel
- **Grids and layouts** — masonry, uniform, showcase, filmstrip, editorial flow and justified rows, with six hero layouts and per-page overrides
- **Fullscreen lightbox** — keyboard and swipe navigation, EXIF panel, and opt-in zoom to full resolution ([guide](docs/gallery-features.md#photo-zoom))
- **Fourteen theme presets & 3D album covers** — each in dark and light (including _Atelier_ and _Darkroom_), plus six AI-free 3D album cover presentations (Acrylic Block, Acrylic + Stack, Archival Slipcase, Passepartout Fan, Acrylic Scrub, Light-Table Slides) configurable globally or per page ([guide](docs/theming.md))
- **Journal and photo essays** — long-form stories via Lighttable auto-compose, Filmstrip drag & drop, live albums, templates, or Markdown ([workflows](docs/journal-guide.md) · [syntax](docs/journal.md))
- **Client work** — password-protected pages, proofing with favourites, private proofing links and originals as a ZIP
- **Admin panel** — visual page builder, journal studio, settings editor, backups and diagnostics at `/admin` ([guide](docs/admin-panel.md))
- **Private by design** — your Immich URL and API key never reach the browser, asset IDs are encrypted into opaque tokens, and only the albums you list are reachable
- **Six interface languages**, cookieless analytics and dynamic social preview images

<p align="center">
  <img src="docs/screenshots/grid-masonry.png" width="49%" alt="Masonry grid layout" />
  <img src="docs/screenshots/grid-showcase.png" width="49%" alt="Showcase grid layout" />
</p>

<p align="center">
  <img src="docs/screenshots/album-cards-baryt-fan.png" width="49%" alt="Passepartout Fan 3D album covers in Atelier theme" />
  <img src="docs/screenshots/album-cards-slides.png" width="49%" alt="Backlit 6x7 Light-Table Slides 3D album covers in Darkroom theme" />
</p>

→ **[All features, with screenshots](docs/features.md)**

## Showbook

Prefer a curated visual tour you can flip through offline? The **Immich Folio Showbook** is a 16-page, 4:3 digital monograph showcasing the gallery layouts, fourteen theme presets, 3D album cover styles, photo essays, client proofing, and admin studio — available as a ~2 MB PDF in all six supported languages.

<p align="center">
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-en.pdf">
    <img src="docs/assets/showbook-preview.png" width="100%" alt="Immich Folio Showbook — 16-page 4:3 digital monograph preview showing the cover, fourteen theme presets, and fullscreen lightbox" />
  </a>
</p>

<p align="center">
  <strong>Download PDF:</strong>&nbsp;
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-en.pdf">English</a> ·
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-de.pdf">Deutsch</a> ·
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-fr.pdf">Français</a> ·
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-es.pdf">Español</a> ·
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-it.pdf">Italiano</a> ·
  <a href="https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-nl.pdf">Nederlands</a>
</p>

## Quick start

You need an Immich server (3.0 or newer) and Node.js 20+, or just Docker. [Immich setup](docs/immich-setup.md) covers the API key and its permissions.

```bash
git clone https://github.com/phareworks/immich-folio.git
cd immich-folio
npm install
npm run dev
```

Open `http://localhost:3000/install` and let the setup wizard connect you to Immich. It needs a token from the server log, which is printed on first access ([First-run setup](docs/deployment.md#first-run-setup)).

<details>
<summary><strong>Prefer to configure by hand?</strong></summary>

The wizard writes the same files you would write yourself, so the manual route remains fully supported:

```bash
cp .env.local.example .env.local
# Edit .env.local with your Immich server URL and API key

cp content/gallery.yaml.example content/gallery.yaml
# Edit gallery.yaml with your album UUIDs

npm run dev
```

</details>

Something not coming up? `npm run doctor` checks the configuration from the terminal, with no running app and no admin password needed ([Config Doctor](docs/deployment.md#config-doctor)).

### Docker

No checkout needed: every release is published as `ghcr.io/phareworks/immich-folio` (amd64 and arm64). Put this in an empty folder as `docker-compose.yml`:

```yaml
services:
  lightbox:
    image: ghcr.io/phareworks/immich-folio:latest
    container_name: immich-folio
    restart: unless-stopped
    ports:
      - '7211:7211'
    volumes:
      - ./content:/app/content
```

Run `docker compose up -d`, then open `http://localhost:7211/install`; the setup token is in `docker compose logs lightbox`. The `content/` volume must be read-write. See [Deployment](docs/deployment.md#docker-compose) for image tags, updating, building from source, the health check, reverse proxy and CDN mode.

## Documentation

| Guide                                                                                                              | Covers                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [Immich setup](docs/immich-setup.md)                                                                               | Version, API key permissions, full-size images                                           |
| [Deployment](docs/deployment.md)                                                                                   | First-run wizard, environment variables, Docker, reverse proxy, CDN                      |
| [Gallery structure](docs/gallery-config.md)                                                                        | `gallery.yaml`: hero, albums, subpages, per-album options, content pages                 |
| [Site settings](docs/site-settings.md)                                                                             | `settings.yaml`: grid, language, navigation, watermark, SEO, footer, about               |
| [Gallery features](docs/gallery-features.md)                                                                       | Passwords, proofing, photo zoom, original downloads                                      |
| [Security](docs/security.md)                                                                                       | Rate limits, trusted proxies, token revocation                                           |
| [Theming](docs/theming.md)                                                                                         | Presets, colours, fonts, hero styles                                                     |
| [Journal & photo essays](docs/journal.md)                                                                          | File format, blocks, drafts, Journal Studio                                              |
| [Journal workflow guide](docs/journal-guide.md)                                                                    | Five ways to build a story: Lighttable, Filmstrip DnD, Smart albums, templates, Markdown |
| [Admin panel](docs/admin-panel.md)                                                                                 | Page builder, settings, analytics, backups                                               |
| [Features](docs/features.md)                                                                                       | The full feature list with screenshots                                                   |
| [Showbook (PDF)](https://github.com/phareworks/immich-folio/releases/latest/download/immich-folio-showbook-en.pdf) | 16-page visual monograph in English, Deutsch, Français, Español, Italiano & Nederlands   |

Release history is in the [CHANGELOG](CHANGELOG.md) and the [GitHub releases](https://github.com/phareworks/immich-folio/releases). Security fixes ship in normal releases, so running the latest release is the recommended baseline.

## Contributing

Built with Next.js 16, React 19, TypeScript and plain CSS. Maintained by [@phareworks](https://github.com/phareworks); see [CONTRIBUTORS.md](CONTRIBUTORS.md) for everyone who helped. Contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md), and open pull requests against `dev`.

## License

MIT License. Free to use and modify for the Immich community.
