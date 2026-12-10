/**
 * Removes location from original downloads and leaves the rest of the file
 * alone.
 *
 * Downloads are the deliverable, so camera, lens, exposure, copyright/IPTC and
 * the ICC profile have to arrive with the file. GPS coordinates must not: the
 * rest of the site shows city and country at most. This module removes just
 * the location parts of the metadata and leaves the pixels untouched.
 *
 * Like lib/metadataStrip.ts it never moves a byte. Every change overwrites in
 * place, so the length stays the same (Content-Length stays valid) and every
 * absolute offset in the file still points where it did. That matters most for
 * HEIF/AVIF, whose `iloc` box addresses item data by file offset.
 *
 * What is removed:
 *
 *   - EXIF (JPEG APP1, HEIF/AVIF `Exif` item, PNG `eXIf`, WebP `EXIF`,
 *     Photoshop IRB EXIF): the GPSInfo pointer is taken out of its IFD (plus
 *     EXIF, Interop and nested SubIFDs) and the GPS IFD is zeroed along with
 *     every value it points to. The other tags keep their bytes and offsets.
 *   - XMP (JPEG APP1, HEIF/AVIF `mime` item, PNG `iTXt`/`tEXt`, WebP `XMP `,
 *     TIFF tag 700, Photoshop IRB): every property whose name starts with `GPS`
 *     or contains `Latitude` or `Longitude`, in any namespace (`exif:GPS*`,
 *     `Iptc4xmpExt:GPS*`, `drone-dji:GpsLatitude`, or unprefixed under a
 *     default `xmlns="..."` namespace), and every place name below city level
 *     (`Location`, `Sublocation`, `shotLocation`, `LocationName`,
 *     `LocationId`) is overwritten with spaces, element and attribute forms
 *     alike. City, state and country stay.
 *   - PNG (`eXIf`, `iTXt`, `tEXt`, `zTXt`): EXIF and XMP are scrubbed in place
 *     with updated chunk CRCs; compressed or unparseable location/profile
 *     chunks are renamed to `frEe` and zeroed, while `Copyright` and image
 *     chunks stay intact.
 *   - WebP (`EXIF`, `XMP `): EXIF and XMP chunks are scrubbed in place; unknown
 *     vendor chunks are zeroed, while image (`VP8 `, `VP8L`, `VP8X`, `ALPH`,
 *     `ANIM`, `ANMF`) and `ICCP` chunks stay intact.
 *   - IPTC IIM (Photoshop APP13): the sub-location (2:92) is overwritten with
 *     spaces. The rest of the record stays.
 *   - APPn segments not on a short allowlist (JFIF, ICC, MPF, FlashPix,
 *     Adobe, EXIF/XMP, Photoshop, non-C2PA APP11) are zeroed whole: vendor
 *     segments such as GoPro's GPMF carry their own GPS records. So are
 *     extended XMP and C2PA/JUMBF manifests: a manifest can carry an EXIF
 *     assertion with coordinates, and changing any byte breaks its hash
 *     binding anyway.
 *   - APPn segments between the scans of a progressive JPEG, and JPEGs
 *     embedded further down the file (MPF secondary images, EXIF thumbnails),
 *     get the same treatment as the primary image's head.
 *
 * If parsing EXIF or XMP runs into anything unexpected, that whole segment or
 * item is zeroed: losing the camera data is better than keeping the location.
 *
 * JPEG, HEIF/AVIF, PNG and WebP are handled here, MP4 and QuickTime videos
 * and the clip appended to a motion photo by lib/mp4Location.ts (#829), all
 * detected from the bytes rather than a content type. Anything else (TIFF/DNG
 * RAW, WebM, …) passes through unchanged (`passthrough`); download callers
 * block `passthrough` assets when Immich reports GPS coordinates, and the
 * doctor (`checkDownloadMetadata`) names albums that offer such files.
 *
 * Memory: nothing is held longer than needed. A JPEG is held up to its first
 * SOS, a HEIF up to the end of its `meta` box, then the file streams on and
 * only the metadata item ranges are held while they pass. The head is capped
 * at HEAD_CAP; a file whose metadata cannot be found within it is refused, not
 * passed through.
 */

import {
  LEGACY_QUICKTIME_BOXES,
  Mp4LocationScrubber,
  findMp4Start,
  isVideoBrand,
} from './mp4Location';

/** Same ceiling as the image route's MAX_STRIP_BYTES. */
export const HEAD_CAP = 64 * 1024 * 1024;

/** Largest EXIF/XMP item we hold in memory to edit; larger ones are zeroed. */
const MAX_ITEM_BYTES = 16 * 1024 * 1024;

/** How far a JPEG embedded later in the file is held to find its metadata. */
const EMBEDDED_HEAD_CAP = 4 * 1024 * 1024;

// ── Byte helpers ─────────────────────────────────────────────────────────────

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) =>
  ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b: Uint8Array, i: number) =>
  (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const fourcc = (b: Uint8Array, i: number) =>
  String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Update(crc: number, b: Uint8Array, start: number, end: number): number {
  let c = crc >>> 0;
  for (let i = start; i < end; i++) {
    c = CRC32_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  }
  return c >>> 0;
}

function writeU32Be(b: Uint8Array, at: number, v: number): void {
  b[at] = (v >>> 24) & 0xff;
  b[at + 1] = (v >>> 16) & 0xff;
  b[at + 2] = (v >>> 8) & 0xff;
  b[at + 3] = v & 0xff;
}

function startsWith(b: Uint8Array, at: number, text: string): boolean {
  if (at < 0 || at + text.length > b.length) return false;
  for (let k = 0; k < text.length; k++) {
    if (b[at + k] !== text.charCodeAt(k)) return false;
  }
  return true;
}

function zero(b: Uint8Array, start: number, end: number): void {
  const from = Math.max(0, Math.min(start, b.length));
  const to = Math.max(0, Math.min(end, b.length));
  if (to > from) b.fill(0, from, to);
}

/** Thrown by bounds-checked reads; always caught inside this module. */
class Malformed extends Error {}

// ── EXIF / TIFF ──────────────────────────────────────────────────────────────

/** Byte size of one value of each TIFF field type. */
const TIFF_TYPE_SIZE: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  6: 1, // SBYTE
  7: 1, // UNDEFINED
  8: 2, // SSHORT
  9: 4, // SLONG
  10: 8, // SRATIONAL
  11: 4, // FLOAT
  12: 8, // DOUBLE
  13: 4, // IFD
};

const TAG_SUB_IFDS = 0x014a;
const TAG_GPS_IFD = 0x8825;
const TAG_EXIF_IFD = 0x8769;
const TAG_INTEROP_IFD = 0xa005;
const TAG_XMP = 0x02bc;

/**
 * Remove GPS from the TIFF structure in `b[start, end)` (an EXIF block,
 * starting at its `II*\0` / `MM\0*` header). Returns false when the structure
 * is not one we can walk safely; the caller then zeroes the whole block.
 *
 * Every IFD reachable from IFD0 (IFD1, the EXIF and interoperability IFDs) is
 * searched for the GPSInfo pointer, not only IFD0: a reader that finds one in
 * an unusual place still shows it.
 */
export function scrubTiffGps(b: Uint8Array, start: number, end: number): boolean {
  try {
    return scrubTiff(b, start, Math.min(end, b.length));
  } catch {
    return false;
  }
}

