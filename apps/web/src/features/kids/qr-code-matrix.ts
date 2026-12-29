/**
 * Pure TypeScript ISO/IEC 18004 QR Code matrix generator.
 * Supports Byte Mode (UTF-8), Error Correction Level M, Versions 1–10 (up to 213 UTF-8 bytes).
 * Zero runtime dependencies.
 */

export interface QrCodeMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

interface VersionSpecM {
  version: number;
  totalCodewords: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  blocks: ReadonlyArray<readonly [count: number, dataCodewords: number]>;
  alignmentCenters: readonly number[];
}

// ISO/IEC 18004 Table 9 (Error Correction Level M) + Annex E alignment centers
const VERSION_SPECS_M: readonly VersionSpecM[] = [
  {
    version: 1,
    totalCodewords: 26,
    dataCodewords: 16,
    ecCodewordsPerBlock: 10,
    blocks: [[1, 16]],
    alignmentCenters: [],
  },
  {
    version: 2,
    totalCodewords: 44,
    dataCodewords: 28,
    ecCodewordsPerBlock: 16,
    blocks: [[1, 28]],
    alignmentCenters: [6, 18],
  },
  {
    version: 3,
    totalCodewords: 70,
    dataCodewords: 44,
    ecCodewordsPerBlock: 26,
    blocks: [[1, 44]],
    alignmentCenters: [6, 22],
  },
  {
    version: 4,
    totalCodewords: 100,
    dataCodewords: 64,
    ecCodewordsPerBlock: 18,
    blocks: [[2, 32]],
    alignmentCenters: [6, 26],
  },
  {
    version: 5,
    totalCodewords: 134,
    dataCodewords: 86,
    ecCodewordsPerBlock: 24,
    blocks: [[2, 43]],
    alignmentCenters: [6, 30],
  },
  {
    version: 6,
    totalCodewords: 172,
    dataCodewords: 108,
    ecCodewordsPerBlock: 16,
    blocks: [[4, 27]],
    alignmentCenters: [6, 34],
  },
  {
    version: 7,
    totalCodewords: 196,
    dataCodewords: 124,
    ecCodewordsPerBlock: 18,
    blocks: [[4, 31]],
    alignmentCenters: [6, 22, 38],
  },
  {
    version: 8,
    totalCodewords: 242,
    dataCodewords: 154,
    ecCodewordsPerBlock: 22,
    blocks: [
      [2, 38],
      [2, 39],
    ],
    alignmentCenters: [6, 24, 42],
  },
  {
    version: 9,
    totalCodewords: 292,
    dataCodewords: 182,
    ecCodewordsPerBlock: 22,
    blocks: [
      [3, 36],
      [2, 37],
    ],
    alignmentCenters: [6, 26, 46],
  },
  {
    version: 10,
    totalCodewords: 346,
    dataCodewords: 216,
    ecCodewordsPerBlock: 26,
    blocks: [
      [4, 43],
      [1, 44],
    ],
    alignmentCenters: [6, 28, 50],
  },
];

// GF(256) tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return 0;
  }
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function buildReedSolomonGenerator(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = next[j]! ^ poly[j]!;
      next[j + 1] = next[j + 1]! ^ gfMul(poly[j]!, root);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomonRemainder(data: Uint8Array, ecLength: number): Uint8Array {
  const generator = buildReedSolomonGenerator(ecLength);
  const remainder = new Uint8Array(ecLength);

  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i]! ^ remainder[0]!;
    for (let j = 0; j < ecLength - 1; j += 1) {
      remainder[j] = remainder[j + 1]!;
    }
    remainder[ecLength - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLength; j += 1) {
        remainder[j] = remainder[j]! ^ gfMul(generator[j + 1]!, factor);
      }
    }
  }

  return remainder;
}

