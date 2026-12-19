// The three Look pictures, and the lines of the rolling Watch picture. Each returns a picture:
//   { w, h, sx, px: Uint32Array of 0xAABBGGRR, c2b: byte under each pixel (-1 for none),
//     rect: Float32Array, x y w h of each byte's cell (-1 where not drawn) }
// sx is how much wider than tall each pixel is shown.
import { TV } from './tv.js';

const BLACK = 0xff000000;

export function picture(w, h, sx, nbytes) {
  return { w, h, sx, px: new Uint32Array(w * h).fill(BLACK), c2b: new Int32Array(w * h).fill(-1), rect: new Float32Array(nbytes * 4).fill(-1) };
}
const put = (L, x, y, c, g) => { const k = y * L.w + x; L.px[k] = c; L.c2b[k] = g; };
const cell = (L, g, x, y, w, h) => L.rect.set([x, y, w, h], g * 4);

// Hilbert curve: position d along the curve to x, y in an n x n square (n a power of two).
export function hilbert(n, d) {
  let x = 0, y = 0;
  for (let s = 1, t = d; s < n; s *= 2, t >>= 2) {
    const rx = 1 & (t >> 1), ry = 1 & (t ^ rx);
    if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; }
    x += s * rx; y += s * ry;
  }
  return [x, y];
}

// Places pieces left to right, wrapping at a width budget.
function arrange(ws, hs, gap, budget) {
  const pos = []; let x = 0, y = 0, rowH = 0, W = 0;
  ws.forEach((w, k) => {
    if (x > 0 && x + w > budget) { x = 0; y += rowH + gap; rowH = 0; }
    pos.push([x, y]); x += w + gap; rowH = Math.max(rowH, hs[k]); W = Math.max(W, x - gap);
  });
  return { pos, W, H: y + rowH };
}

// One cell a byte, in the colour a colour register would show: palette entry byte >> 1.
export function colourMap(f, pal, { layout = 'hil' } = {}) {
  const b = f.bytes;
  const lay = f.pieces.map((p) => {
    if (layout !== 'hil') return { w: 64, h: Math.ceil(p.len / 64), at: (i) => [i % 64, Math.floor(i / 64)] };
    let s = 1; while (4 * s * s <= p.len) s *= 2;       // the largest square that fits, stacked
    const bl = s * s;
    return { w: s, h: s * Math.ceil(p.len / bl), at: (i) => { const [x, y] = hilbert(s, i % bl); return [x, y + s * Math.floor(i / bl)]; } };
  });
  const np = f.pieces.length, cols = np <= 4 ? np : np <= 8 ? 4 : 8;
  const A = arrange(lay.map((l) => l.w), lay.map((l) => l.h), 2, lay[0].w * cols + 2 * (cols - 1));
  const L = picture(A.W, A.H, 1, b.length);
  f.pieces.forEach((p, k) => {
    const [ox, oy] = A.pos[k];
    for (let i = 0; i < p.len; i++) { const [x, y] = lay[k].at(i), g = p.off + i; put(L, ox + x, oy + y, pal[b[g] >> 1], g); cell(L, g, ox + x, oy + y, 1, 1); }
  });
  return L;
}

// Each byte a row of 8 pixels, bit 7 on the left, as GRP0 draws it; columns of `height` bytes.
export function spriteStrip(f, pal, { height = 128, flip = false, wide = true, colour = 15 } = {}) {
  const b = f.bytes, bw = wide ? 2 : 1, cw = 8 * bw, gap = 2, fg = pal[colour], dim = 0xff5a5450;
  const lay = f.pieces.map((p) => { const nc = Math.ceil(p.len / height); return { w: nc * (cw + gap) - gap, h: height }; });
  const A = arrange(lay.map((l) => l.w), lay.map((l) => l.h), 10, Math.max(lay[0].w, 1100));
  const L = picture(A.W, A.H, 1, b.length); L.px.fill(0xff0b0908);
  f.pieces.forEach((p, k) => {
    const [ox, oy] = A.pos[k];
    for (let i = 0; i < p.len; i++) {
      const c = Math.floor(i / height); let r = i % height;
      if (flip) r = Math.min(height, p.len - c * height) - 1 - r;
      const g = p.off + i, v = b[g], x0 = ox + c * (cw + gap), y = oy + r, on = f.unused[g] ? dim : fg;
      for (let bit = 0; bit < 8; bit++) for (let q = 0; q < bw; q++) put(L, x0 + bit * bw + q, y, v & (0x80 >> bit) ? on : BLACK, g);
      cell(L, g, x0, y, cw, 1);
    }
  });
  return L;
}

// One TV line from `bpl` bytes at `base`: COLUBK, COLUPF, PF0, PF1, PF2 (or COLUBK alone).
// The playfield is 20 blocks of 4 pixels: PF0 bits 4-7, PF1 bits 7-0, PF2 bits 0-7; the right
// half repeats the left, or mirrors it (CTRLPF bit 0). Returns the byte that drew each pixel.
export function tvLine(px, row, b, base, bpl, mirror, pal, src) {
  const n = b.length;
  if (base < 0 || base >= n) { px.fill(BLACK, row, row + 160); src?.fill(-1, row, row + 160); return; }
  const bg = pal[b[base] >> 1];
  if (bpl === 1) { px.fill(bg, row, row + 160); src?.fill(base, row, row + 160); return; }
  const pf = pal[(b[base + 1] ?? 0) >> 1], p0 = b[base + 2] ?? 0, p1 = b[base + 3] ?? 0, p2 = b[base + 4] ?? 0;
  for (let x = 0; x < 160; x++) {
    const blk = x >> 2, j = blk < 20 ? blk : mirror ? 39 - blk : blk - 20;
    const [on, from] = j < 4 ? [p0 & (0x10 << j), 2] : j < 12 ? [p1 & (0x80 >> (j - 4)), 3] : [p2 & (1 << (j - 12)), 4];
    px[row + x] = on ? pf : bg;
    if (src) src[row + x] = on ? Math.min(base + from, n - 1) : base;
  }
}

export function tvFrameCount(f, tv, bgOnly) { return Math.max(1, Math.ceil(f.bytes.length / ((bgOnly ? 1 : 5) * TV[tv].visible))); }

// What the bytes would put on screen if a program sent them straight to the TIA, a frame at a time.
export function tvFrame(f, pal, tv, { bgOnly = false, mirror = false, frame = 0 } = {}) {
  const H = TV[tv].visible, bpl = bgOnly ? 1 : 5, bpf = bpl * H, start = frame * bpf;
  const L = picture(160, H, 2, f.bytes.length);
  for (let y = 0; y < H; y++) tvLine(L.px, y * 160, f.bytes, start + y * bpl, bpl, mirror, pal, L.c2b);
  L.tv = { bpl, bpf, H, frame };
  return L;
}

// The rolling picture: TV lines with the line holding byte `cur` in the middle of the screen.
export function watchPixels(f, pal, tv, cur, { bpl = 5, mirror = false } = {}) {
  const H = TV[tv].visible, px = new Uint32Array(160 * H), top = Math.floor(Math.max(0, cur) / bpl) - (H >> 1);
  for (let y = 0; y < H; y++) tvLine(px, y * 160, f.bytes, (top + y) * bpl, bpl, mirror, pal);
  return px;
}