function scrubTiff(b: Uint8Array, start: number, end: number): boolean {
  const len = end - start;
  if (start < 0 || len < 8) return false;

  let le: boolean;
  if (b[start] === 0x49 && b[start + 1] === 0x49) le = true;
  else if (b[start] === 0x4d && b[start + 1] === 0x4d) le = false;
  else return false;

  const at = (o: number, n: number) => {
    if (!Number.isInteger(o) || o < 0 || o + n > len) throw new Malformed();
    return start + o;
  };
  const r16 = (o: number) => {
    const p = at(o, 2);
    return le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1];
  };
  const r32 = (o: number) => {
    const p = at(o, 4);
    return le
      ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0
      : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  };
  const w16 = (o: number, v: number) => {
    const p = at(o, 2);
    if (le) [b[p], b[p + 1]] = [v & 0xff, (v >> 8) & 0xff];
    else [b[p], b[p + 1]] = [(v >> 8) & 0xff, v & 0xff];
  };
  const w32 = (o: number, v: number) => {
    const p = at(o, 4);
    const bytes = [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
    if (le) bytes.reverse();
    b.set(bytes, p);
  };
  /** Offset and byte size of an entry's value, inline or out of line. */
  const valueOf = (entry: number): { off: number; size: number } | null => {
    const typeSize = TIFF_TYPE_SIZE[r16(entry + 2)];
    if (!typeSize) return null;
    const size = typeSize * r32(entry + 4);
    const off = size <= 4 ? entry + 8 : r32(entry + 8);
    at(off, size);
    return { off, size };
  };

  if (r16(2) !== 42) return false; // BigTIFF (43) and anything else: not ours

  const queue = [r32(4)];
  const seen = new Set<number>();
  const gpsIfds: number[] = [];

  while (queue.length) {
    const ifd = queue.shift() as number;
    if (ifd === 0 || seen.has(ifd)) continue;
    if (seen.size >= 32) return false; // a real file has five at most
    seen.add(ifd);

    let count = r16(ifd);
    const tableEnd = ifd + 2 + count * 12;
    const next = r32(tableEnd);

    for (let i = 0; i < count;) {
      const entry = ifd + 2 + i * 12;
      const tag = r16(entry);
      if (tag === TAG_GPS_IFD) {
        gpsIfds.push(r32(entry + 8));
        // Pull the following entries up over this one. Their values are
        // addressed by absolute offset, so nothing else has to move.
        b.copyWithin(at(entry, 12), at(entry + 12, 0), at(ifd + 2 + count * 12, 0));
        count--;
        continue; // the next entry now sits at index i
      }
      if (tag === TAG_EXIF_IFD || tag === TAG_INTEROP_IFD) queue.push(r32(entry + 8));
      if (tag === TAG_SUB_IFDS) {
        const subType = r16(entry + 2);
        const subCount = r32(entry + 4);
        if ((subType !== 4 && subType !== 13) || subCount > 32) return false;
        if (subCount === 1) {
          queue.push(r32(entry + 8));
        } else if (subCount > 1) {
          const arrOff = r32(entry + 8);
          at(arrOff, subCount * 4);
          for (let k = 0; k < subCount; k++) queue.push(r32(arrOff + k * 4));
        }
      }
      if (tag === TAG_XMP) {
        const value = valueOf(entry);
        if (!value) return false;
        const from = start + value.off;
        if (!scrubXmpLocation(b, from, from + value.size)) zero(b, from, from + value.size);
      }
      i++;
    }

    const removed = (tableEnd - (ifd + 2 + count * 12)) / 12;
    if (removed > 0) {
      w16(ifd, count);
      const newEnd = ifd + 2 + count * 12;
      w32(newEnd, next);
      zero(b, at(newEnd + 4, 0), at(tableEnd + 4, 0));
    }
    if (next) queue.push(next);
  }

  for (const gps of gpsIfds) {
    if (gps === 0) continue;
    const count = r16(gps);
    const tableEnd = gps + 2 + count * 12;
    at(gps, tableEnd - gps + 4);
    for (let i = 0; i < count; i++) {
      const value = valueOf(gps + 2 + i * 12);
      if (!value) return false; // unknown type: its data cannot be located
      if (value.size > 4) zero(b, start + value.off, start + value.off + value.size);
    }
    zero(b, start + gps, start + tableEnd + 4);
  }
  return true;
}

// ── XMP ──────────────────────────────────────────────────────────────────────

/**
 * Place names below city level. The site shows city and country at most, so
 * `Iptc4xmpCore:Location`, `Iptc4xmpExt:Sublocation`, `xmpDM:shotLocation` and
 * the name/ID of a location structure go; City, ProvinceState, CountryName and
 * CountryCode stay.
 */
const PLACE_NAMES = new Set([
  'location',
  'sublocation',
  'shotlocation',
  'locationname',
  'locationid',
]);

/** A property that pins down a place more precisely than city/country. */
function isLocationName(local: string): boolean {
  return (
    /^gps/i.test(local) || /latitude|longitude/i.test(local) || PLACE_NAMES.has(local.toLowerCase())
  );
}

const NAME = '[A-Za-z_][\\w.\\-]*';
/**
 * A prefixed name must start where no name character precedes it. Without
 * this anchor `matchAll` retries at every character of a long name run, which
 * is quadratic in the length of the packet.
 */
const QNAME_START = '(?<![\\w.:\\-])';
/** Start tag, prefix optional: `<exif:GPSLatitude`, `<GPSLatitude`. */
const START_TAG = new RegExp(`<(?:(${NAME}):)?(${NAME})(?=[\\s/>])`, 'g');
/** Any prefixed name, for the final check. */
const QNAME = new RegExp(`${QNAME_START}(${NAME}):(${NAME})`, 'g');

function isNameStart(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
}

function isNameChar(code: number): boolean {
  return (
    isNameStart(code) ||
    (code >= 48 && code <= 57) ||
    code === 46 ||
    code === 45 ||
    code === 58
  );
}

/**
 * Scan attributes inside a single start tag (`s[attrStart, tagEnd)`),
 * collecting ranges of both prefixed (`exif:GPSLatitude="..."`) and unprefixed
 * (`GPSLatitude="..."`) location attributes. Returns false if attribute syntax
 * is malformed.
 */
function scanTagLocationAttributes(
  s: string,
  attrStart: number,
  tagEnd: number,
  blanks: Array<[number, number]>,
): boolean {
  const attrLimit = s[tagEnd - 2] === '/' ? tagEnd - 2 : tagEnd - 1;
  let i = attrStart;
  while (i < attrLimit) {
    while (i < attrLimit && /\s/.test(s[i])) i++;
    if (i >= attrLimit) break;
    const nameStart = i;
    if (!isNameStart(s.charCodeAt(i))) return false;
    i++;
    while (i < attrLimit && isNameChar(s.charCodeAt(i))) i++;
    const rawName = s.slice(nameStart, i);
    const colon = rawName.indexOf(':');
    const prefix = colon >= 0 ? rawName.slice(0, colon) : '';
    const local = colon >= 0 ? rawName.slice(colon + 1) : rawName;
    if (!local || local.includes(':') || !isNameStart(local.charCodeAt(0))) return false;

    while (i < attrLimit && /\s/.test(s[i])) i++;
    if (i >= attrLimit || s[i] !== '=') return false;
    i++;
    while (i < attrLimit && /\s/.test(s[i])) i++;
    if (i >= attrLimit) return false;
    const quote = s[i];
    if (quote !== '"' && quote !== "'") return false;
    i++;
    const closeQuote = s.indexOf(quote, i);
    if (closeQuote < 0 || closeQuote >= attrLimit) return false;
    i = closeQuote + 1;

    if (rawName !== 'xmlns' && prefix !== 'xmlns' && isLocationName(local)) {
      blanks.push([nameStart, i]);
    }
  }
  return true;
}

/** Index just past the `>` closing the tag whose name ends at `from`, or -1. */
function endOfTag(s: string, from: number): number {
  let quote = '';
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '<') return -1;
    else if (c === '>') return i + 1;
  }
  return -1;
}