function selectVersionSpec(byteLength: number): VersionSpecM {
  for (const spec of VERSION_SPECS_M) {
    const charCountBits = spec.version <= 9 ? 8 : 16;
    const requiredBits = 4 + charCountBits + byteLength * 8;
    if (requiredBits <= spec.dataCodewords * 8) {
      return spec;
    }
  }
  throw new Error('URL muito longa para gerar QR Code (máximo de 213 bytes).');
}

function pushBits(bits: number[], value: number, bitCount: number): void {
  for (let i = bitCount - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpecM): Uint8Array {
  const bits: number[] = [];
  const totalDataBits = spec.dataCodewords * 8;

  // Byte mode indicator: 0100
  pushBits(bits, 0b0100, 4);
  // Character count indicator: 8 bits for versions 1-9, 16 bits for version 10+
  pushBits(bits, bytes.length, spec.version <= 9 ? 8 : 16);

  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bits, bytes[i]!, 8);
  }

  // Terminator (up to 4 zero bits)
  const terminatorLength = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < terminatorLength; i += 1) {
    bits.push(0);
  }

  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(spec.dataCodewords);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i += 1) {
    let byteValue = 0;
    for (let b = 0; b < 8; b += 1) {
      byteValue = (byteValue << 1) | bits[i * 8 + b]!;
    }
    codewords[i] = byteValue;
  }

  // Alternating pad bytes 0xEC, 0x11
  let padIndex = 0;
  for (let i = byteCount; i < spec.dataCodewords; i += 1) {
    codewords[i] = padIndex % 2 === 0 ? 0xec : 0x11;
    padIndex += 1;
  }

  return codewords;
}

function buildInterleavedCodewords(dataCodewords: Uint8Array, spec: VersionSpecM): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  let offset = 0;
  for (const [count, blockDataLen] of spec.blocks) {
    for (let i = 0; i < count; i += 1) {
      const slice = dataCodewords.slice(offset, offset + blockDataLen);
      offset += blockDataLen;
      dataBlocks.push(slice);
      ecBlocks.push(computeReedSolomonRemainder(slice, spec.ecCodewordsPerBlock));
    }
  }

  const result = new Uint8Array(spec.totalCodewords);
  let pos = 0;
  const maxDataLen = Math.max(...dataBlocks.map((block) => block.length));

  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        result[pos] = block[i]!;
        pos += 1;
      }
    }
  }

  for (let i = 0; i < spec.ecCodewordsPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      result[pos] = ec[i]!;
      pos += 1;
    }
  }

  return result;
}

function computeFormatBitsM(maskPattern: number): number {
  // Error correction level M indicator = 0b00
  const data = (0b00 << 3) | (maskPattern & 0b111);
  let remainder = data << 10;
  const generator = 0b10100110111; // 0x537
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((remainder >>> bit) & 1) {
      remainder ^= generator << (bit - 10);
    }
  }
  return ((data << 10) | remainder) ^ 0b101010000010010; // 0x5412
}

function computeVersionBits(version: number): number {
  let remainder = version << 12;
  const generator = 0b1111100100101; // 0x1f25
  for (let bit = 17; bit >= 12; bit -= 1) {
    if ((remainder >>> bit) & 1) {
      remainder ^= generator << (bit - 12);
    }
  }
  return (version << 12) | remainder;
}

function setModule(
  modules: boolean[][],
  isFunction: boolean[][],
  row: number,
  col: number,
  dark: boolean,
): void {
  modules[row]![col] = dark;
  isFunction[row]![col] = true;
}

function drawFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  topRow: number,
  leftCol: number,
): void {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = topRow + dr;
      const c = leftCol + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) {
        continue;
      }
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setModule(modules, isFunction, r, c, inOuter && (onBorder || inCenter));
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number,
): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      setModule(modules, isFunction, centerRow + dr, centerCol + dc, dist !== 1);
    }
  }
}

