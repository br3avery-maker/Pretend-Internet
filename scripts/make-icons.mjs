// Generates the PWA PNG icons with no dependencies.
// Shapes match assets/icon.svg, drawn in a 512-unit space.
import { writeFileSync, mkdirSync } from 'node:fs';
import zlib from 'node:zlib';

const COLORS = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  pink: [255, 20, 147],
};

function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - (hw - r);
  const dy = Math.abs(y - cy) - (hh - r);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

const SEGMENTS = [
  [256, 74, 108, 196], [256, 74, 404, 196],
  [108, 196, 108, 408], [404, 196, 404, 408],
  [108, 408, 404, 408],
  [256, 232, 256, 344],
  [208, 264, 236, 264], [208, 292, 236, 292],
  [276, 264, 304, 264], [276, 292, 304, 292],
];

function sample(x, y) {
  let color = COLORS.black;
  let d = sdRoundRect(x, y, 256, 256, 256, 256, 0);
  if (d > 0) return null;
  const roof = Math.min(...SEGMENTS.slice(0, 5).map(([ax, ay, bx, by]) => sdSegment(x, y, ax, ay, bx, by))) - 11;
  if (roof <= 0) color = COLORS.white;
  if (sdRoundRect(x, y, 256, 288, 70, 60, 10) <= 0) color = COLORS.pink;
  const strokes = Math.min(...SEGMENTS.slice(5, 7).map(([ax, ay, bx, by]) => sdSegment(x, y, ax, ay, bx, by))) - 7;
  const ticks = Math.min(...SEGMENTS.slice(7).map(([ax, ay, bx, by]) => sdSegment(x, y, ax, ay, bx, by))) - 6;
  if (Math.min(strokes, ticks) <= 0) color = COLORS.black;
  if (Math.hypot(x - 352, y - 126) <= 18) color = COLORS.pink;
  return color;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function renderPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = 512 / size;
  const sub = [1 / 6, 3 / 6, 5 / 6];
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1);
    raw[row] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (const oy of sub) {
        for (const ox of sub) {
          const c = sample((px + ox) * scale, (py + oy) * scale);
          if (c) { r += c[0]; g += c[1]; b += c[2]; n++; }
        }
      }
      const at = row + 1 + px * 4;
      raw[at] = n ? Math.round(r / n) : 0;
      raw[at + 1] = n ? Math.round(g / n) : 0;
      raw[at + 2] = n ? Math.round(b / n) : 0;
      raw[at + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../assets/', import.meta.url), { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(new URL(`../assets/icon-${size}.png`, import.meta.url), renderPng(size));
}
console.log('Wrote assets/icon-192.png and assets/icon-512.png');