/** Index just past the end tag matching an element opened before `from`, or -1. */
function endOfElement(s: string, qname: string, from: number): number {
  const re = new RegExp(`<(/?)${qname.replace(/[.\\-]/g, '\\$&')}(?=[\\s/>])`, 'g');
  re.lastIndex = from;
  let depth = 1;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const tagEnd = endOfTag(s, m.index + m[0].length);
    if (tagEnd < 0) return -1;
    if (m[1] === '/') {
      if (--depth === 0) return tagEnd;
    } else if (s[tagEnd - 2] !== '/') {
      depth++;
    }
    re.lastIndex = tagEnd;
  }
  return -1;
}

/**
 * Overwrite every location property in the XMP packet at `b[start, end)` with
 * spaces. Returns false when that cannot be done with confidence (not UTF-8,
 * an unclosed element, a location name left over afterwards); the caller then
 * zeroes the whole packet.
 */
export function scrubXmpLocation(b: Uint8Array, start: number, end: number): boolean {
  end = Math.min(end, b.length);
  if (start < 0 || start > end) return false;
  // Trailing NUL padding is common; a NUL anywhere else means UTF-16/32,
  // which the byte-wise matching below cannot read.
  let contentEnd = end;
  while (contentEnd > start && b[contentEnd - 1] === 0) contentEnd--;
  if (b.subarray(start, contentEnd).includes(0)) return false;

  // latin1 maps every byte to exactly one character, so string indices are
  // byte offsets. Multi-byte UTF-8 only ever appears inside values.
  const s = Buffer.from(b.buffer, b.byteOffset + start, contentEnd - start).toString('latin1');
  const blanks: Array<[number, number]> = [];

  // Start tags inside an element already blanked (or inside attributes of an
  // already-scanned start tag) are skipped: the outer range covers them, and
  // walking each nested one again would be quadratic in nesting depth.
  let tagScanUntil = 0;
  for (const m of s.matchAll(START_TAG)) {
    const [, prefix, local] = m;
    if (m.index < tagScanUntil) continue;
    const tagEnd = endOfTag(s, m.index + m[0].length);
    if (tagEnd < 0) return false;
    if (prefix !== 'xmlns' && isLocationName(local)) {
      if (s[tagEnd - 2] === '/') {
        blanks.push([m.index, tagEnd]);
        tagScanUntil = tagEnd;
        continue;
      }
      const close = endOfElement(s, prefix ? `${prefix}:${local}` : local, tagEnd);
      if (close < 0) return false;
      blanks.push([m.index, close]);
      tagScanUntil = close;
      continue;
    }
    if (!scanTagLocationAttributes(s, m.index + m[0].length, tagEnd, blanks)) return false;
    tagScanUntil = tagEnd;
  }

  for (const [from, to] of blanks) b.fill(0x20, start + from, start + to);

  const after = blanks.length
    ? Buffer.from(b.buffer, b.byteOffset + start, contentEnd - start).toString('latin1')
    : s;
  for (const m of after.matchAll(QNAME)) {
    if (m[1] !== 'xmlns' && isLocationName(m[2])) return false;
  }
  let verifyUntil = 0;
  for (const m of after.matchAll(START_TAG)) {
    if (m.index < verifyUntil) continue;
    if (!m[1] && isLocationName(m[2])) return false;
    const tagEnd = endOfTag(after, m.index + m[0].length);
    if (tagEnd < 0) return false;
    const leftover: Array<[number, number]> = [];
    if (!scanTagLocationAttributes(after, m.index + m[0].length, tagEnd, leftover)) return false;
    if (leftover.length > 0) return false;
    verifyUntil = tagEnd;
  }
  return true;
}

// ── IPTC IIM ─────────────────────────────────────────────────────────────────

/**
 * IIM carries no coordinates, but dataset 2:92 (Sub-location) names the place
 * below city level. Its value is overwritten with spaces; the record keeps its
 * length, so every following dataset stays where it is. City (2:90), state
 * (2:95) and country (2:100/2:101) stay.
 */
function scrubIim(b: Uint8Array, start: number, end: number): void {
  let p = start;
  while (p + 5 <= end && b[p] === 0x1c) {
    const record = b[p + 1];
    const dataset = b[p + 2];
    let length = u16be(b, p + 3);
    let value = p + 5;
    if (length & 0x8000) {
      const n = length & 0x7fff; // extended dataset: n bytes of length follow
      if (n > 4 || value + n > end) break;
      length = readUint(b, value, n, end);
      value += n;
    }
    if (value + length > end) break;
    if (record === 2 && dataset === 92) b.fill(0x20, value, value + length);
    p = value + length;
  }
  // A layout we could not follow to the end: if a sub-location might be in
  // the rest, the rest goes.
  for (let i = p; i + 3 <= end; i++) {
    if (b[i] === 0x1c && b[i + 1] === 0x02 && b[i + 2] === 92) {
      zero(b, p, end);
      return;
    }
  }
}

// ── Photoshop IRB (JPEG APP13) ───────────────────────────────────────────────

const PHOTOSHOP_HEADER = 'Photoshop 3.0\0';

/**
 * APP13 keeps its IPTC record (IIM has no coordinates), minus the
 * sub-location. It can also carry an EXIF block (resources 0x0422/0x0423) or
 * XMP (0x0424), which are treated like their APP1 counterparts.
 */
function scrubPhotoshop(b: Uint8Array, start: number, end: number): void {
  let p = start;
  if (startsWith(b, p, PHOTOSHOP_HEADER)) p += PHOTOSHOP_HEADER.length;
  while (p + 12 <= end && startsWith(b, p, '8BIM')) {
    const id = u16be(b, p + 4);
    const nameField = (b[p + 6] + 2) & ~1; // Pascal string, padded to even
    const sizeAt = p + 6 + nameField;
    if (sizeAt + 4 > end) break;
    const size = u32be(b, sizeAt);
    const dataStart = sizeAt + 4;
    const dataEnd = Math.min(dataStart + size, end);
    if (id === 0x0404) {
      scrubIim(b, dataStart, dataEnd);
    } else if (id === 0x0422 || id === 0x0423) {
      if (!scrubTiffGps(b, dataStart, dataEnd)) zero(b, dataStart, dataEnd);
    } else if (id === 0x0424) {
      if (!scrubXmpLocation(b, dataStart, dataEnd)) zero(b, dataStart, dataEnd);
    }
    p = dataStart + size + (size & 1);
  }
  // A layout we could not follow to the end (or a continuation segment of an
  // IRB split across several): if an EXIF or XMP resource might be in the
  // rest, it goes.
  for (let i = p; i + 6 <= end; i++) {
    if (
      startsWith(b, i, '8BIM') &&
      b[i + 4] === 0x04 &&
      (b[i + 5] === 0x22 || b[i + 5] === 0x23 || b[i + 5] === 0x24)
    ) {
      zero(b, p, end);
      return;
    }
  }
}

// ── JPEG ─────────────────────────────────────────────────────────────────────

const EXIF_HEADER = 'Exif\0';
const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0';

type HeadWalk = { status: 'more' } | { status: 'done'; end: number } | { status: 'error' };

/**
 * Walk the marker segments of the JPEG whose SOI is at `soi`, up to SOS (or
 * EOI), scrubbing each APPn segment on the way when `scrub` is set. With
 * `scrub` false it only reports whether the head is complete.
 */
