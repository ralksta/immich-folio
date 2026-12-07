/**
 * Minimal zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M
 * and Level H for center-logo cutouts) used by the admin ShareDialog so QR
 * codes render and export 100% offline with zero third-party requests.
 */

export type QrEccLevel = 'M' | 'H';

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

interface VersionSpec {
  version: number;
  totalDataCodewords: number;
  eccPerBlock: number;
  group1Blocks: number;
  group1Data: number;
  group2Blocks: number;
  group2Data: number;
  alignmentCenters: readonly number[];
}

function vSpec(
  version: number,
  totalDataCodewords: number,
  eccPerBlock: number,
  group1Blocks: number,
  group1Data: number,
  group2Blocks: number,
  group2Data: number,
  alignmentCenters: readonly number[],
): VersionSpec {
  return {
    version,
    totalDataCodewords,
    eccPerBlock,
    group1Blocks,
    group1Data,
    group2Blocks,
    group2Data,
    alignmentCenters,
  };
}

const VERSIONS_M: readonly VersionSpec[] = [
  vSpec(1, 16, 10, 1, 16, 0, 0, []),
  vSpec(2, 28, 16, 1, 28, 0, 0, [6, 18]),
  vSpec(3, 44, 26, 1, 44, 0, 0, [6, 22]),
  vSpec(4, 64, 18, 2, 32, 0, 0, [6, 26]),
  vSpec(5, 86, 24, 2, 43, 0, 0, [6, 30]),
  vSpec(6, 108, 16, 4, 27, 0, 0, [6, 34]),
  vSpec(7, 124, 18, 4, 31, 0, 0, [6, 22, 38]),
  vSpec(8, 154, 22, 2, 38, 2, 39, [6, 24, 42]),
  vSpec(9, 182, 22, 3, 36, 2, 37, [6, 26, 46]),
  vSpec(10, 216, 26, 4, 43, 1, 44, [6, 28, 50]),
];

const VERSIONS_H: readonly VersionSpec[] = [
  vSpec(1, 9, 17, 1, 9, 0, 0, []),
  vSpec(2, 16, 28, 1, 16, 0, 0, [6, 18]),
  vSpec(3, 26, 22, 2, 13, 0, 0, [6, 22]),
  vSpec(4, 36, 16, 4, 9, 0, 0, [6, 26]),
  vSpec(5, 46, 22, 2, 11, 2, 12, [6, 30]),
  vSpec(6, 60, 28, 4, 15, 0, 0, [6, 34]),
  vSpec(7, 66, 26, 4, 13, 1, 14, [6, 22, 38]),
  vSpec(8, 86, 26, 4, 14, 2, 15, [6, 24, 42]),
  vSpec(9, 100, 24, 4, 12, 4, 13, [6, 26, 46]),
  vSpec(10, 122, 28, 6, 15, 2, 16, [6, 28, 50]),
  vSpec(11, 140, 24, 3, 12, 8, 13, [6, 30, 54]),
  vSpec(12, 158, 28, 7, 14, 4, 15, [6, 32, 58]),
  vSpec(13, 180, 22, 12, 11, 4, 12, [6, 34, 62]),
  vSpec(14, 197, 24, 11, 12, 5, 13, [6, 26, 46, 66]),
];

const VERSIONS_BY_ECC: Record<QrEccLevel, readonly VersionSpec[]> = {
  M: VERSIONS_M,
  H: VERSIONS_H,
};

// GF(256) with primitive polynomial 0x11d (ISO 18004)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = rsGeneratorPoly(eccLen);
  const ecc = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i++) {
    const lead = data[i] ^ ecc[0];
    ecc.copyWithin(0, 1);
    ecc[eccLen - 1] = 0;
    if (lead !== 0) {
      for (let j = 0; j < eccLen; j++) {
        ecc[j] ^= gfMul(gen[j + 1], lead);
      }
    }
  }
  return ecc;
}

