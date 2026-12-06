export const QR_PREFIX = 'TF1:ORD:';

export function formatOrderQrPayload(orderNumber: string): string {
  return `${QR_PREFIX}${orderNumber.trim().toUpperCase()}`;
}

/**
 * Parses a scanned QR payload or manual order number into a normalized ORD-XXXXXX code.
 * Rejects URLs, scripts, and malformed strings.
 */
export function parseOrderQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (/^(https?:|javascript:|data:|mailto:)/i.test(trimmed)) return null;
  const upper = trimmed.toUpperCase();
  if (upper.startsWith(QR_PREFIX)) {
    const code = upper.slice(QR_PREFIX.length).trim();
    return /^ORD-\d{4,12}$/.test(code) ? code : null;
  }
  return /^ORD-\d{4,12}$/.test(upper) ? upper : null;
}

// Minimal ISO/IEC 18004 QR Code encoder (Version 2-M, 25x25, up to 26 bytes in Byte mode).
// Sufficient for TF1:ORD:ORD-000001..ORD-999999999999 (19-24 ASCII bytes).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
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

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return res.slice(data.length);
}

// Version 2-M: total 44 codewords = 28 data + 16 EC, size = 25x25, alignment at (18, 18).
const SIZE = 25;
const DATA_CW = 28;
const EC_CW = 16;

function encodeDataCodewords(bytes: Uint8Array): Uint8Array {
  if (bytes.length > 26) throw new Error('El código excede la capacidad del QR.');
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = DATA_CW * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const out = new Uint8Array(DATA_CW);
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    out[i >> 3] = byte;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length >> 3, p = 0; i < DATA_CW; i++, p ^= 1) out[i] = pads[p];
  return out;
}

function buildMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const data = encodeDataCodewords(bytes);
  const ec = rsRemainder(data, EC_CW);
  const all = new Uint8Array(DATA_CW + EC_CW);
  all.set(data);
  all.set(ec, DATA_CW);

  const grid: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const fixed: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      grid[r][c] = val;
      fixed[r][c] = true;
    }
  };
  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(top + r, left + c, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, SIZE - 7);
  placeFinder(SIZE - 7, 0);

  // Alignment pattern at (18, 18) for Version 2
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      setFixed(18 + r, 18 + c, Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0));
    }
  }
  // Timing patterns
  for (let i = 8; i < SIZE - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }
  // Dark module & reserve format info
  setFixed(SIZE - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!fixed[8][i]) setFixed(8, i, false);
    if (!fixed[i][8]) setFixed(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!fixed[8][SIZE - 1 - i]) setFixed(8, SIZE - 1 - i, false);
    if (!fixed[SIZE - 1 - i][8]) setFixed(SIZE - 1 - i, 8, false);
  }

  // Place data + EC bits using mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = all.length * 8;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((SIZE - 1 - right) >> 1) % 2 === 0;
    for (let step = 0; step < SIZE; step++) {
      const r = upward ? SIZE - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!fixed[r][c]) {
          const bit = bitIdx < totalBits ? ((all[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1 : false;
          bitIdx++;
          grid[r][c] = ((r + c) % 2 === 0) ? !bit : bit;
        }
      }
    }
  }

  // Format info for ECC M (00) + Mask 0 (000) -> 5-bit data 00000 -> BCH+mask = 0x5412 (101010000010010)
  const fmt = 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    if (i < 6) grid[i][8] = bit;
    else if (i < 8) grid[i + 1][8] = bit;
    else if (i === 8) grid[8][7] = bit;
    else grid[8][14 - i] = bit;
    if (i < 8) grid[8][SIZE - 1 - i] = bit;
    else grid[SIZE - 15 + i][8] = bit;
  }

  return grid.map(row => row.map(Boolean));
}

export function renderQrSvgDataUri(text: string): string {
  const matrix = buildMatrix(text);
  const quiet = 4;
  const dim = SIZE + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (matrix[r][c]) rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><g fill="#111">${rects.join('')}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