function walkJpegHead(b: Uint8Array, soi: number, limit: number, scrub: boolean): HeadWalk {
  let pos = soi + 2;
  for (;;) {
    // Stray NUL padding between segments is skipped, as decoders do, and any
    // number of 0xFF fill bytes may precede a marker.
    while (pos < limit && b[pos] === 0x00) pos++;
    while (pos + 1 < limit && b[pos] === 0xff && b[pos + 1] === 0xff) pos++;
    if (pos + 1 >= limit) return { status: 'more' };
    if (b[pos] !== 0xff) return { status: 'error' };
    const marker = b[pos + 1];

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return { status: 'done', end: pos };
    if (marker === 0xd8 || marker === 0x00) return { status: 'error' };

    if (pos + 4 > limit) return { status: 'more' };
    const len = u16be(b, pos + 2);
    if (len < 2) return { status: 'error' };
    const payload = pos + 4;
    const segmentEnd = pos + 2 + len;
    if (segmentEnd > limit) return { status: 'more' };
    if (scrub) scrubJpegSegment(b, marker, payload, segmentEnd);
    pos = segmentEnd;
  }
}

/**
 * APPn segments that are kept as they are, by marker and payload signature.
 * Vendor segments outside this list (GoPro APP6 GPMF, Kodak APP3 `Meta`, FLIR,
 * …) can carry their own GPS records and are zeroed whole. MPF stays: it
 * indexes the secondary images.
 */
const KEPT_APP_SEGMENTS: Record<number, string[]> = {
  0xe0: ['JFIF\0', 'JFXX\0'],
  0xe2: ['ICC_PROFILE\0', 'MPF\0', 'FPXR\0'],
  0xee: ['Adobe'],
};

/** Scrub one marker segment's payload `b[start, end)`. Non-APPn markers are left alone. */
function scrubJpegSegment(b: Uint8Array, marker: number, start: number, end: number): void {
  if (marker < 0xe0 || marker > 0xef) return;
  if (marker === 0xe1) {
    if (startsWith(b, start, EXIF_HEADER) && end - start >= 6) {
      if (!scrubTiffGps(b, start + 6, end)) zero(b, start, end);
    } else if (startsWith(b, start, XMP_HEADER)) {
      if (!scrubXmpLocation(b, start + XMP_HEADER.length, end)) zero(b, start, end);
    } else {
      // Extended XMP (chunks of a packet we cannot edit piecewise), or an
      // APP1 we cannot vouch for.
      zero(b, start, end);
    }
  } else if (marker === 0xed) {
    scrubPhotoshop(b, start, end);
  } else if (marker === 0xeb) {
    // JUMBF (C2PA): "JP", box instance, sequence number, then the superbox.
    // Other APP11 content (JPEG XT) is image data and stays.
    if (startsWith(b, start, 'JP') && startsWith(b, start + 12, 'jumb')) zero(b, start, end);
  } else if (!(KEPT_APP_SEGMENTS[marker] ?? []).some((sig) => startsWith(b, start, sig))) {
    zero(b, start, end);
  }
}

/**
 * Scrub the JPEGs nested inside `b[from, to)` (EXIF and Photoshop thumbnails).
 * Bytes that only look like an SOI are left alone unless a valid run of
 * segments follows them.
 */
function scrubNestedHeads(b: Uint8Array, from: number, to: number): void {
  const view = b.subarray(0, to);
  for (let hit = findSoi(view, from); hit >= 0; hit = findSoi(view, hit + 2)) {
    if (walkJpegHead(view, hit, to, false).status !== 'error') walkJpegHead(view, hit, to, true);
  }
}

/** Next `FF D8 FF` (an SOI followed by a marker) at or after `from`, or -1. */
function findSoi(b: Uint8Array, from: number): number {
  for (let i = b.indexOf(0xff, from); i >= 0 && i + 2 < b.length; i = b.indexOf(0xff, i + 1)) {
    if (b[i + 1] === 0xd8 && b[i + 2] === 0xff) return i;
  }
  return -1;
}

// ── HEIF / AVIF (ISOBMFF) ────────────────────────────────────────────────────

/** Brands that mark an ISOBMFF file as a HEIF-family still image. */
const HEIF_BRANDS = new Set([
  'mif1',
  'mif2',
  'msf1',
  'heic',
  'heix',
  'heim',
  'heis',
  'hevc',
  'hevx',
  'hevm',
  'hevs',
  'avif',
  'avis',
  'avio',
]);

const C2PA_UUID = 'd8fec3d61b0e483c92975828877ec481';
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';

/** A byte range to edit. `zeroOnly` ranges are zeroed as they stream past. */
interface Edit {
  start: number;
  end: number;
  zeroOnly: boolean;
  apply: (b: Uint8Array, start: number, end: number) => void;
}

const zeroEdit = (start: number, end: number): Edit => ({
  start,
  end,
  zeroOnly: true,
  apply: zero,
});

function exifItemEdit(start: number, end: number): Edit {
  return {
    start,
    end,
    zeroOnly: false,
    // The item starts with a 4-byte offset to the TIFF header (ISO/IEC 23008-12).
    apply(b, s, e) {
      if (e - s >= 4) {
        const tiff = s + 4 + u32be(b, s);
        if (tiff < e && scrubTiffGps(b, tiff, e)) return;
      }
      zero(b, s, e);
    },
  };
}

function xmpEdit(start: number, end: number): Edit {
  return {
    start,
    end,
    zeroOnly: false,
    apply(b, s, e) {
      if (!scrubXmpLocation(b, s, e)) zero(b, s, e);
    },
  };
}

/** Read an unsigned big-endian integer of `n` bytes, bounds-checked. */
function readUint(b: Uint8Array, at: number, n: number, limit: number): number {
  if (at + n > limit) throw new Malformed();
  let v = 0;
  for (let k = 0; k < n; k++) v = v * 256 + b[at + k];
  return v;
}

type Box = { type: string; start: number; content: number; end: number };

/** The child boxes of `[from, to)`; throws on a box that overruns it. */
function childBoxes(b: Uint8Array, from: number, to: number): Box[] {
  const boxes: Box[] = [];
  let pos = from;
  while (pos + 8 <= to) {
    let size = u32be(b, pos);
    let content = pos + 8;
    if (size === 1) {
      size = readUint(b, pos + 8, 8, to);
      content = pos + 16;
    } else if (size === 0) {
      size = to - pos;
    }
    if (size < content - pos || pos + size > to) throw new Malformed();
    boxes.push({ type: fourcc(b, pos + 4), start: pos, content, end: pos + size });
    pos += size;
  }
  return boxes;
}

/** A NUL-terminated string at `at`, and the index after its terminator. */
function cString(b: Uint8Array, at: number, limit: number): [string, number] {
  const text = (from: number, to: number) =>
    Buffer.from(b.buffer, b.byteOffset + from, Math.max(0, to - from)).toString('latin1');
  if (at >= limit) return ['', limit];
  const nul = b.subarray(at, limit).indexOf(0);
  if (nul < 0) return [text(at, limit), limit];
  return [text(at, at + nul), at + nul + 1];
}

/** `zero`: an XMP packet we cannot edit in place (compressed), zeroed whole. */
type ItemKind = 'exif' | 'xmp' | 'zero' | 'other';

/** item_ID → what it is, from `iinf`. */
function readItemKinds(b: Uint8Array, iinf: Box): Map<number, ItemKind> {
  const kinds = new Map<number, ItemKind>();
  const version = b[iinf.content];
  const first = iinf.content + 4 + (version === 0 ? 2 : 4);
  for (const infe of childBoxes(b, first, iinf.end)) {
    if (infe.type !== 'infe') continue;
    const v = b[infe.content];
    let p = infe.content + 4;
    let itemId: number;
    let itemType = 'mime'; // versions 0/1 have no item_type; they read like `mime`
    if (v >= 2) {
      const idBytes = v === 2 ? 2 : 4;
      itemId = readUint(b, p, idBytes, infe.end);
      p += idBytes + 2; // + item_protection_index
      if (p + 4 > infe.end) throw new Malformed();
      itemType = fourcc(b, p);
      p += 4;
    } else {
      itemId = readUint(b, p, 2, infe.end);
      p += 4; // + item_protection_index
    }

    let kind: ItemKind = 'other';
    if (itemType === 'Exif') kind = 'exif';
    else if (itemType === 'mime') {
      const [, afterName] = cString(b, p, infe.end);
      const [contentType, afterType] = cString(b, afterName, infe.end);
      const [encoding] = afterType < infe.end ? cString(b, afterType, infe.end) : [''];
      if (contentType.trim().toLowerCase() === 'application/rdf+xml') {
        kind = encoding ? 'zero' : 'xmp';
      }
    }
    kinds.set(itemId, kind);
  }
  return kinds;
}

