// Self-contained, zero-dependency barcode SVG generator (EAN-13 and Code 128B).
// No external CDN or network access required.

const EAN_PARITY: ReadonlyArray<string> = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

const EAN_L: ReadonlyArray<string> = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];

const EAN_G: ReadonlyArray<string> = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];

const EAN_R: ReadonlyArray<string> = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];

// Code 128 symbol bar/space widths (values 0..106)
const CODE128_WIDTHS: ReadonlyArray<string> = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function ean13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

export function normalizeEan13(raw: string): string | null {
  const digits = raw.trim();
  if (/^\d{12}$/.test(digits)) {
    return digits + String(ean13CheckDigit(digits));
  }
  if (/^\d{13}$/.test(digits)) {
    const expected = ean13CheckDigit(digits.slice(0, 12));
    return Number(digits[12]) === expected ? digits : null;
  }
  return null;
}

export function encodeEan13Modules(ean13: string): string {
  const parity = EAN_PARITY[Number(ean13[0])];
  let bits = "101";
  for (let i = 1; i <= 6; i++) {
    const d = Number(ean13[i]);
    bits += parity[i - 1] === "L" ? EAN_L[d] : EAN_G[d];
  }
  bits += "01010";
  for (let i = 7; i <= 12; i++) {
    bits += EAN_R[Number(ean13[i])];
  }
  bits += "101";
  return bits;
}

function widthsToBits(widths: string): string {
  let out = "";
  for (let i = 0; i < widths.length; i++) {
    const count = Number(widths[i]);
    out += (i % 2 === 0 ? "1" : "0").repeat(count);
  }
  return out;
}

export function encodeCode128BModules(text: string): string {
  const values: number[] = [104]; // Start Code B
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new Error(`Unsupported Code 128B character code: ${code}`);
    }
    values.push(code - 32);
  }
  let checksum = values[0];
  for (let i = 1; i < values.length; i++) {
    checksum += i * values[i];
  }
  values.push(checksum % 103);
  values.push(106); // Stop
  return values.map((v) => widthsToBits(CODE128_WIDTHS[v])).join("");
}

export interface BarcodeSvgOptions {
  barHeight?: number;
  quietZone?: number;
  showText?: boolean;
}

export interface BarcodeSvgResult {
  svg: string;
  format: "EAN13" | "CODE128";
  normalized: string;
}

function buildBarRuns(bits: string): Array<{ x: number; w: number }> {
  const runs: Array<{ x: number; w: number }> = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      const start = i;
      while (i < bits.length && bits[i] === "1") i++;
      runs.push({ x: start, w: i - start });
    } else {
      i++;
    }
  }
  return runs;
}

export function generateBarcodeSvg(value: string, options: BarcodeSvgOptions = {}): BarcodeSvgResult {
  const trimmed = String(value || "").trim();
  if (!trimmed) {
    throw new Error("Barcode value is required");
  }

  const barHeight = Math.max(20, Math.round(options.barHeight ?? 44));
  const quietZone = Math.max(4, Math.round(options.quietZone ?? 9));
  const showText = options.showText !== false;

  const ean = normalizeEan13(trimmed);
  if (ean) {
    const bits = encodeEan13Modules(ean);
    const guardExt = showText ? 6 : 0;
    const textH = showText ? 12 : 0;
    const totalW = bits.length + quietZone * 2;
    const totalH = barHeight + textH;
    const rects = buildBarRuns(bits)
      .map((r) => {
        const isGuard =
          r.x < 3 ||
          (r.x >= 45 && r.x < 50) ||
          r.x >= 92;
        const h = isGuard ? barHeight + guardExt : barHeight;
        return `<rect x="${r.x + quietZone}" y="0" width="${r.w}" height="${h}"/>`;
      })
      .join("");

    const textY = barHeight + 10;
    const textSvg = showText
      ? `<g font-family="ui-monospace,monospace" font-size="9" font-weight="600" fill="#0F172A">` +
        `<text x="${quietZone - 1}" y="${textY}" text-anchor="end">${ean[0]}</text>` +
        `<text x="${quietZone + 24}" y="${textY}" text-anchor="middle">${ean.slice(1, 7)}</text>` +
        `<text x="${quietZone + 71}" y="${textY}" text-anchor="middle">${ean.slice(7, 13)}</text>` +
        `</g>`
      : "";

    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Barcode ${escXml(ean)}">` +
      `<rect width="${totalW}" height="${totalH}" fill="#FFFFFF"/>` +
      `<g fill="#000000">${rects}</g>` +
      textSvg +
      `</svg>`;

    return { svg, format: "EAN13", normalized: ean };
  }

  // Fallback: Code 128B (supports SKU / alphanumeric values)
  const sanitized = trimmed.replace(/[^\x20-\x7e]/g, "?");
  const bits = encodeCode128BModules(sanitized);
  const textH = showText ? 12 : 0;
  const totalW = bits.length + quietZone * 2;
  const totalH = barHeight + textH;
  const rects = buildBarRuns(bits)
    .map((r) => `<rect x="${r.x + quietZone}" y="0" width="${r.w}" height="${barHeight}"/>`)
    .join("");
  const textSvg = showText
    ? `<text x="${totalW / 2}" y="${barHeight + 10}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.5" font-weight="600" fill="#0F172A">${escXml(sanitized)}</text>`
    : "";

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Barcode ${escXml(sanitized)}">` +
    `<rect width="${totalW}" height="${totalH}" fill="#FFFFFF"/>` +
    `<g fill="#000000">${rects}</g>` +
    textSvg +
    `</svg>`;

  return { svg, format: "CODE128", normalized: sanitized };
}
