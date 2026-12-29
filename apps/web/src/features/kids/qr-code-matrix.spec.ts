import { describe, expect, it } from 'vitest';
import { encodeQrCodeMatrix, qrMatrixToSvgMarkup } from './qr-code-matrix';

function assertFinderPattern(modules: boolean[][], topRow: number, leftCol: number) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const expected =
        r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      expect(modules[topRow + r]![leftCol + c]).toBe(expected);
    }
  }
}

describe('qr-code-matrix (ISO/IEC 18004 Byte Mode, ECC M)', () => {
  it('generates a valid Version 1 (21x21) matrix with finder, timing, dark module and matching format copies', () => {
    const qr = encodeQrCodeMatrix('https://a.co');
    expect(qr.version).toBe(1);
    expect(qr.size).toBe(21);
    expect(qr.modules).toHaveLength(21);
    expect(qr.modules.every((row) => row.length === 21)).toBe(true);

    // Three 7x7 finder patterns
    assertFinderPattern(qr.modules, 0, 0);
    assertFinderPattern(qr.modules, 0, 14);
    assertFinderPattern(qr.modules, 14, 0);

    // Alternating timing patterns between finders
    for (let i = 8; i <= 12; i += 1) {
      expect(qr.modules[6]![i]).toBe(i % 2 === 0);
      expect(qr.modules[i]![6]).toBe(i % 2 === 0);
    }

    // Mandatory dark module at (size - 8, 8)
    expect(qr.modules[qr.size - 8]![8]).toBe(true);

    // Format info copy 1 matches copy 2 bit-for-bit
    const copy1 = [
      qr.modules[8]![0],
      qr.modules[8]![1],
      qr.modules[8]![2],
      qr.modules[8]![3],
      qr.modules[8]![4],
      qr.modules[8]![5],
      qr.modules[8]![7],
      qr.modules[8]![8],
      qr.modules[7]![8],
      qr.modules[5]![8],
      qr.modules[4]![8],
      qr.modules[3]![8],
      qr.modules[2]![8],
      qr.modules[1]![8],
      qr.modules[0]![8],
    ];
    const copy2 = [
      qr.modules[20]![8],
      qr.modules[19]![8],
      qr.modules[18]![8],
      qr.modules[17]![8],
      qr.modules[16]![8],
      qr.modules[15]![8],
      qr.modules[14]![8],
      qr.modules[8]![13],
      qr.modules[8]![14],
      qr.modules[8]![15],
      qr.modules[8]![16],
      qr.modules[8]![17],
      qr.modules[8]![18],
      qr.modules[8]![19],
      qr.modules[8]![20],
    ];
    expect(copy1).toEqual(copy2);
  });

  it('scales cleanly for Comuniva check-in URLs with UUIDs and long custom domains (versions 3–7+)', () => {
    const uuidUrl =
      'https://comuniva.igrejamissionaria.org.br/checkin/550e8400-e29b-41d4-a716-446655440030';
    const qr = encodeQrCodeMatrix(uuidUrl);
    expect(qr.version).toBeGreaterThanOrEqual(4);
    expect(qr.size).toBe(17 + qr.version * 4);
    assertFinderPattern(qr.modules, 0, 0);
    assertFinderPattern(qr.modules, 0, qr.size - 7);
    assertFinderPattern(qr.modules, qr.size - 7, 0);
    expect(qr.modules[qr.size - 8]![8]).toBe(true);

    const longUrl = `https://comuniva.igreja.org.br/checkin/${'a'.repeat(120)}`;
    const qrV8 = encodeQrCodeMatrix(longUrl);
    expect(qrV8.version).toBeGreaterThanOrEqual(7);
    expect(qrV8.size).toBe(17 + qrV8.version * 4);
  });

  it('renders crisp SVG markup with quiet zone', () => {
    const qr = encodeQrCodeMatrix('https://comuniva.app/checkin');
    const svg = qrMatrixToSvgMarkup(qr, { quietZone: 4 });
    expect(svg).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('<path d="M');
  });

  it('throws a friendly error when payload exceeds Version 10 M capacity', () => {
    expect(() => encodeQrCodeMatrix('x'.repeat(250))).toThrow(/muito longa/i);
  });
});