type Extent = { start: number; end: number };

/** item_ID → absolute file ranges, from `iloc` (and `idat` for method 1). */
function readItemExtents(b: Uint8Array, iloc: Box, idat: Box | undefined): Map<number, Extent[]> {
  const out = new Map<number, Extent[]>();
  const end = iloc.end;
  const version = b[iloc.content];
  if (version > 2) throw new Malformed();
  let p = iloc.content + 4;
  const sizes = readUint(b, p, 2, end);
  const offsetSize = sizes >> 12;
  const lengthSize = (sizes >> 8) & 0x0f;
  const baseOffsetSize = (sizes >> 4) & 0x0f;
  const indexSize = version > 0 ? sizes & 0x0f : 0;
  p += 2;
  const idBytes = version < 2 ? 2 : 4;
  const itemCount = readUint(b, p, idBytes, end);
  p += idBytes;

  for (let i = 0; i < itemCount; i++) {
    const itemId = readUint(b, p, idBytes, end);
    p += idBytes;
    let method = 0;
    if (version > 0) {
      method = readUint(b, p, 2, end) & 0x0f;
      p += 2;
    }
    const dataRef = readUint(b, p, 2, end);
    p += 2;
    const baseOffset = readUint(b, p, baseOffsetSize, end);
    p += baseOffsetSize;
    const extentCount = readUint(b, p, 2, end);
    p += 2;

    const extents: Extent[] = [];
    for (let e = 0; e < extentCount; e++) {
      p += indexSize;
      const offset = readUint(b, p, offsetSize, end);
      p += offsetSize;
      const length = readUint(b, p, lengthSize, end);
      p += lengthSize;
      if (method === 0) {
        extents.push({ start: baseOffset + offset, end: baseOffset + offset + length });
      } else if (method === 1) {
        if (!idat) throw new Malformed();
        const start = idat.content + baseOffset + offset;
        if (start + length > idat.end) throw new Malformed();
        extents.push({ start, end: start + length });
      } else {
        extents.push({ start: -1, end: -1 }); // item reference: not file bytes
      }
    }
    // Data in another file (dref) is not in this one.
    if (dataRef === 0) out.set(itemId, extents);
  }
  return out;
}

/** Edits for the EXIF and XMP items listed in the `meta` box. */
function metaEdits(b: Uint8Array, meta: Box): Edit[] {
  const children = childBoxes(b, meta.content + 4, meta.end); // FullBox
  const iinf = children.find((x) => x.type === 'iinf');
  const iloc = children.find((x) => x.type === 'iloc');
  const idat = children.find((x) => x.type === 'idat');
  if (!iinf || !iloc) return [];

  const kinds = readItemKinds(b, iinf);
  const extents = readItemExtents(b, iloc, idat);
  const edits: Edit[] = [];
  for (const [itemId, kind] of kinds) {
    if (kind === 'other') continue;
    const ranges = extents.get(itemId) ?? [];
    if (ranges.some((r) => r.start < 0 || r.end <= r.start)) throw new Malformed();
    for (const r of ranges) {
      const single = ranges.length === 1 && r.end - r.start <= MAX_ITEM_BYTES;
      if (!single || kind === 'zero') edits.push(zeroEdit(r.start, r.end));
      else if (kind === 'exif') edits.push(exifItemEdit(r.start, r.end));
      else edits.push(xmpEdit(r.start, r.end));
    }
  }
  return edits;
}

type HeifPlan = { status: 'more' } | { status: 'fail' } | { status: 'plan'; edits: Edit[] };

/**
 * Find the top-level `meta` box and plan the edits for its items. Needs the
 * whole `meta` box in `b`; asks for more until it is there.
 */
function planHeif(b: Uint8Array, eof: boolean): HeifPlan {
  let pos = 0;
  for (let guard = 0; guard < 100_000; guard++) {
    if (pos + 8 > b.length) return eof ? { status: 'plan', edits: [] } : { status: 'more' };
    let size = u32be(b, pos);
    const type = fourcc(b, pos + 4);
    let header = 8;
    if (size === 1) {
      if (pos + 16 > b.length) return eof ? { status: 'fail' } : { status: 'more' };
      size = readUint(b, pos + 8, 8, b.length);
      header = 16;
    } else if (size === 0) {
      if (type !== 'meta') return { status: 'plan', edits: [] }; // last box, no meta
      if (!eof) return { status: 'more' };
      size = b.length - pos;
    }
    if (size < header) return { status: 'fail' };
    if (type === 'meta') {
      if (pos + size > b.length) return eof ? { status: 'fail' } : { status: 'more' };
      try {
        const edits = metaEdits(b, { type, start: pos, content: pos + header, end: pos + size });
        return { status: 'plan', edits };
      } catch {
        return { status: 'fail' };
      }
    }
    pos += size;
  }
  return { status: 'fail' };
}

// ── Streaming ────────────────────────────────────────────────────────────────

/**
 * A format's in-place editor, driven by `scrubbedStream`. Given the bytes not
 * yet sent (`buf`, starting at absolute offset `base`), it edits what it can
 * and returns the absolute offset up to which the bytes are final. At `eof` it
 * must finish everything.
 */
interface Scrubber {
  advance(buf: Uint8Array, base: number, eof: boolean): number;
}

/**
 * A growable byte buffer the stream holds back while a scrubber waits.
 * Exported for tests.
 */
export class Pending {
  private buf = new Uint8Array(0);
  length = 0;

  /** Bytes allocated, for tests. */
  get capacity(): number {
    return this.buf.length;
  }

  view(): Uint8Array {
    return this.buf.subarray(0, this.length);
  }

  push(chunk: Uint8Array): void {
    const needed = this.length + chunk.length;
    if (needed > this.buf.length) {
      // Doubling, but never past what a head may hold plus the chunk that
      // crossed the cap: doubling alone ends near twice HEAD_CAP.
      const target = Math.min(Math.max(64 * 1024, needed * 2), HEAD_CAP + chunk.length);
      const grown = new Uint8Array(Math.max(needed, target));
      grown.set(this.view());
      this.buf = grown;
    }
    this.buf.set(chunk, this.length);
    this.length += chunk.length;
  }

  /** Remove and return the first `n` bytes. */
  take(n: number): Uint8Array {
    const out = this.buf.slice(0, n);
    const rest = this.buf.subarray(n, this.length);
    if (this.buf.length > 1024 * 1024 && rest.length < this.buf.length / 4) {
      // Give a large head's memory back once it has been sent.
      this.buf = new Uint8Array(Math.max(64 * 1024, rest.length * 2));
      this.buf.set(rest);
    } else {
      this.buf.copyWithin(0, n, this.length);
    }
    this.length -= n;
    return out;
  }
}

/** Reads a web stream chunk by chunk; `null` at the end. */
class ChunkReader {
  private reader: ReadableStreamDefaultReader<Uint8Array>;

  constructor(stream: ReadableStream<Uint8Array>) {
    this.reader = stream.getReader();
  }

  async read(): Promise<Uint8Array | null> {
    for (;;) {
      const { done, value } = await this.reader.read();
      if (done) return null;
      if (value && value.length) return value;
    }
  }

