// Self-contained, zero-dependency QR Code SVG generator (ISO/IEC 18004, Byte mode, ECC Level M, Versions 1-7).
// No external CDN or network access required.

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

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

// Level M specifications for Versions 1-7 (Byte mode max bytes = dataCodewords - 2)
const VERSIONS_M: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: 1, align: [] },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] },
  { version: 7, size: 45, dataCodewords: 124, ecPerBlock: 18, blocks: 4, align: [6, 22, 38] },
];

// Precomputed 15-bit format strings for ECC Level M (00) + mask 0..7, XORed with 0x5412
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0
];

// 18-bit version info for Version 7
const VERSION_INFO_7 = 0x07c94;

function encodeDataBits(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  // Byte mode indicator: 0100
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  // Terminator (up to 4 zeros)
  const totalBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    codewords[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataCodewords; i++, p ^= 1) {
    codewords[i] = padBytes[p];
  }

  // Split into blocks, compute RS ECC, interleave
  const blockLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = codewords.slice(b * blockLen, (b + 1) * blockLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }

  const finalBytes: number[] = [];
  for (let i = 0; i < blockLen; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
  }
  return new Uint8Array(finalBytes);
}

function buildMatrix(bytes: Uint8Array): { size: number; modules: Uint8Array } {
  const spec = VERSIONS_M.find((v) => bytes.length <= v.dataCodewords - 2);
  if (!spec) throw new Error("QR payload too long (max 122 bytes)");

  const n = spec.size;
  const grid = new Int8Array(n * n).fill(-1); // -1 = unset, 0 = light, 1 = dark
  const reserved = new Uint8Array(n * n);

  const setModule = (r: number, c: number, val: number, isReserved = true) => {
    grid[r * n + c] = val;
    if (isReserved) reserved[r * n + c] = 1;
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inOuter && (onBorder || inInner) ? 1 : 0);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    setModule(6, i, bit);
    setModule(i, 6, bit);
  }

  // Alignment patterns
  for (const r0 of spec.align) {
    for (const c0 of spec.align) {
      if (reserved[r0 * n + c0]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setModule(r0 + dr, c0 + dc, dark ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info + dark module
  setModule(n - 8, 8, 1);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      if (!reserved[8 * n + i]) setModule(8, i, 0);
      if (!reserved[i * n + 8]) setModule(i, 8, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    setModule(8, n - 1 - i, 0);
    if (i < 7) setModule(n - 1 - i, 8, 0);
  }

  // Version 7 info blocks
  if (spec.version === 7) {
    for (let i = 0; i < 18; i++) {
      const bit = (VERSION_INFO_7 >> i) & 1;
      const a = Math.floor(i / 3), b = i % 3;
      setModule(a, n - 11 + b, bit);
      setModule(n - 11 + b, a, bit);
    }
  }

  // Place data bits (zigzag right-to-left, skipping col 6)
  const codewords = encodeDataBits(bytes, spec);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let up = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = up ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = right - dc;
        if (!reserved[r * n + c]) {
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          grid[r * n + c] = bit;
        }
      }
    }
    up = !up;
  }

  // Evaluate all 8 masks and pick lowest penalty
  const maskFn = (m: number, r: number, c: number): boolean => {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
  };

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestGrid = new Uint8Array(n * n);

  for (let m = 0; m < 8; m++) {
    const candidate = new Uint8Array(n * n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const idx = r * n + c;
        candidate[idx] = reserved[idx] ? grid[idx] : (grid[idx] ^ (maskFn(m, r, c) ? 1 : 0));
      }
    }
    const fmt = FORMAT_BITS_M[m];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      if (i < 6) candidate[8 * n + i] = bit;
      else if (i < 8) candidate[8 * n + i + 1] = bit;
      else candidate[(14 - i) * n + 8] = bit;

      if (i < 8) candidate[(n - 1 - i) * n + 8] = bit;
      else candidate[8 * n + (n - 15 + i)] = bit;
    }

    // Simple N1 + N3 penalty check
    let penalty = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (candidate[r * n + c] === candidate[r * n + c - 1]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty++;
        } else run = 1;
      }
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (candidate[r * n + c] === candidate[(r - 1) * n + c]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty++;
        } else run = 1;
      }
    }
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = m;
      bestGrid = candidate;
    }
  }

  void bestMask;
  return { size: n, modules: bestGrid };
}

export function generateQrSvg(text: string, sizePx = 220): string {
  const bytes = new TextEncoder().encode(text);
  const { size, modules } = buildMatrix(bytes);
  const quiet = 2;
  const total = size + quiet * 2;
  let d = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r * size + c]) {
        d += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="UPI Payment QR Code"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${d}" fill="#0F172A"/></svg>`;
}
