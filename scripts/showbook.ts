import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Browser, chromium } from '@playwright/test';
import { getFontFile, getGoogleCss } from '../lib/fonts.ts';
import { ALL_LANGS, Lang, PERSONAL_PHOTOS } from './showbook/content.ts';
import { renderShowbookHtml } from './showbook/render.ts';
import { renderTeaserHtml } from './showbook/teaser.ts';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const ASSETS_DIR = path.join(DOCS_DIR, 'assets');
const OUT_DIR = path.join(DOCS_DIR, 'showbook');
const CACHE_DIR = path.join(OUT_DIR, '.cache');
const TEASER_OUT_PATH = path.join(ASSETS_DIR, 'showbook-preview.png');

function log(msg: string): void {
  process.stdout.write(`${msg}\n`);
}

function parseLangArg(argv: string[]): Lang[] {
  const flag = argv.find((a) => a.startsWith('--lang='));
  const val = flag ? flag.slice('--lang='.length).toLowerCase() : 'all';
  if (val === 'all') return [...ALL_LANGS];
  const requested = val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (requested.length === 0) {
    throw new Error(`Empty --lang flag. Use one of: ${ALL_LANGS.join(', ')}, or all.`);
  }
  const langs: Lang[] = [];
  for (const r of requested) {
    if (!(ALL_LANGS as readonly string[]).includes(r)) {
      throw new Error(`Unsupported --lang value "${r}". Use ${ALL_LANGS.join(', ')}, or all.`);
    }
    if (!langs.includes(r as Lang)) langs.push(r as Lang);
  }
  return langs;
}

async function readEnvLocal(): Promise<Record<string, string>> {
  const envPath = path.join(ROOT_DIR, '.env.local');
  const out: Record<string, string> = {};
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed
        .slice(eq + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      out[k] = v;
    }
  } catch {
    // .env.local is optional when cache already exists
  }
  return out;
}

async function preparePersonalPhotos(): Promise<Record<string, string>> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const env = await readEnvLocal();
  const immichUrl = (process.env.IMMICH_API_URL || env.IMMICH_API_URL || '').replace(/\/+$/, '');
  const immichKey = process.env.IMMICH_API_KEY || env.IMMICH_API_KEY || '';
  const urls: Record<string, string> = {};

  for (const photo of PERSONAL_PHOTOS) {
    const cacheFile = `${photo.slug}.jpg`;
    const cachePath = path.join(CACHE_DIR, cacheFile);

    let exists = false;
    try {
      const stat = await fs.stat(cachePath);
      exists = stat.size > 0;
    } catch {
      exists = false;
    }

    if (!exists && immichUrl && immichKey) {
      try {
        const res = await fetch(`${immichUrl}/api/assets/${photo.uuid}/thumbnail?size=preview`, {
          headers: { 'x-api-key': immichKey },
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          await fs.writeFile(cachePath, buf);
          exists = true;
          log(`  cached photo ${photo.slug} (${Math.round(buf.length / 1024)} KB)`);
        } else {
          log(`  warn: Immich returned HTTP ${res.status} for ${photo.slug}, using fallback`);
        }
      } catch (err) {
        log(`  warn: failed to fetch ${photo.slug} (${(err as Error).message}), using fallback`);
      }
    }

    urls[photo.key] = exists ? `/cache/${cacheFile}` : photo.fallbackPath;
  }

  return urls;
}

function sha32(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 32);
}

async function buildLocalFontCss(): Promise<string> {
  const rawCss = await getGoogleCss(['Archivo', 'IBM Plex Mono']);
  if (!rawCss) {
    log('  warn: Google Fonts CSS unavailable; falling back to system fonts');
    return '';
  }

  // Keep only latin and latin-ext blocks so German umlauts and Latin-extended glyphs render crisply
  const blocks: string[] = [];
  const blockRe = /\/\*\s*(latin|latin-ext)\s*\*\/\s*(@font-face\s*\{[\s\S]*?\})/g;
  for (const match of rawCss.matchAll(blockRe)) {
    const face = match[2];
    const urlMatch = face.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)\s'"]+)\)/);
    if (!urlMatch) continue;
    const remoteUrl = urlMatch[1];
    const fileName = `${sha32(remoteUrl)}.woff2`;
    const fontBytes = await getFontFile(fileName);
    if (!fontBytes) continue;
    blocks.push(face.replace(remoteUrl, `/fonts/${fileName}`));
  }

  log(`  loaded ${blocks.length} local @font-face rules (Archivo + IBM Plex Mono)`);
  return blocks.join('\n');
}

function contentTypeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.svg':
      return 'image/svg+xml';
    case '.woff2':
      return 'font/woff2';
    default:
      return 'application/octet-stream';
  }
}

function safeResolve(baseDir: string, relPath: string): string | null {
  const cleaned = decodeURIComponent(relPath).replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

async function startAssetServer(
  htmlPages: Partial<Record<Lang, string>>,
  extraPages: { teaserHtml?: string },
): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = reqUrl.pathname;

      if (pathname === '/teaser.html' && extraPages.teaserHtml) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(extraPages.teaserHtml);
        return;
      }

      const match = pathname.match(/^\/([a-z]{2})\.html$/);
      if (match && (ALL_LANGS as readonly string[]).includes(match[1])) {
        const lang = match[1] as Lang;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(htmlPages[lang]);
        return;
      }

      if (pathname.startsWith('/fonts/')) {
        const fontName = pathname.slice('/fonts/'.length);
        const bytes = await getFontFile(fontName);
        if (!bytes) {
          res.writeHead(404);
          res.end('Font not found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'font/woff2',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(Buffer.from(bytes));
        return;
      }

      let target: string | null = null;
      if (pathname.startsWith('/screenshots/')) {
        target = safeResolve(
          path.join(DOCS_DIR, 'screenshots'),
          pathname.slice('/screenshots/'.length),
        );
      } else if (pathname.startsWith('/assets/')) {
        target = safeResolve(path.join(DOCS_DIR, 'assets'), pathname.slice('/assets/'.length));
      } else if (pathname.startsWith('/cache/')) {
        target = safeResolve(CACHE_DIR, pathname.slice('/cache/'.length));
      }

      if (!target) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const data = await fs.readFile(target);
      res.writeHead(200, { 'Content-Type': contentTypeFor(target) });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind local showbook HTTP server');
  }

  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

async function compressPdf(pdfPath: string): Promise<{ before: number; after: number } | null> {
  const before = (await fs.stat(pdfPath)).size;
  const tmpPath = `${pdfPath}.gs-tmp`;

  try {
    await execFileAsync('gs', [
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.5',
      '-dPDFSETTINGS=/ebook',
      '-dColorImageDownsampleType=/Bicubic',
      '-dColorImageResolution=240',
      '-dGrayImageDownsampleType=/Bicubic',
      '-dGrayImageResolution=240',
      '-dAutoFilterColorImages=false',
      '-dColorImageFilter=/DCTEncode',
      '-dJPEGQ=90',
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${tmpPath}`,
      pdfPath,
    ]);

    const afterStat = await fs.stat(tmpPath);
    if (afterStat.size > 0 && afterStat.size < before) {
      await fs.rename(tmpPath, pdfPath);
      return { before, after: afterStat.size };
    }

    await fs.unlink(tmpPath).catch(() => undefined);
    return null;
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => undefined);
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      log('  warn: gs not found on PATH; leaving uncompressed PDF');
      return null;
    }
    throw err;
  }
}

async function renderPdfPageAsDataUrl(
  pdfPath: string,
  pageNum: number,
  tmpDir: string,
): Promise<string> {
  const prefix = path.join(tmpDir, `page-${pageNum}`);
  await execFileAsync('pdftoppm', [
    '-png',
    '-r',
    '180',
    '-f',
    String(pageNum),
    '-l',
    String(pageNum),
    pdfPath,
    prefix,
  ]);

  const files = await fs.readdir(tmpDir);
  const match = files.find((f) => f.startsWith(`page-${pageNum}-`) && f.endsWith('.png'));
  if (!match) {
    throw new Error(`pdftoppm produced no output PNG for page ${pageNum}`);
  }
  const pngBytes = await fs.readFile(path.join(tmpDir, match));
  return `data:image/png;base64,${pngBytes.toString('base64')}`;
}

async function generateTeaserImage(
  browser: Browser,
  baseUrl: string,
  enPdfPath: string,
  fontCss: string,
  extraPages: { teaserHtml?: string },
): Promise<void> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'showbook-teaser-'));
  const page = await browser.newPage({
    viewport: { width: 1600, height: 620 },
    deviceScaleFactor: 1,
  });

  try {
    const [cover, themes, lightbox] = await Promise.all([
      renderPdfPageAsDataUrl(enPdfPath, 1, tmpDir),
      renderPdfPageAsDataUrl(enPdfPath, 7, tmpDir),
      renderPdfPageAsDataUrl(enPdfPath, 9, tmpDir),
    ]);

    extraPages.teaserHtml = renderTeaserHtml(fontCss, { cover, themes, lightbox });
    await page.goto(`${baseUrl}/teaser.html`, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return img.decode().catch(() => undefined);
          return new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        }),
      );
    });

    await fs.mkdir(ASSETS_DIR, { recursive: true });
    await page.screenshot({ path: TEASER_OUT_PATH, type: 'png' });
    const stat = await fs.stat(TEASER_OUT_PATH);
    log(`  wrote teaser ${TEASER_OUT_PATH} (${Math.round(stat.size / 1024)} KB)`);
  } finally {
    await page.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const langs = parseLangArg(argv);
  const skipCompress = argv.includes('--no-compress');
  const explicitTeaser = argv.includes('--teaser');
  const skipTeaser = argv.includes('--no-teaser');
  const shouldBuildTeaser = !skipTeaser && (explicitTeaser || langs.includes('en'));

  log(`Generating Immich Folio Showbook (${langs.join(', ').toUpperCase()})...`);

  await fs.mkdir(OUT_DIR, { recursive: true });
  const photoUrls = await preparePersonalPhotos();
  const fontCss = await buildLocalFontCss();

  const htmlPages: Partial<Record<Lang, string>> = {};
  for (const lang of langs) {
    htmlPages[lang] = renderShowbookHtml(lang, fontCss, photoUrls);
  }

  const extraPages: { teaserHtml?: string } = {};
  const server = await startAssetServer(htmlPages, extraPages);
  const browser = await chromium.launch({ headless: true });

  try {
    for (const lang of langs) {
      const page = await browser.newPage({
        viewport: { width: 1200, height: 900 },
        deviceScaleFactor: 2,
      });

      await page.goto(`${server.baseUrl}/${lang}.html`, { waitUntil: 'networkidle' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        const imgs = Array.from(document.querySelectorAll('img'));
        await Promise.all(
          imgs.map((img) => {
            if (img.complete) return img.decode().catch(() => undefined);
            return new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            });
          }),
        );
      });

      const outPath = path.join(OUT_DIR, `immich-folio-showbook-${lang}.pdf`);
      await page.pdf({
        path: outPath,
        width: '240mm',
        height: '180mm',
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      });

      const rawStat = await fs.stat(outPath);
      if (skipCompress) {
        log(`  wrote ${outPath} (${(rawStat.size / (1024 * 1024)).toFixed(2)} MB)`);
      } else {
        const compressed = await compressPdf(outPath);
        if (compressed) {
          const beforeMb = (compressed.before / (1024 * 1024)).toFixed(2);
          const afterMb = (compressed.after / (1024 * 1024)).toFixed(2);
          log(`  wrote ${outPath} (${beforeMb} MB -> ${afterMb} MB)`);
        } else {
          log(`  wrote ${outPath} (${(rawStat.size / (1024 * 1024)).toFixed(2)} MB)`);
        }
      }
      await page.close();
    }

    if (shouldBuildTeaser) {
      const enPdfPath = path.join(OUT_DIR, 'immich-folio-showbook-en.pdf');
      await generateTeaserImage(browser, server.baseUrl, enPdfPath, fontCss, extraPages);
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((err) => {
  process.stderr.write(`Showbook generation failed: ${(err as Error).stack || String(err)}\n`);
  process.exit(1);
});