  cancel(reason?: unknown): Promise<void> {
    return this.reader.cancel(reason);
  }
}

function scrubbedStream(
  reader: ChunkReader,
  pending: Pending,
  scrubber: Scrubber,
  initialEof: boolean,
): ReadableStream<Uint8Array> {
  let base = 0;
  let eof = initialEof;
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        for (;;) {
          const view = pending.view();
          let safe = scrubber.advance(view, base, eof);
          if (eof) safe = base + view.length;
          safe = Math.min(safe, base + view.length);
          if (safe > base) {
            controller.enqueue(pending.take(safe - base));
            base = safe;
            return;
          }
          if (eof) {
            controller.close();
            return;
          }
          const chunk = await reader.read();
          if (chunk) pending.push(chunk);
          else eof = true;
        }
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    },
    { highWaterMark: 0 },
  );
}

/**
 * JPEG, from the primary image's first SOS on.
 *
 * Inside an image (`inScan`), markers are followed to its EOI: entropy-coded
 * data cannot contain 0xFF followed by anything but 0x00 or a restart marker,
 * so every other marker is a real segment. An APPn segment between the scans
 * of a progressive JPEG is scrubbed like one in the head.
 *
 * After EOI, the trailer is searched for further JPEGs (MPF secondary images
 * and the like), whose heads are held until complete, scrubbed, and followed
 * to their own EOI in turn — and for the MP4 clip a motion photo appends
 * (#829). From that clip on, the rest of the file is MP4 data and goes to the
 * MP4 scrubber: bytes in a video can look like an SOI, and are not one.
 */
class JpegScrubber implements Scrubber {
  /** Absolute offset of the next byte to examine. */
  private pos: number;
  private inScan = true;
  private mp4: Mp4LocationScrubber | null = null;

  constructor(sos: number) {
    this.pos = sos;
  }

  advance(buf: Uint8Array, base: number, eof: boolean): number {
    if (this.mp4) return this.mp4.advance(buf, base, eof);
    const end = base + buf.length;
    for (;;) {
      const i = this.pos - base;
      if (this.inScan) {
        const ff = buf.indexOf(0xff, i);
        if (ff < 0) {
          this.pos = end;
          return end;
        }
        // Hold a marker until its bytes are here.
        const hold = () => {
          this.pos = eof ? end : base + ff;
          return eof ? end : base + ff;
        };
        if (ff + 1 >= buf.length) return hold();
        const marker = buf[ff + 1];
        if (marker === 0xff) {
          this.pos = base + ff + 1; // fill byte
        } else if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          this.pos = base + ff + 2; // stuffed byte, TEM or restart marker
        } else if (marker === 0xd9) {
          this.inScan = false;
          this.pos = base + ff + 2;
        } else if (marker === 0xd8) {
          this.inScan = false; // an SOI without EOI before it: treat as trailer
          this.pos = base + ff;
        } else {
          if (ff + 4 > buf.length) return hold();
          const length = u16be(buf, ff + 2);
          const segmentEnd = ff + 2 + length;
          if (length < 2) {
            this.pos = base + ff + 2;
            continue;
          }
          if (segmentEnd > buf.length) {
            if (!eof) return hold();
            if (marker >= 0xe0 && marker <= 0xef) zero(buf, ff + 4, buf.length); // truncated
            this.pos = end;
            return end;
          }
          scrubJpegSegment(buf, marker, ff + 4, segmentEnd);
          this.pos = base + segmentEnd;
        }
        continue;
      }

      const hit = findSoi(buf, i);
      const clip = findMp4Start(buf, i);
      if (clip >= 0 && (hit < 0 || clip < hit)) {
        this.mp4 = new Mp4LocationScrubber(base + clip);
        return this.mp4.advance(buf, base, eof);
      }
      if (hit < 0) {
        // Hold back what may be the start of a pattern: a trailing FF or
        // FF D8, or up to the eleven bytes before an `ftyp` brand is complete.
        const n = buf.length;
        const keep = Math.min(
          n - Math.min(n, i),
          Math.max(
            n >= 2 && buf[n - 2] === 0xff && buf[n - 1] === 0xd8
              ? 2
              : n >= 1 && buf[n - 1] === 0xff
                ? 1
                : 0,
            11,
          ),
        );
        this.pos = base + Math.max(i, n - keep);
        return eof ? end : base + n - keep;
      }
      const head = walkJpegHead(buf, hit, buf.length, false);
      if (head.status === 'more' && !eof && buf.length - hit < EMBEDDED_HEAD_CAP) {
        this.pos = base + hit;
        return base + hit; // hold from here until the head is complete
      }
      if (head.status === 'error') {
        this.pos = base + hit + 2; // only looked like a JPEG
        continue;
      }
      walkJpegHead(buf, hit, buf.length, true);
      if (head.status === 'done') {
        scrubNestedHeads(buf, hit + 2, head.end);
        this.inScan = true;
        this.pos = base + head.end;
      } else {
        // Over the cap, or the file ended: scrubbed what is here, move on.
        scrubNestedHeads(buf, hit + 2, buf.length);
        this.pos = base + hit + 2;
      }
    }
  }
}

/** HEIF/AVIF: the planned item edits, plus top-level `uuid` boxes as they pass. */
class HeifScrubber implements Scrubber {
  private nextBox = 0;
  private edits: Edit[];

  constructor(edits: Edit[]) {
    this.edits = [...edits].sort((a, b) => a.start - b.start);
  }

  private insert(edit: Edit): void {
    const i = this.edits.findIndex((e) => e.start > edit.start);
    if (i < 0) this.edits.push(edit);
    else this.edits.splice(i, 0, edit);
  }

  advance(buf: Uint8Array, base: number, eof: boolean): number {
    const end = base + buf.length;
    let safe = end;

    // Top-level boxes: a C2PA manifest or an XMP packet can sit in a `uuid`
    // box anywhere in the file, usually after `mdat`.
    while (this.nextBox < end) {
      const rel = this.nextBox - base;
      const avail = buf.length - rel;
      if (avail < 8 || (u32be(buf, rel) === 1 && avail < 16)) {
        if (eof) this.nextBox = Infinity;
        else safe = Math.min(safe, this.nextBox);
        break;
      }
      let size = u32be(buf, rel);
      let header = 8;
      if (size === 1) {
        size = readUint(buf, rel + 8, 8, buf.length);
        header = 16;
      }
      const type = fourcc(buf, rel + 4);
      if (type === 'uuid' && avail < header + 16 && !eof) {
        safe = Math.min(safe, this.nextBox);
        break;
      }
      const boxEnd = size === 0 ? Infinity : this.nextBox + size;
      if (size !== 0 && size < header) {
        this.nextBox = Infinity; // malformed: stop walking, items are planned already
        break;
      }
      if (type === 'uuid' && avail >= header + 16) {
        const id = Buffer.from(buf.subarray(rel + header, rel + header + 16)).toString('hex');
        const contentStart = this.nextBox + header + 16;
        if (id === C2PA_UUID) this.insert(zeroEdit(contentStart, boxEnd));
        else if (id === XMP_UUID) {
          this.insert(
            boxEnd - contentStart <= MAX_ITEM_BYTES
              ? xmpEdit(contentStart, boxEnd)
              : zeroEdit(contentStart, boxEnd),
          );
        }
      }
      this.nextBox = boxEnd;
    }

    // Edits, in file order.
    const remaining: Edit[] = [];
    let blocked = false;
    for (const edit of this.edits) {
      if (blocked || edit.start >= end) {
        remaining.push(edit);
        continue;
      }
      const from = Math.max(edit.start, base) - base;
      const to = Math.min(edit.end, end) - base;
      if (edit.zeroOnly) {
        zero(buf, from, to);
        if (edit.end > end) remaining.push(edit);
        continue;
      }
      if (edit.end <= end || eof) {
        edit.apply(buf, from, to);
        continue;
      }
      // Hold everything from its start until the whole range is here.
      safe = Math.min(safe, edit.start);
      remaining.push(edit);
      blocked = true;
    }
    this.edits = remaining;
    return Math.max(base, safe);
}
}