function drawFunctionPatterns(
  modules: boolean[][],
  isFunction: boolean[][],
  spec: VersionSpecM,
): void {
  const size = modules.length;

  // Timing patterns
  for (let i = 0; i < size; i += 1) {
    setModule(modules, isFunction, 6, i, i % 2 === 0);
    setModule(modules, isFunction, i, 6, i % 2 === 0);
  }

  // Three finder patterns + separators
  drawFinderPattern(modules, isFunction, 0, 0);
  drawFinderPattern(modules, isFunction, 0, size - 7);
  drawFinderPattern(modules, isFunction, size - 7, 0);

  // Alignment patterns (skipping those overlapping finder corners)
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const isTopLeft = i === 0 && j === 0;
      const isTopRight = i === 0 && j === centers.length - 1;
      const isBottomLeft = i === centers.length - 1 && j === 0;
      if (isTopLeft || isTopRight || isBottomLeft) {
        continue;
      }
      drawAlignmentPattern(modules, isFunction, centers[i]!, centers[j]!);
    }
  }

  // Reserve format info modules + mandatory dark module
  drawFormatBits(modules, isFunction, 0);

  // Version info blocks (versions >= 7)
  if (spec.version >= 7) {
    const bits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = Boolean((bits >>> i) & 1);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setModule(modules, isFunction, a, b, dark);
      setModule(modules, isFunction, b, a, dark);
    }
  }
}

function drawFormatBits(modules: boolean[][], isFunction: boolean[][], maskPattern: number): void {
  const size = modules.length;
  const bits = computeFormatBitsM(maskPattern);

  // Copy 1: around top-left finder (bits 14..0)
  const topLeftCoords: Array<readonly [number, number]> = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];

  for (let i = 0; i < 15; i += 1) {
    const dark = Boolean((bits >>> (14 - i)) & 1);
    const [r, c] = topLeftCoords[i]!;
    setModule(modules, isFunction, r, c, dark);
  }

  // Copy 2: bottom-left vertical (bits 14..8) + dark module + top-right horizontal (bits 7..0)
  for (let i = 0; i < 7; i += 1) {
    const dark = Boolean((bits >>> (14 - i)) & 1);
    setModule(modules, isFunction, size - 1 - i, 8, dark);
  }
  setModule(modules, isFunction, size - 8, 8, true);
  for (let i = 0; i < 8; i += 1) {
    const dark = Boolean((bits >>> (7 - i)) & 1);
    setModule(modules, isFunction, 8, size - 8 + i, dark);
  }
}

function placeCodewords(
  modules: boolean[][],
  isFunction: boolean[][],
  codewords: Uint8Array,
): void {
  const size = modules.length;
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) {
      rightCol = 5;
    }
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const col = rightCol - dc;
        if (isFunction[row]![col]) {
          continue;
        }
        let dark = false;
        if (bitIndex < totalBits) {
          dark = Boolean((codewords[bitIndex >>> 3]! >>> (7 - (bitIndex & 7))) & 1);
          bitIndex += 1;
        }
        modules[row]![col] = dark;
      }
    }
    upward = !upward;
  }
}

