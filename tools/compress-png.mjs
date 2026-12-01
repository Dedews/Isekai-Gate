// tools/compress-png.mjs — re-encodes a screenshot as an indexed 256-colour PNG, so each hand-in
// screenshot stays under the 256 KiB cap without changing how it looks. Node standard library only.
//
//   node tools/compress-png.mjs in.png out.png

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node tools/compress-png.mjs in.png out.png');
  process.exit(1);
}

// ---------- PNG decode ----------

const raw = readFileSync(input);
if (raw.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
let pos = 8;
let width = 0, height = 0, bitDepth = 0, colorType = 0;
const idat = [];
while (pos < raw.length) {
  const len = raw.readUInt32BE(pos);
  const type = raw.toString('ascii', pos + 4, pos + 8);
  const data = raw.subarray(pos + 8, pos + 8 + len);
  if (type === 'IHDR') {
    width = data.readUInt32BE(0);
    height = data.readUInt32BE(4);
    bitDepth = data[8];
    colorType = data[9];
    if (data[12] !== 0) throw new Error('interlaced PNG not supported');
  } else if (type === 'IDAT') idat.push(data);
  else if (type === 'IEND') break;
  pos += 12 + len;
}
if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
  throw new Error(`unsupported PNG (depth ${bitDepth}, colour type ${colorType})`);
}
const channels = colorType === 6 ? 4 : 3;
const inflated = require_zlib_inflate(Buffer.concat(idat));
const stride = width * channels;

const pixels = Buffer.alloc(width * height * 3);
const prev = Buffer.alloc(stride);
const row = Buffer.alloc(stride);
let off = 0;
for (let y = 0; y < height; y++) {
  const filter = inflated[off++];
  inflated.copy(row, 0, off, off + stride);
  off += stride;
  for (let i = 0; i < stride; i++) {
    const a = i >= channels ? row[i - channels] : 0;
    const b = prev[i];
    const c = i >= channels ? prev[i - channels] : 0;
    let v = row[i];
    switch (filter) {
      case 0: break;
      case 1: v += a; break;
      case 2: v += b; break;
      case 3: v += (a + b) >> 1; break;
      case 4: {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        break;
      }
      default: throw new Error(`bad filter ${filter}`);
    }
    row[i] = v & 0xff;
  }
  for (let x = 0; x < width; x++) {
    const d = (y * width + x) * 3;
    pixels[d] = row[x * channels];
    pixels[d + 1] = row[x * channels + 1];
    pixels[d + 2] = row[x * channels + 2];
  }
  row.copy(prev);
}

function require_zlib_inflate(buf) {
  return inflateSync(buf);
}
import { inflateSync } from 'node:zlib';

// ---------- median-cut palette ----------

const HIST_BITS = 5;
const SHIFT = 8 - HIST_BITS;
const SIDE = 1 << HIST_BITS;
const bins = new Map();
for (let i = 0; i < pixels.length; i += 3) {
  const r = pixels[i] >> SHIFT, g = pixels[i + 1] >> SHIFT, b = pixels[i + 2] >> SHIFT;
  const key = (r << (HIST_BITS * 2)) | (g << HIST_BITS) | b;
  let bin = bins.get(key);
  if (!bin) {
    bin = { r: 0, g: 0, b: 0, n: 0, key };
    bins.set(key, bin);
  }
  bin.r += pixels[i]; bin.g += pixels[i + 1]; bin.b += pixels[i + 2]; bin.n++;
}
const all = [...bins.values()];

function boxStats(boxBins) {
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0, n = 0;
  for (const b of boxBins) {
    const r = b.r / b.n, g = b.g / b.n, bl = b.b / b.n;
    if (r < minR) minR = r; if (r > maxR) maxR = r;
    if (g < minG) minG = g; if (g > maxG) maxG = g;
    if (bl < minB) minB = bl; if (bl > maxB) maxB = bl;
    n += b.n;
  }
  return { minR, maxR, minG, maxG, minB, maxB, n };
}