// ── PNG ──────────────────────────────────────────────────────────────────────

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_FREE = new Uint8Array([0x66, 0x72, 0x45, 0x65]); // "frEe" — ancillary, safe-to-copy
const PNG_LOCATION_OR_PROFILE_KEY = /xmp|exif|iptc|gps|location|latitude|longitude|raw profile/i;

function isPngHead(b: Uint8Array): boolean {
  if (b.length < PNG_SIG.length) return false;
  for (let i = 0; i < PNG_SIG.length; i++) {
    if (b[i] !== PNG_SIG[i]) return false;
  }
  return true;
}

function scrubPngTextChunk(
  b: Uint8Array,
  type: string,
  s: number,
  e: number,
): 'kept' | 'scrubbed' | 'zero' {
  const nul = b.subarray(s, e).indexOf(0);
  if (nul < 0) return 'zero';
  const keyword = Buffer.from(b.subarray(s, s + nul)).toString('latin1');
  const isXmp = keyword === 'XML:com.adobe.xmp';
  const isRisky = isXmp || PNG_LOCATION_OR_PROFILE_KEY.test(keyword);

  if (type === 'tEXt') {
    if (isXmp) return scrubXmpLocation(b, s + nul + 1, e) ? 'scrubbed' : 'zero';
    return isRisky ? 'zero' : 'kept';
  }
  if (type === 'zTXt') {
    return isRisky ? 'zero' : 'kept';
  }
  // iTXt: keyword\0 + compressionFlag + compressionMethod + languageTag\0 + translatedKeyword\0 + text
  let p = s + nul + 1;
  if (p + 2 > e) return 'zero';
  const compFlag = b[p];
  p += 2;
  const langNul = b.subarray(p, e).indexOf(0);
  if (langNul < 0) return 'zero';
  p += langNul + 1;
  const transNul = b.subarray(p, e).indexOf(0);
  if (transNul < 0) return 'zero';
  p += transNul + 1;

  if (isXmp) {
    if (compFlag !== 0) return 'zero';
    return scrubXmpLocation(b, p, e) ? 'scrubbed' : 'zero';
  }
  return isRisky ? 'zero' : 'kept';
}

class PngScrubber implements Scrubber {
  private pos = 8;
  private passRemaining = 0;
  private oversizeZero: { dataEnd: number; crc: number } | null = null;

  advance(buf: Uint8Array, base: number, eof: boolean): number {
    const end = base + buf.length;
    for (;;) {
      if (this.passRemaining > 0) {
        const avail = end - this.pos;
        if (avail <= 0) return end;
        const step = Math.min(this.passRemaining, avail);
        this.pos += step;
        this.passRemaining -= step;
        continue;
      }

      if (this.oversizeZero) {
        const z = this.oversizeZero;
        if (this.pos < z.dataEnd) {
          const avail = end - this.pos;
          if (avail <= 0) return end;
          const step = Math.min(z.dataEnd - this.pos, avail);
          const rel = this.pos - base;
          buf.fill(0, rel, rel + step);
          z.crc = crc32Update(z.crc, buf, rel, rel + step);
          this.pos += step;
          if (this.pos < z.dataEnd) return end;
        }
        const avail = end - this.pos;
        if (avail < 4) return eof ? end : this.pos;
        writeU32Be(buf, this.pos - base, (z.crc ^ 0xffffffff) >>> 0);
        this.pos += 4;
        this.oversizeZero = null;
        continue;
      }

      if (this.pos >= end) return end;
      const rel = this.pos - base;
      const avail = buf.length - rel;
      if (avail < 8) return eof ? end : this.pos;

      const len = u32be(buf, rel);
      const type = fourcc(buf, rel + 4);
      if (len > 0x7fffffff) {
        this.pos = end;
        return end;
      }
      const dataStart = this.pos + 8;
      const dataEnd = dataStart + len;
      const chunkEnd = dataEnd + 4;

      if (type === 'eXIf' || type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        if (len > MAX_ITEM_BYTES) {
          buf.set(PNG_FREE, rel + 4);
          const crc = crc32Update(0xffffffff, buf, rel + 4, rel + 8);
          this.oversizeZero = { dataEnd, crc };
          this.pos = dataStart;
          continue;
        }
        if (chunkEnd > end) {
          if (!eof) return this.pos;
          // Truncated metadata chunk at EOF: zero available bytes and rename chunk.
          buf.set(PNG_FREE, rel + 4);
          zero(buf, rel + 8, buf.length);
          this.pos = end;
          return end;
        }
        const s = dataStart - base;
        const e = dataEnd - base;
        let action: 'kept' | 'scrubbed' | 'zero' = 'kept';
        if (type === 'eXIf') {
          action = scrubTiffGps(buf, s, e) ? 'scrubbed' : 'zero';
        } else {
          action = scrubPngTextChunk(buf, type, s, e);
        }
        if (action === 'zero') {
          buf.set(PNG_FREE, rel + 4);
          zero(buf, s, e);
        }
        if (action !== 'kept') {
          const crc = (crc32Update(0xffffffff, buf, rel + 4, e) ^ 0xffffffff) >>> 0;
          writeU32Be(buf, e, crc);
        }
        this.pos = chunkEnd;
        continue;
      }

      const step = Math.min(chunkEnd - this.pos, avail);
      this.passRemaining = chunkEnd - this.pos - step;
      this.pos += step;
    }
  }
}

// ── WebP ─────────────────────────────────────────────────────────────────────

const WEBP_KEPT_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ICCP', 'ANIM', 'ANMF', 'ALPH']);

class WebpScrubber implements Scrubber {
  private pos = 12;
  private passRemaining = 0;
  private zeroRemaining = 0;

  advance(buf: Uint8Array, base: number, eof: boolean): number {
    const end = base + buf.length;
    for (;;) {
      if (this.zeroRemaining > 0) {
        const avail = end - this.pos;
        if (avail <= 0) return end;
        const step = Math.min(this.zeroRemaining, avail);
        const rel = this.pos - base;
        buf.fill(0, rel, rel + step);
        this.pos += step;
        this.zeroRemaining -= step;
        continue;
      }

      if (this.passRemaining > 0) {
        const avail = end - this.pos;
        if (avail <= 0) return end;
        const step = Math.min(this.passRemaining, avail);
        this.pos += step;
        this.passRemaining -= step;
        continue;
      }

      if (this.pos >= end) return end;
      const rel = this.pos - base;
      const avail = buf.length - rel;
      if (avail < 8) return eof ? end : this.pos;

      const type = fourcc(buf, rel);
      const size = u32le(buf, rel + 4);
      const padded = size + (size & 1);
      const dataStart = this.pos + 8;
      const dataEnd = dataStart + size;
      const chunkEnd = dataStart + padded;

      if (WEBP_KEPT_CHUNKS.has(type)) {
        const step = Math.min(chunkEnd - this.pos, avail);
        this.passRemaining = chunkEnd - this.pos - step;
        this.pos += step;
        continue;
      }

      if (size > MAX_ITEM_BYTES) {
        this.zeroRemaining = size;
        this.passRemaining = size & 1;
        this.pos = dataStart;
        continue;
      }

      if (dataEnd > end) {
        if (!eof) return this.pos;
        zero(buf, rel + 8, buf.length);
        this.pos = end;
        return end;
      }

      const s = dataStart - base;
      const e = dataEnd - base;
      if (type === 'EXIF') {
        const ok = startsWith(buf, s, 'Exif\0\0')
          ? scrubTiffGps(buf, s + 6, e)
          : scrubTiffGps(buf, s, e);
        if (!ok) zero(buf, s, e);
      } else if (type === 'XMP ') {
        if (!scrubXmpLocation(buf, s, e)) zero(buf, s, e);
      } else {
        // Unknown vendor chunk: zero payload so no unlisted location record escapes.
        zero(buf, s, e);
      }

      const padAvail = end - dataEnd;
      const padTotal = size & 1;
      const padStep = Math.min(padTotal, Math.max(0, padAvail));
      this.passRemaining = padTotal - padStep;
      this.pos = dataEnd + padStep;
    }
  }
}

