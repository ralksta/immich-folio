/**
 * Copies the MapLibre web worker into public/ so it is served same-origin.
 *
 * MapLibre derives the worker URL from `import.meta.url`, which bundlers
 * rewrite into a chunks directory where the sibling worker file does not
 * exist — the map then fails with "Worker failed to load". Setting
 * `maplibregl.setWorkerUrl()` (components/GlobeMap.tsx) to the copied file
 * fixes it while keeping the same-origin rule for library assets (#699):
 * nothing is fetched from a CDN.
 *
 * The destination name is version-less so the request in GlobeMap.tsx cannot
 * drift from the file an `npm update maplibre-gl` produces; the worker is
 * still cache-busted by Next's content hashing of public assets. Runs on
 * postinstall so a plain `npm install` is enough — which is also why the
 * file itself is gitignored rather than committed.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The source path still follows the installed package, so the copy tracks
// whatever version npm put in node_modules.
const src = join(root, 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs');
const outDir = join(root, 'public');
const out = join(outDir, 'maplibre-gl-worker.mjs');

mkdirSync(outDir, { recursive: true });
copyFileSync(src, out);
console.log(`[copy-maplibre-worker] ${out.replace(root, '.')}`);