function shouldFlipForMask(maskPattern: number, row: number, col: number): boolean {
  switch (maskPattern) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function applyMask(
  modules: boolean[][],
  isFunction: boolean[][],
  maskPattern: number,
): boolean[][] {
  const size = modules.length;
  const masked: boolean[][] = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (__, col) => {
      const current = modules[row]![col]!;
      if (isFunction[row]![col]) {
        return current;
      }
      return shouldFlipForMask(maskPattern, row, col) ? !current : current;
    }),
  );
  // Update format info bits for this mask pattern
  const dummyFn = isFunction.map((r) => [...r]);
  drawFormatBits(masked, dummyFn, maskPattern);
  return masked;
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: runs of 5+ same-color modules in rows and columns
  for (let row = 0; row < size; row += 1) {
    let runColor = modules[row]![0]!;
    let runLength = 1;
    for (let col = 1; col < size; col += 1) {
      const cell = modules[row]![col]!;
      if (cell === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) {
          penalty += 3 + (runLength - 5);
        }
        runColor = cell;
        runLength = 1;
      }
    }
    if (runLength >= 5) {
      penalty += 3 + (runLength - 5);
    }
  }

  for (let col = 0; col < size; col += 1) {
    let runColor = modules[0]![col]!;
    let runLength = 1;
    for (let row = 1; row < size; row += 1) {
      const cell = modules[row]![col]!;
      if (cell === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) {
          penalty += 3 + (runLength - 5);
        }
        runColor = cell;
        runLength = 1;
      }
    }
    if (runLength >= 5) {
      penalty += 3 + (runLength - 5);
    }
  }

  // Rule 2: 2x2 blocks of same color
  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const c = modules[row]![col]!;
      if (
        c === modules[row]![col + 1] &&
        c === modules[row + 1]![col] &&
        c === modules[row + 1]![col + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 with 4 light modules on either side
  const patternA = [true, false, true, true, true, false, true, false, false, false, false];
  const patternB = [false, false, false, false, true, false, true, true, true, false, true];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col <= size - 11; col += 1) {
      let matchA = true;
      let matchB = true;
      for (let k = 0; k < 11; k += 1) {
        const cell = modules[row]![col + k]!;
        if (cell !== patternA[k]) matchA = false;
        if (cell !== patternB[k]) matchB = false;
        if (!matchA && !matchB) break;
      }
      if (matchA) penalty += 40;
      if (matchB) penalty += 40;
    }
  }

  for (let col = 0; col < size; col += 1) {
    for (let row = 0; row <= size - 11; row += 1) {
      let matchA = true;
      let matchB = true;
      for (let k = 0; k < 11; k += 1) {
        const cell = modules[row + k]![col]!;
        if (cell !== patternA[k]) matchA = false;
        if (cell !== patternB[k]) matchB = false;
        if (!matchA && !matchB) break;
      }
      if (matchA) penalty += 40;
      if (matchB) penalty += 40;
    }
  }

  // Rule 4: dark module balance
  let darkCount = 0;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (modules[row]![col]) {
        darkCount += 1;
      }
    }
  }
  const total = size * size;
  const percentDeviation = Math.abs((darkCount * 100) / total - 50);
  penalty += Math.floor(percentDeviation / 5) * 10;

  return penalty;
}

export function encodeQrCodeMatrix(text: string): QrCodeMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersionSpec(bytes.length);
  const size = 17 + spec.version * 4;

  const dataCodewords = encodeDataCodewords(bytes, spec);
  const interleaved = buildInterleavedCodewords(dataCodewords, spec);

  const baseModules: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  drawFunctionPatterns(baseModules, isFunction, spec);
  placeCodewords(baseModules, isFunction, interleaved);

  let bestModules = applyMask(baseModules, isFunction, 0);
  let bestPenalty = evaluatePenalty(bestModules);

  for (let mask = 1; mask <= 7; mask += 1) {
    const candidate = applyMask(baseModules, isFunction, mask);
    const score = evaluatePenalty(candidate);
    if (score < bestPenalty) {
      bestPenalty = score;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size,
    modules: bestModules,
  };
}

export function qrMatrixToSvgMarkup(
  matrix: QrCodeMatrix,
  options?: { quietZone?: number; fgColor?: string; bgColor?: string },
): string {
  const quietZone = options?.quietZone ?? 4;
  const fgColor = options?.fgColor ?? '#0f172a';
  const bgColor = options?.bgColor ?? '#ffffff';
  const totalSize = matrix.size + quietZone * 2;
  const pathParts: string[] = [];

  for (let row = 0; row < matrix.size; row += 1) {
    const y = row + quietZone;
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.modules[row]![col]) {
        pathParts.push(`M${col + quietZone},${y}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" shape-rendering="crispEdges"><rect width="${totalSize}" height="${totalSize}" fill="${bgColor}"/><path d="${pathParts.join('')}" fill="${fgColor}"/></svg>`;
}