// ── Entry point ──────────────────────────────────────────────────────────────

export type LocationScrubResult =
  | {
      ok: true;
      stream: ReadableStream<Uint8Array>;
      /** 'passthrough' for formats this module does not edit. */
      format: 'jpeg' | 'heif' | 'png' | 'webp' | 'video' | 'passthrough';
    }
  | { ok: false; reason: string };

/**
 * Wrap an original's byte stream so it comes out without location metadata.
 *
 * Reads the head before returning, so a file whose metadata cannot be located
 * is refused (`ok: false`) before any response is committed. The source is
 * cancelled in that case. Read errors propagate.
 */
export async function scrubLocationStream(
  source: ReadableStream<Uint8Array>,
): Promise<LocationScrubResult> {
  const reader = new ChunkReader(source);
  const pending = new Pending();
  let eof = false;

  const fill = async (n: number) => {
    while (!eof && pending.length < n) {
      const chunk = await reader.read();
      if (chunk) pending.push(chunk);
      else eof = true;
    }
  };
  const refuse = async (reason: string): Promise<LocationScrubResult> => {
    await reader.cancel().catch(() => {});
    return { ok: false, reason };
  };
  const videoResult = (): LocationScrubResult => ({
    ok: true,
    format: 'video',
    stream: scrubbedStream(reader, pending, new Mp4LocationScrubber(0), eof),
  });

  // Eight bytes tell JPEG (FF D8 FF) from ISOBMFF (`ftyp` at 4). Asking for
  // more would stall a short first chunk of a passthrough file.
  await fill(8);
  let b = pending.view();

  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let sos = 0;
    for (;;) {
      b = pending.view();
      const head = walkJpegHead(b, 0, b.length, false);
      if (head.status === 'done') {
        sos = head.end;
        break;
      }
      if (head.status === 'error' || eof) return refuse('JPEG head could not be parsed');
      if (pending.length > HEAD_CAP) return refuse('JPEG head exceeds the cap');
      await fill(pending.length + 1);
    }
    walkJpegHead(b, 0, b.length, true);
    scrubNestedHeads(b, 2, sos);
    return {
      ok: true,
      format: 'jpeg',
      stream: scrubbedStream(reader, pending, new JpegScrubber(sos), eof),
    };
  }

  if (b.length >= 8 && fourcc(b, 4) === 'ftyp') {
    const ftypSize = u32be(b, 0);
    if (ftypSize < 16 || ftypSize > 4096) return refuse('unexpected ftyp box');
    await fill(ftypSize);
    b = pending.view();
    if (b.length < ftypSize) return refuse('truncated ftyp box');
    const brands = [fourcc(b, 8)];
    for (let p = 16; p + 4 <= ftypSize; p += 4) brands.push(fourcc(b, p));
    if (brands.some((brand) => HEIF_BRANDS.has(brand))) {
      for (;;) {
        b = pending.view();
        const plan = planHeif(b, eof);
        if (plan.status === 'plan') {
          return {
            ok: true,
            format: 'heif',
            stream: scrubbedStream(reader, pending, new HeifScrubber(plan.edits), eof),
          };
        }
        if (plan.status === 'fail') return refuse('HEIF metadata could not be parsed');
        if (pending.length > HEAD_CAP) return refuse('HEIF meta box beyond the cap');
        await fill(pending.length + 1);
      }
    }
    if (brands.some(isVideoBrand)) return videoResult();
  }

  // QuickTime files from before `ftyp` existed start with one of these.
  if (b.length >= 8 && LEGACY_QUICKTIME_BOXES.includes(fourcc(b, 4))) {
    return videoResult();
  }

  // PNG: 8-byte signature followed by a 13-byte IHDR chunk (8 + 4 + 4 + 13 + 4 = 33 bytes).
  if (isPngHead(b)) {
    await fill(33);
    b = pending.view();
    if (b.length < 33 || u32be(b, 8) !== 13 || fourcc(b, 12) !== 'IHDR') {
      return refuse('PNG head could not be parsed');
    }
    return {
      ok: true,
      format: 'png',
      stream: scrubbedStream(reader, pending, new PngScrubber(), eof),
    };
  }

  // WebP: RIFF <size> WEBP followed by VP8 / VP8L / VP8X first chunk header.
  if (b.length >= 4 && fourcc(b, 0) === 'RIFF') {
    await fill(12);
    b = pending.view();
    if (b.length >= 12 && fourcc(b, 8) === 'WEBP') {
      await fill(20);
      b = pending.view();
      if (b.length < 20) return refuse('WebP head could not be parsed');
      const riffSize = u32le(b, 4);
      const firstType = fourcc(b, 12);
      const firstSize = u32le(b, 16);
      const validFirst = firstType === 'VP8 ' || firstType === 'VP8L' || firstType === 'VP8X';
      if (riffSize < 12 || !validFirst || 12 + 8 + firstSize > 8 + riffSize) {
        return refuse('WebP head could not be parsed');
      }
      return {
        ok: true,
        format: 'webp',
        stream: scrubbedStream(reader, pending, new WebpScrubber(), eof),
      };
    }
  }

  // Not a format we edit: send it as it is.
  return {
    ok: true,
    format: 'passthrough',
    stream: scrubbedStream(reader, pending, { advance: (buf, base) => base + buf.length }, eof),
  };
}

/** Buffered convenience: scrub `bytes` and return the result, or null if refused. */
export async function scrubLocation(bytes: Uint8Array): Promise<Uint8Array | null> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice());
      controller.close();
    },
  });
  const result = await scrubLocationStream(source);
  if (!result.ok) return null;
  return new Uint8Array(await new Response(result.stream).arrayBuffer());
}

// ── For the doctor ───────────────────────────────────────────────────────────

const SCRUBBABLE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/png',
  'image/webp',
]);
const SCRUBBABLE_EXT = /\.(jpe?g|jpe|jfif|heic|heif|hif|avif|png|webp)$/i;
/** MP4 and QuickTime, which lib/mp4Location.ts cleans (#829). */
const SCRUBBABLE_VIDEO_MIME = new Set([
  'video/mp4',
  'video/quicktime',
  'video/3gpp',
  'video/x-m4v',
]);
const SCRUBBABLE_VIDEO_EXT = /\.(mp4|m4v|mov|qt|3gp|3g2)$/i;

/**
 * Whether an Immich asset's original is a format this module cleans, judged
 * from what the album response says about it (the stream itself is sniffed).
 */
export function isLocationScrubbable(asset: {
  type?: string;
  originalMimeType?: string | null;
  originalFileName?: string | null;
}): boolean {
  const video = asset.type === 'VIDEO';
  if (asset.type && asset.type !== 'IMAGE' && !video) return false;
  const mime = asset.originalMimeType?.toLowerCase().split(';')[0].trim();
  if (mime) return (video ? SCRUBBABLE_VIDEO_MIME : SCRUBBABLE_MIME).has(mime);
  return (video ? SCRUBBABLE_VIDEO_EXT : SCRUBBABLE_EXT).test(asset.originalFileName ?? '');
}
