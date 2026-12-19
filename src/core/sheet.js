// A contact sheet: the pictures of many files on one image, each with its name underneath,
// for comparing a collection at a glance. Each picture is scaled by a whole number to fit a
// square tile (or shrunk, by skipping pixels, when it is bigger than the tile).
import { label } from './cards.js';

// items: [{ name, L }] with L a Look picture ({ w, h, sx, px }). Returns { w, h, px }.
export function contactSheet(items, { tile = 256, cols = 0, pal } = {}) {
  const n = items.length, c = cols || Math.max(1, Math.ceil(Math.sqrt(n))), r = Math.ceil(n / c);
  const pad = 12, labelH = 16, cw = tile + pad, ch = tile + labelH + pad;
  const w = c * cw + pad, h = r * ch + pad, px = new Uint32Array(w * h).fill(0xff100c0a);
  items.forEach(({ name, L }, k) => {
    const ox = pad + (k % c) * cw, oy = pad + Math.floor(k / c) * ch;
    const W = L.w * L.sx, H = L.h, k2 = Math.min(tile / W, tile / H);
    const dw = Math.max(1, Math.round(W * k2)), dh = Math.max(1, Math.round(H * k2)), x0 = ox + ((tile - dw) >> 1), y0 = oy + ((tile - dh) >> 1);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const sx = Math.min(L.w - 1, Math.floor(x / k2 / L.sx)), sy = Math.min(L.h - 1, Math.floor(y / k2));
      px[(y0 + y) * w + x0 + x] = L.px[sy * L.w + sx];
    }
    label(px, w, name, ox, oy + tile + 4, tile, 0xffe0e6ef);
  });
  return { w, h, px };
}