let boxes = [all];
while (boxes.length < 256) {
  // Split the box with the most pixels times colour spread.
  let best = -1, bestScore = -1;
  for (let i = 0; i < boxes.length; i++) {
    const st = boxStats(boxes[i]);
    const spread = Math.max(st.maxR - st.minR, st.maxG - st.minG, st.maxB - st.minB);
    const score = st.n * spread;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  if (best === -1) break;
  const boxBins = boxes[best];
  if (boxBins.length < 2) break;
  const st = boxStats(boxBins);
  const widest = Math.max(st.maxR - st.minR, st.maxG - st.minG, st.maxB - st.minB);
  const channel = widest === st.maxR - st.minR ? 'r' : widest === st.maxG - st.minG ? 'g' : 'b';
  boxBins.sort((a, b) => a[channel] / a.n - b[channel] / b.n);
  let total = 0;
  for (const b of boxBins) total += b.n;
  let acc = 0, cut = 1;
  for (let i = 0; i < boxBins.length - 1; i++) {
    acc += boxBins[i].n;
    cut = i + 1;
    if (acc >= total / 2) break;
  }
  const left = boxBins.slice(0, cut), right = boxBins.slice(cut);
  if (left.length === 0 || right.length === 0) { boxes.splice(best, 1); continue; }
  boxes.splice(best, 1, left, right);
}

const palette = boxes.map((boxBins) => {
  let r = 0, g = 0, b = 0, n = 0;
  for (const bin of boxBins) { r += bin.r; g += bin.g; b += bin.b; n += bin.n; }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [0, 0, 0];
});

// ---------- nearest-colour lookup table ----------

const LUT_BITS = 5;
const LUT_SIDE = 1 << LUT_BITS;
const LUT_SHIFT = 8 - LUT_BITS;
const lut = new Uint8Array(LUT_SIDE ** 3);
for (let r = 0; r < LUT_SIDE; r++) {
  for (let g = 0; g < LUT_SIDE; g++) {
    for (let b = 0; b < LUT_SIDE; b++) {
      const cr = (r << LUT_SHIFT) + (1 << (LUT_SHIFT - 1));
      const cg = (g << LUT_SHIFT) + (1 << (LUT_SHIFT - 1));
      const cb = (b << LUT_SHIFT) + (1 << (LUT_SHIFT - 1));
      let bestD = Infinity, bestI = 0;
      for (let i = 0; i < palette.length; i++) {
        const [pr, pg, pb] = palette[i];
        const d = (pr - cr) ** 2 + (pg - cg) ** 2 + (pb - cb) ** 2;
        if (d < bestD) { bestD = d; bestI = i; }
      }
      lut[(r << (LUT_BITS * 2)) | (g << LUT_BITS) | b] = bestI;
    }
  }
}

const indexed = Buffer.alloc(width * height);
for (let i = 0, p = 0; i < pixels.length; i += 3, p++) {
  const key = ((pixels[i] >> LUT_SHIFT) << (LUT_BITS * 2))
    | ((pixels[i + 1] >> LUT_SHIFT) << LUT_BITS)
    | (pixels[i + 2] >> LUT_SHIFT);
  indexed[p] = lut[key];
}

// ---------- PNG encode ----------

const table = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 0);
  crc.copy(out, 8 + data.length);
  return out;
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(width, 0);
ihdr.writeUInt32BE(height, 4);
ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const plte = Buffer.alloc(palette.length * 3);
palette.forEach(([r, g, b], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; });

const rawRows = Buffer.alloc(height * (width + 1));
for (let y = 0; y < height; y++) {
  rawRows[y * (width + 1)] = 0;
  indexed.copy(rawRows, y * (width + 1) + 1, y * width, (y + 1) * width);
}

const out = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('PLTE', plte),
  chunk('IDAT', deflateSync(rawRows, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(output, out);
console.log(`${input} ${(readFileSync(input).length / 1024).toFixed(0)} KiB -> ${output} ${(out.length / 1024).toFixed(0)} KiB, ${width}x${height}, ${palette.length} colours`);
