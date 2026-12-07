import { describe, it, expect } from 'vitest';
import { encodeQrMatrix, qrSvgMarkup, qrSvgPath } from '@/lib/qr';

function hasFinderAt(modules: boolean[][], top: number, left: number): boolean {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const onRing = r === 0 || r === 6 || c === 0 || c === 6;
      const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      if (modules[top + r][left + c] !== (onRing || inCore)) return false;
    }
  }
  return true;
}

describe('QR code encoder', () => {
  it('encodes short URLs into a valid 21x21 or 25x25 matrix with intact finder & timing patterns', () => {
    const qr = encodeQrMatrix('https://folio.example/travel');
    expect(qr.version).toBeGreaterThanOrEqual(2);
    expect(qr.size).toBe(qr.version * 4 + 17);
    expect(hasFinderAt(qr.modules, 0, 0)).toBe(true);
    expect(hasFinderAt(qr.modules, 0, qr.size - 7)).toBe(true);
    expect(hasFinderAt(qr.modules, qr.size - 7, 0)).toBe(true);
    // Dark module
    expect(qr.modules[4 * qr.version + 9][8]).toBe(true);
    // Timing strips alternate starting with dark at index 8
    for (let i = 8; i < qr.size - 8; i++) {
      expect(qr.modules[6][i]).toBe(i % 2 === 0);
      expect(qr.modules[i][6]).toBe(i % 2 === 0);
    }
  });

  it('scales cleanly across longer UTF-8 URLs up to version 10', () => {
    const longUrl = `https://gallery.example/${'a'.repeat(150)}?slug=${encodeURIComponent('äöü')}`;
    const qr = encodeQrMatrix(longUrl);
    expect(qr.version).toBeGreaterThanOrEqual(7);
    expect(qr.version).toBeLessThanOrEqual(10);
    expect(qr.size).toBe(qr.version * 4 + 17);
  });

  it('builds crisp single-path SVG markup with quiet zone', () => {
    const qr = encodeQrMatrix('http://localhost:3000/ostsee');
    const path = qrSvgPath(qr);
    expect(path.startsWith('M')).toBe(true);
    const svg = qrSvgMarkup('http://localhost:3000/ostsee', { margin: 4, size: 256 });
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="256" height="256"');
    expect(svg).toContain(`viewBox="-4 -4 ${qr.size + 8} ${qr.size + 8}"`);
    expect(svg).toContain(`<path d="${path}" fill="#000000"/>`);
  });

  it('throws cleanly when payload exceeds version 10 level M capacity', () => {
    expect(() => encodeQrMatrix('x'.repeat(250))).toThrow(/too long/i);
  });
});