function chooseVersion(byteLength: number, ecc: QrEccLevel): VersionSpec {
  const table = VERSIONS_BY_ECC[ecc];
  for (const spec of table) {
    const charCountBits = spec.version >= 10 ? 16 : 8;
    const totalBitsNeeded = 4 + charCountBits + byteLength * 8;
    if (totalBitsNeeded <= spec.totalDataCodewords * 8) {
      return spec;
    }
  }
  const maxBytes = ecc === 'H' ? 194 : 213;
  throw new Error(`QR payload too long (${byteLength} bytes, max ${maxBytes} bytes)`);
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bitBuf: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bitBuf.push((val >>> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte mode) + character count
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const capacityBits = spec.totalDataCodewords * 8;
  const terminatorLen = Math.min(4, capacityBits - bitBuf.length);
  pushBits(0, terminatorLen);
  while (bitBuf.length % 8 !== 0) bitBuf.push(0);

  const codewords = new Uint8Array(spec.totalDataCodewords);
  let idx = 0;
  for (let i = 0; i < bitBuf.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bitBuf[i + b];
    codewords[idx++] = byte;
  }

  let padToggle = 0;
  while (idx < codewords.length) {
    codewords[idx++] = padToggle === 0 ? 0xec : 0x11;
    padToggle ^= 1;
  }
  return codewords;
}

function interleaveBlocks(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const blocks: { data: Uint8Array; ecc: Uint8Array }[] = [];
  let offset = 0;
  for (let i = 0; i < spec.group1Blocks; i++) {
    const slice = dataCodewords.subarray(offset, offset + spec.group1Data);
    offset += spec.group1Data;
    blocks.push({ data: slice, ecc: rsComputeEcc(slice, spec.eccPerBlock) });
  }
  for (let i = 0; i < spec.group2Blocks; i++) {
    const slice = dataCodewords.subarray(offset, offset + spec.group2Data);
    offset += spec.group2Data;
    blocks.push({ data: slice, ecc: rsComputeEcc(slice, spec.eccPerBlock) });
  }

  const maxDataLen = Math.max(spec.group1Data, spec.group2Data);
  const totalBytes = spec.totalDataCodewords + blocks.length * spec.eccPerBlock;
  const out = new Uint8Array(totalBytes);
  let outIdx = 0;

  for (let col = 0; col < maxDataLen; col++) {
    for (const block of blocks) {
      if (col < block.data.length) out[outIdx++] = block.data[col];
    }
  }
  for (let col = 0; col < spec.eccPerBlock; col++) {
    for (const block of blocks) {
      out[outIdx++] = block.ecc[col];
    }
  }
  return out;
}

function createGrid(size: number): { modules: boolean[][]; reserved: boolean[][] } {
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  return { modules, reserved };
}

function setFunctionModule(
  modules: boolean[][],
  reserved: boolean[][],
  r: number,
  c: number,
  dark: boolean,
) {
  modules[r][c] = dark;
  reserved[r][c] = true;
}

function drawFinderPattern(modules: boolean[][], reserved: boolean[][], top: number, left: number) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setFunctionModule(modules, reserved, r, c, inOuter && (onRing || inCore));
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  reserved: boolean[][],
  centerR: number,
  centerC: number,
) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setFunctionModule(modules, reserved, centerR + dr, centerC + dc, dark);
    }
  }
}

function drawFunctionPatterns(modules: boolean[][], reserved: boolean[][], spec: VersionSpec) {
  const size = modules.length;
  drawFinderPattern(modules, reserved, 0, 0);
  drawFinderPattern(modules, reserved, 0, size - 7);
  drawFinderPattern(modules, reserved, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFunctionModule(modules, reserved, 6, i, dark);
    setFunctionModule(modules, reserved, i, 6, dark);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const r = centers[i];
      const c = centers[j];
      const overlapsFinder =
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0);
      if (!overlapsFinder) drawAlignmentPattern(modules, reserved, r, c);
    }
  }

  // Dark module
  setFunctionModule(modules, reserved, 4 * spec.version + 9, 8, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Reserve version info areas for V7+
  if (spec.version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        reserved[i][size - 11 + j] = true;
        reserved[size - 11 + j][i] = true;
      }
    }
  }
}

