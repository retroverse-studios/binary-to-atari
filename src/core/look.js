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

// Which pieces a picture shows, and how many sit side by side. `pieces`:
//   row    all of them, up to 8 across (the first prototype's layout)
//   grid   all of them in a square: 4 pieces 2 x 2, 8 pieces 3 x 3, 16 pieces 4 x 4
//   one    only piece `one`
//   blend  every piece drawn on top of the others, as one picture the size of a piece
function shown(f, pieces, one) {
  const np = f.pieces.length;
  if (pieces === 'one') return { ks: [Math.min(Math.max(0, one), np - 1)], cols: 1 };
  if (pieces === 'blend') return { ks: [0], cols: 1, blend: np > 1 };
  return { ks: f.pieces.map((_, k) => k), cols: pieces === 'grid' ? Math.ceil(Math.sqrt(np)) : np <= 4 ? np : np <= 8 ? 4 : 8 };
}

// For a blend: the bytes at offset i of every piece that is long enough.
const column = (f, i) => f.pieces.filter((p) => i < p.len).map((p) => f.bytes[p.off + i]);
const mix = (cs) => {
  let r = 0, g = 0, b = 0; for (const c of cs) { r += c & 255; g += (c >>> 8) & 255; b += (c >>> 16) & 255; }
  const n = cs.length; return (0xff000000 | (Math.round(b / n) << 16) | (Math.round(g / n) << 8) | Math.round(r / n)) >>> 0;
};
const dim = (c) => (((c >>> 2) & 0x3f3f3f) | 0xff000000) >>> 0;

// Marking code and data (kind: from trace.js, 0 data, 1 and 2 code). 'tint' mixes each cell
// with blue for code and amber for data; 'data' dims the code so pictures and tables stand out.
const BLUE = 0xffd57b3a, AMBER = 0xff3da3e8;
const blend2 = (a, b) => mix([a, b]);
function marked(c, g, kind, mark, unused) {
  if (!kind || mark === 'none' || unused) return c;
  const code = kind[g] > 0;
  if (mark === 'tint') return blend2(c, code ? BLUE : AMBER);
  if (mark === 'data' && code) return dim(dim(c) | 0x00202020);
  return c;
}
const same = (vs) => vs.every((v) => v === vs[0]);

// One cell a byte, in the colour a colour register would show: palette entry byte >> 1.
// A blend shows each cell in the average of the pieces' colours; with `dimShared`, cells where
// every piece holds the same byte are dimmed, so what differs between banks stands out.
export function colourMap(f, pal, { layout = 'hil', pieces = 'row', one = 0, dimShared = false, kind = null, mark = 'none' } = {}) {
  const b = f.bytes, S = shown(f, pieces, one);
  const lay = S.ks.map((k) => {
    const p = f.pieces[k];
    if (layout !== 'hil') return { w: 64, h: Math.ceil(p.len / 64), at: (i) => [i % 64, Math.floor(i / 64)] };
    let s = 1; while (4 * s * s <= p.len) s *= 2;       // the largest square that fits, stacked
    const bl = s * s;
    return { w: s, h: s * Math.ceil(p.len / bl), at: (i) => { const [x, y] = hilbert(s, i % bl); return [x, y + s * Math.floor(i / bl)]; } };
  });
  const A = arrange(lay.map((l) => l.w), lay.map((l) => l.h), 2, lay[0].w * S.cols + 2 * (S.cols - 1));
  const L = picture(A.W, A.H, 1, b.length);
  S.ks.forEach((k, j) => {
    const p = f.pieces[k], [ox, oy] = A.pos[j];
    for (let i = 0; i < p.len; i++) {
      const [x, y] = lay[j].at(i), g = p.off + i;
      if (!S.blend) { put(L, ox + x, oy + y, marked(pal[b[g] >> 1], g, kind, mark, f.unused[g]), g); cell(L, g, ox + x, oy + y, 1, 1); continue; }
      const vs = column(f, i), c = mix(vs.map((v) => pal[v >> 1]));
      put(L, ox + x, oy + y, dimShared && same(vs) ? dim(c) : c, g);
      for (const q of f.pieces) if (i < q.len) cell(L, q.off + i, ox + x, oy + y, 1, 1);
    }
  });
  return L;
}

