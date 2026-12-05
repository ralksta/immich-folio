/**
 * Copies the MapLibre web worker into public/ so it is served same-origin.
 *
 * MapLibre derives the worker URL from `import.meta.url`, which bundlers
 * rewrite into a chunks directory where the sibling worker file does not
 * exist — the map then fails with "Worker failed to load". Setting
 * `maplibregl.workerUrl` (components/GlobeMap.tsx) to the copied file fixes
 * it while keeping the same-origin rule for library assets (#699): nothing
 * is fetched from a CDN.
 *
 * The filename carries the maplibre-gl version for cache busting.
 * Runs on postinstall so a plain `npm install` is enough.
 */import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(
  readFileSync(join(root, 'node_modules', 'maplibre-gl', 'package.json'), 'utf8'),
).version;

const src = join(root, 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs');
const outDir = join(root, 'public');
const out = join(outDir, `maplibre-gl-worker.${version}.mjs`);

mkdirSync(outDir, { recursive: true });
copyFileSync(src, out);
console.log(`[copy-maplibre-worker] ${out.replace(root, '.')}`);
