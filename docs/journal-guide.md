# Journal Workflow Guide — Multiple Ways to Craft a Story

Whether you want a complete photo story generated from an Immich album in 30 seconds or prefer composing every paragraph and photograph by hand, Immich Folio gives you **five distinct workflows** that all read and write the exact same `content/journal/<slug>.md` format.

> [!NOTE]
> Looking for the full Markdown, frontmatter, and block syntax reference? See **[Journal & Photo Essays](journal.md)**.

<p align="center">
  <img src="assets/journal-five-paths.png" width="100%" alt="Five ways to build an Immich Folio journal story — Lighttable Auto-Compose, Live ::album, 8 Curated Templates, Studio Canvas & Filmstrip, and Plain Markdown — all writing to portable content/journal/<slug>.md files" />
</p>
<p align="center"><em>Five authoring paths into one portable format: switch between visual tools and plain Markdown at any time.</em></p>

## Choose Your Workflow

| Workflow                                                                                                    | Best when you want to…                                     | Time to first draft | Syncs with Immich edits?                            |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------- | --------------------------------------------------- |
| **[1. From an Immich Album (Lighttable & Auto-Compose)](#1-from-an-immich-album-lighttable--auto-compose)** | Turn an existing shoot or trip into a paced story fast     | ~30 seconds         | Copies curated photo blocks (editable individually) |
| **[2. Live Album Story (`::album`)](#2-live-album-story-album-with-layout-smart)**                          | Keep a story linked to a growing album dynamically         | ~15 seconds         | Yes — new Immich photos expand automatically        |
| **[3. Curated Starter Templates](#3-curated-starter-templates)**                                            | Follow a proven editorial structure (wedding, hike, trip…) | ~1 minute           | No — fill image slots as you write                  |
| **[4. Studio Canvas, Filmstrip & Snap](#4-craft-in-the-editorial-studio-canvas-filmstrip--snap)**           | Compose visually block-by-block with drag & drop           | At your own pace    | Yes — live Immich library & CLIP search             |
| **[5. Plain Markdown & Git](#5-plain-markdown--git)**                                                       | Write in VS Code, Obsidian, or automate via scripts        | Instant             | Compatible 1:1 with Studio & `::album`              |

---

## 1. From an Immich Album (Lighttable & Auto-Compose)

Turn a finished Immich album into a structured first draft with **zero AI/LLM calls** — everything runs deterministically in your browser from EXIF metadata, timestamps, favorites, and orientation ratios.

**Two ways to start:**

1. In **Admin → Journal → New Journal Entry**, switch to the **Albums** tab and pick an album.
2. Or directly from **Admin → Pages**: open any album drawer and click **Create Journal from this album**.

**Step inside the Lighttable:**

- Filter large albums cleanly with **Favorites only**, **Filter by Day**, or filename/caption search — or select the **Top 20** scored highlights in one click.
- Toggle what Auto-Compose builds for you:
  - **Cover selection** scored from resolution, favorites, and orientation.
  - **Orientation-aware photo rhythm** (wide anchors for landscapes, automatic pairs for portraits, and justified grids).
  - **Chapters** grouped automatically by day or city/country.
  - **EXIF Facts (`::facts`)** summarizing dates, locations, camera/lens gear, route distance, and photo count.
  - **Privacy-respecting Map (`::map`)** respecting each photo's configured location precision.

<p align="center">
  <img src="screenshots/journal-lighttable.png" width="98%" alt="The Album Lighttable modal filtering photos with favorites, day selector, search, and Auto-Compose toggles for rhythm, chapters, EXIF facts, and route map" />
</p>
<p align="center"><em>The Lighttable filters large albums by day, favorites, or search — and lets Auto-Compose pace the opening draft.</em></p>

> [!TIP]
> You can remix the visual pacing at any time inside the editor using **Rhythm** (**Editorial**, **Magazine Mix**, or **Cinema (Fullbleed)**) — and press `⌘/Ctrl+Z` if you prefer the previous pacing.

---

## 2. Live Album Story (`::album` with `layout: smart`)

Instead of copying individual photo blocks, embed a live slice of an Immich album using `::album`:

```markdown
::album 371336b4-eb59-409c-b24e-a613f81ede5a
layout: smart
count: 16
caption: Highlights from the Kyoto morning walk
```

Available layouts on `::album`:

- **`smart`** — expands dynamically using Immich Folio's editorial rhythm (pairing portrait shots and featuring landscape anchors based on each photo's live aspect ratio).
- **`grid`** — rows of three (`photo-grid`).
- **`pairs`** — rows of two (`photo-pair`).
- **`wide`** — one full-column wide photo per row.

You can also set `skip:` and `count:` so two separate `::album` blocks split one album across two chapters, with prose in between.

---

## 3. Curated Starter Templates

Open **Admin → Journal → New Journal Entry → Templates** to start either **Blank** or from **8 story blueprints** tailored to photography genres:

- **Wedding** · **Hiking / Outdoor** · **Travel** · **Birthday / Family**
- **Portrait Session** · **Behind the Scenes** · **Pets** · **New Series**

Each template pre-populates realistic structure (headings, `::facts`, `::map`, photo pairs, grids, and quote prompts) with visual layout badges so you can pick the closest rhythm before swapping in your photos.

<p align="center">
  <img src="screenshots/journal-create-templates.png" width="98%" alt="Create New Journal Entry modal showing the Templates tab with monochrome visual thumbnails and block badges alongside the Albums tab" />
</p>
<p align="center"><em>Starter templates with editorial visual previews and block structure badges alongside the Immich Albums tab.</em></p>

---

## 4. Craft in the Editorial Studio (Canvas, Filmstrip & Snap)

Once inside the editor, work in a quiet single-column canvas without sidebar clutter — and toggle the right-hand workspace between three modes:

| Panel mode    | Shortcut         | Best for                                                                           |
| ------------- | ---------------- | ---------------------------------------------------------------------------------- |
| **Focus**     | —                | Distraction-free writing and pacing on the editorial canvas                        |
| **Filmstrip** | `⌘/Ctrl+Shift+F` | Browsing **Albums**, **Favorites**, and **All Photos** side-by-side while building |
| **Preview**   | `⌘/Ctrl+Shift+P` | Live split-pane preview with exact aspect ratios and route pins                    |

<p align="center">
  <img src="assets/journal-studio-modes.png" width="100%" alt="Three Studio workspace modes: single-column Focus mode, Filmstrip tray with Immich library and CLIP search, and Live Reader Preview with exact aspect ratios and map pins" />
</p>
<p align="center"><em>Three studio lenses on one quiet canvas: switch anytime with the topbar segmented control or keyboard shortcuts.</em></p>

**Flow builders inside the Studio:**

- **Inline `+` Insert Slots & `/` Slash Menu:** Click any `+` divider between blocks or type `/` inside a paragraph (`/photo`, `/heading`, `/quote`, `/facts`, `/album`, `/map`) and press `Enter`.
- **Unified Photo Picker:** Pick 1 photo → single photo block; pick 2 photos → `photo-pair`; pick 3+ → `photo-grid`.
- **Filmstrip Drag-and-Drop & Magnetic Snap:** Drag thumbnails directly from the Filmstrip into any `+` slot, or drop a photo directly onto an existing photo/pair/grid block to snap it together (`Photo → Pair → Grid`). You can also drag an existing single photo block onto another photo block's snap target to combine them. Filmstrip badges show starred favorites and check off photos already placed in your story.
- **Immich CLIP Smart Search:** Toggle **Smart** in the Filmstrip or Asset Picker search bar to search your library visually (e.g. `"sunset over ocean"`). If Immich CLIP is unavailable, Immich Folio falls back automatically to filename, description, and date (`2024-05`) matching.

<p align="center">
  <img src="screenshots/journal-studio-filmstrip.png" width="98%" alt="Journal Studio in Filmstrip mode: quiet editorial canvas on the left and Immich album Filmstrip tray on the right with green checkmarks for photos already used in the story and favorite star badges" />
</p>
<p align="center"><em>Filmstrip mode (<code>⌘/Ctrl+Shift+F</code>): browse Immich albums, favorites, or CLIP search right beside your canvas — green badges track photos already in the story.</em></p>

<p align="center">
  <img src="assets/journal-magnetic-snap.png" width="100%" alt="Magnetic photo snap diagram showing Photo evolving into Pair and Justified Grid on drop, plus Editorial, Magazine Mix, Cinema Fullbleed, and ::album layout: smart pacing options" />
</p>
<p align="center"><em>Drop one photo onto another to snap into a pair or justified grid, or remix whole chapters with Rhythm Shuffle and <code>layout: smart</code>.</em></p>

- **Per-Photo Micro-Tools & Map Pins:** Hover over any photo to switch widths (**Contained / Wide / Full**), pin as story **Cover**, pull its Immich description into the caption, pair/split neighbors, click directly on the interactive Leaflet map to drop coordinate pins, or fill `::facts` in one click from your story photos' EXIF data.
- **Safety Net:** Multi-step Undo/Redo (`⌘/Ctrl+Z` / `⌘/Ctrl+Shift+Z`), local draft recovery, version-conflict detection, and automatic backups under `content/journal/.backups/`.

<p align="center">
  <img src="screenshots/admin-journal-studio.png" width="98%" alt="Journal Studio in split Preview mode showing EXIF facts, quiet photo blocks, Rhythm menu, Undo/Redo, and live rendered preview on the right" />
</p>
<p align="center"><em>Preview mode (<code>⌘/Ctrl+Shift+P</code>): edit facts, text, and photos on the left while watching the live theme preview update side-by-side.</em></p>

---

## 5. Plain Markdown & Git

Every entry lives in `content/journal/<slug>.md` as readable plain text with YAML frontmatter — no database lock-in.

- Write drafts in **VS Code**, **Obsidian**, or static generators and drop them into `content/journal/`.
- Edit raw Markdown directly inside the Studio via the **Raw Markdown** mode toggle.
- Switch back to **Visual Blocks** at any time; the parser and serializer round-trip all headings, quotes, `::facts`, `::map`, `::album`, and photo blocks seamlessly.

> [!TIP]
> The visual Studio also powers standalone **Content Pages** (`Admin → Pages`) with the same blocks (except `::map`) and a quick **Publish / Unpublish** toggle.

---

## Keyboard Shortcuts

| Shortcut                                    | Action                                    |
| ------------------------------------------- | ----------------------------------------- |
| `/` (start of paragraph)                    | Open block slash command menu             |
| `Enter` (in paragraph)                      | Split into a new block and focus it       |
| `Backspace` (empty text block)              | Remove empty block and return focus above |
| `⌘/Ctrl+B`, `⌘/Ctrl+I`, `⌘/Ctrl+K`          | Bold, italic, or link in text & captions  |
| `⌘/Ctrl+Shift+F`                            | Toggle **Filmstrip** side panel           |
| `⌘/Ctrl+Shift+P`                            | Toggle **Preview** side panel             |
| `⌘/Ctrl+Z` / `⌘/Ctrl+Shift+Z` (or `Ctrl+Y`) | Undo / Redo block & frontmatter changes   |
| `⌘/Ctrl+S`                                  | Save entry (`content/journal/<slug>.md`)  |

---

## Related Guides

- **[Journal & Photo Essays](journal.md)** — complete Markdown, frontmatter, block syntax, draft, and password reference
- **[Admin Panel](admin-panel.md)** — Page Builder, settings, analytics, backups, and diagnostics
- **[Immich Setup](immich-setup.md)** — API key permissions and Immich search/library configuration