// Each byte a row of 8 pixels, bit 7 on the left, as GRP0 draws it; columns of `height` bytes.
// A blend lights each pixel by how many pieces have that bit set.
export function spriteStrip(f, pal, { height = 128, flip = false, wide = true, colour = 15, pieces = 'row', one = 0, dimShared = false, kind = null, mark = 'none', shift = 0 } = {}) {
  const b = f.bytes, bw = wide ? 2 : 1, cw = 8 * bw, gap = 2, fg = pal[colour], dimc = 0xff5a5450, S = shown(f, pieces, one);
  // shift: the byte of each piece where a column starts, so a table of sprites can line up.
  const pad = (height - (shift % height)) % height;
  const lay = S.ks.map((k) => { const nc = Math.ceil((f.pieces[k].len + pad) / height); return { w: nc * (cw + gap) - gap, h: height }; });
  const budget = pieces === 'grid' ? lay[0].w * S.cols + 10 * (S.cols - 1) : Math.max(lay[0].w, 1100);
  const A = arrange(lay.map((l) => l.w), lay.map((l) => l.h), 10, budget);
  const L = picture(A.W, A.H, 1, b.length); L.px.fill(0xff0b0908);
  const np = f.pieces.length, shades = Array.from({ length: np + 1 }, (_, n) => mix([...Array(np - n).fill(BLACK), ...Array(n).fill(fg)]));
  const shade = (n, of) => (of === np ? shades[n] : mix([...Array(of - n).fill(BLACK), ...Array(n).fill(fg)]));
  S.ks.forEach((k, j) => {
    const p = f.pieces[k], [ox, oy] = A.pos[j];
    for (let i = 0; i < p.len; i++) {
      const q = i + pad, c = Math.floor(q / height); let r = q % height;
      if (flip) r = pad ? height - 1 - r : Math.min(height, p.len - c * height) - 1 - r;
      const g = p.off + i, v = b[g], x0 = ox + c * (cw + gap), y = oy + r;
      if (S.blend) {
        const vs = column(f, i), dull = dimShared && same(vs);
        for (let bit = 0; bit < 8; bit++) {
          const n = vs.reduce((t, u) => t + !!(u & (0x80 >> bit)), 0), col = n ? (dull ? dim(shade(n, vs.length)) : shade(n, vs.length)) : BLACK;
          for (let q = 0; q < bw; q++) put(L, x0 + bit * bw + q, y, col, g);
        }
        for (const q of f.pieces) if (i < q.len) cell(L, q.off + i, x0, y, cw, 1);
        continue;
      }
      const on = f.unused[g] ? dimc : !kind || mark === 'none' ? fg : mark === 'tint' ? (kind[g] ? BLUE : fg) : kind[g] ? dimc : fg;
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

// The rolling picture, a line a step: TV lines (`bpl` bytes each, as tvLine draws them), or in
// the sprite view one byte a line, drawn as a player at quad width (NUSIZ 7) in the middle of
// the screen. `line`: the line to put in the middle, which may be part way through a line for
// smooth scrolling; by default the line holding byte `cur`. Returns H + 1 lines of pixels and
// how far into the first one the screen starts.
export function watchPixels(f, pal, tv, cur, { bpl = 5, mirror = false, line = null, view = 'tv', colour = 15 } = {}) {
  const H = TV[tv].visible, step = view === 'sprite' ? 1 : bpl, b = f.bytes;
  const pos = line ?? Math.floor(Math.max(0, cur) / step), top = pos - (H >> 1), t0 = Math.floor(top);
  const px = new Uint32Array(160 * (H + 1)), fg = pal[colour];
  for (let y = 0; y <= H; y++) {
    if (view !== 'sprite') { tvLine(px, y * 160, b, (t0 + y) * bpl, bpl, mirror, pal); continue; }
    const i = t0 + y, row = y * 160;
    px.fill(BLACK, row, row + 160);
    if (i < 0 || i >= b.length) continue;
    const v = b[i], on = f.unused[i] ? 0xff5a5450 : fg;
    for (let bit = 0; bit < 8; bit++) if (v & (0x80 >> bit)) px.fill(on, row + 64 + bit * 4, row + 68 + bit * 4);
  }
  return { px, frac: top - t0, H };
}