function placeDataBits(modules: boolean[][], reserved: boolean[][], bytes: Uint8Array) {
  const size = modules.length;
  let bitIndex = 0;
  const totalBits = bytes.length * 8;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = rightCol - offset;
        if (reserved[r][c]) continue;
        let bit = false;
        if (bitIndex < totalBits) {
          bit = ((bytes[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        modules[r][c] = bit;
      }
    }
    upward = !upward;
  }
}

function maskMatches(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function applyMask(modules: boolean[][], reserved: boolean[][], maskId: number) {
  const size = modules.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c] && maskMatches(maskId, r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }
}

function drawFormatBits(modules: boolean[][], maskId: number, ecc: QrEccLevel) {
  // ECC level M = 0b00, H = 0b10 -> 5-bit data, BCH(15, 5) with 0x537, mask 0x5412
  const eccBits = ecc === 'H' ? 0b10 : 0b00;
  const data = (eccBits << 3) | maskId;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >>> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  const bits = ((data << 10) | rem) ^ 0x5412;
  const size = modules.length;

  for (let i = 0; i < 15; i++) {
    // Walk MSB (b14) -> LSB (b0) per ISO 18004 Figure 25.
    const dark = ((bits >>> (14 - i)) & 1) === 1;
    // Copy 1 around top-left finder
    if (i < 6) modules[8][i] = dark;
    else if (i === 6) modules[8][7] = dark;
    else if (i === 7) modules[8][8] = dark;
    else if (i === 8) modules[7][8] = dark;
    else modules[14 - i][8] = dark;

    // Copy 2 around bottom-left and top-right finders (leaving dark module at [size-8][8] untouched)
    if (i < 7) modules[size - 1 - i][8] = dark;
    else modules[8][size - 15 + i] = dark;
  }
}

function drawVersionBits(modules: boolean[][], version: number) {
  if (version < 7) return;
  let rem = version << 12;
  for (let i = 5; i >= 0; i--) {
    if ((rem >>> (i + 12)) & 1) rem ^= 0x1f25 << i;
  }
  const bits = (version << 12) | rem;
  const size = modules.length;

  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) === 1;
    const r = Math.floor(i / 3);
    const c = size - 11 + (i % 3);
    modules[r][c] = dark;
    modules[c][r] = dark;
  }
}

function scorePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1 & Rule 3 helper along lines
  for (let i = 0; i < size; i++) {
    let rowRun = 1;
    let colRun = 1;
    let rowBits = modules[i][0] ? 1 : 0;
    let colBits = modules[0][i] ? 1 : 0;
    for (let j = 1; j < size; j++) {
      if (modules[i][j] === modules[i][j - 1]) {
        rowRun++;
        if (rowRun === 5) penalty += 3;
        else if (rowRun > 5) penalty += 1;
      } else {
        rowRun = 1;
      }
      if (modules[j][i] === modules[j - 1][i]) {
        colRun++;
        if (colRun === 5) penalty += 3;
        else if (colRun > 5) penalty += 1;
      } else {
        colRun = 1;
      }
      rowBits = ((rowBits << 1) | (modules[i][j] ? 1 : 0)) & 0x7ff;
      colBits = ((colBits << 1) | (modules[j][i] ? 1 : 0)) & 0x7ff;
      if (j >= 10) {
        if (rowBits === 0x5d0 || rowBits === 0x05d) penalty += 40;
        if (colBits === 0x5d0 || colBits === 0x05d) penalty += 40;
      }
    }
  }

  // Rule 2: 2x2 blocks + Rule 4: dark module ratio
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const m = modules[r][c];
      if (m) darkCount++;
      if (
        r < size - 1 &&
        c < size - 1 &&
        modules[r][c + 1] === m &&
        modules[r + 1][c] === m &&
        modules[r + 1][c + 1] === m
      ) {
        penalty += 3;
      }
    }
  }

  const percent = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  return penalty + k * 10;
}

/** Encodes a UTF-8 string into an ISO 18004 QR boolean grid (`M` or `H`). */
export function encodeQrMatrix(text: string, ecc: QrEccLevel = 'M'): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseVersion(bytes.length, ecc);
  const size = spec.version * 4 + 17;

  const dataCodewords = buildDataCodewords(bytes, spec);
  const interleaved = interleaveBlocks(dataCodewords, spec);

  const { modules, reserved } = createGrid(size);
  drawFunctionPatterns(modules, reserved, spec);
  placeDataBits(modules, reserved, interleaved);

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    applyMask(modules, reserved, mask);
    drawFormatBits(modules, mask, ecc);
    drawVersionBits(modules, spec.version);
    const score = scorePenalty(modules);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
    applyMask(modules, reserved, mask);
  }

  applyMask(modules, reserved, bestMask);
  drawFormatBits(modules, bestMask, ecc);
  drawVersionBits(modules, spec.version);

  return { version: spec.version, size, modules };
}

/**
 * Centered quiet window (~22% of matrix width, odd span so it aligns on the
 * exact center) safe to clear when using ECC Level H (~30% tolerance).
 */
export function qrLogoWindow(size: number): { start: number; span: number } {
  const raw = Math.max(5, Math.round(size * 0.22));
  const odd = raw % 2 === 1 ? raw : raw + 1;
  const span = Math.min(odd, Math.max(5, size - 16));
  const start = Math.floor((size - span) / 2);
  return { start, span };
}

/** Returns a cloned QR matrix with the center logo window cleared to light. */
export function clearQrLogoArea(matrix: QrMatrix): QrMatrix {
  const { start, span } = qrLogoWindow(matrix.size);
  const modules = matrix.modules.map((row) => row.slice());
  for (let r = start; r < start + span; r++) {
    for (let c = start; c < start + span; c++) {
      modules[r][c] = false;
    }
  }
  return { version: matrix.version, size: matrix.size, modules };
}

function escapeXmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Builds a single crisp SVG path string (`M x y h1v1h-1z`) for all dark modules. */
export function qrSvgPath(matrix: QrMatrix): string {
  const parts: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}

/** Renders a complete standalone SVG QR document suitable for `.svg` downloads. */
export function qrSvgMarkup(
  text: string,
  options: {
    margin?: number;
    fg?: string;
    bg?: string;
    size?: number;
    ecc?: QrEccLevel;
    logoDataUri?: string;
  } = {},
): string {
  const {
    margin = 4,
    fg = '#000000',
    bg = '#ffffff',
    size = 512,
    ecc = options.logoDataUri ? 'H' : 'M',
    logoDataUri,
  } = options;
  const raw = encodeQrMatrix(text, ecc);
  const matrix = logoDataUri ? clearQrLogoArea(raw) : raw;
  const viewSize = matrix.size + margin * 2;
  const path = qrSvgPath(matrix);
  const logoMarkup = (() => {
    if (!logoDataUri) return '';
    const { start, span } = qrLogoWindow(matrix.size);
    const pad = span * 0.14;
    const imgSize = span - pad * 2;
    return [
      `<rect x="${start}" y="${start}" width="${span}" height="${span}" rx="${(span * 0.18).toFixed(2)}" fill="${bg}"/>`,
      `<image href="${escapeXmlAttr(logoDataUri)}" x="${(start + pad).toFixed(2)}" y="${(start + pad).toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`,
    ].join('');
  })();
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${viewSize} ${viewSize}" width="${size}" height="${size}" shape-rendering="crispEdges">`,
    `<rect x="${-margin}" y="${-margin}" width="${viewSize}" height="${viewSize}" fill="${bg}"/>`,
    `<path d="${path}" fill="${fg}"/>`,
    logoMarkup,
    `</svg>`,
  ].join('');
}
