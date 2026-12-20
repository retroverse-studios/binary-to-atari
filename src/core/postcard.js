// A postcard: one picture to show a file off, sized for posting (1200 x 630). The Look picture
// on the left; on the right the file's name, what was played, the sound's shape coloured by the
// file's own bytes, and the tool's address. Letters are the cards' TIA-style blocks.
import { label } from './cards.js';

const W = 1200, H = 630, BG = 0xff100c0a, INK = 0xffe0e6ef, DIM = 0xff8c939c;

// L: a Look picture ({ w, h, sx, px }); pcm: the sound (Float32Array); bytes: the file's bytes
// (to colour the sound); pal: the TV's palette (u32).
export function postcard({ L, name, what, pcm, bytes, pal }) {
  const px = new Uint32Array(W * H).fill(BG);
  // the picture, as large as fits in 560 x 560, kept square-pixelled as Look draws it
  const box = 560, pw = L.w * L.sx, k = Math.min(box / pw, box / L.h), dw = Math.max(1, Math.round(pw * k)), dh = Math.max(1, Math.round(L.h * k));
  const x0 = 35 + ((box - dw) >> 1), y0 = 35 + ((box - dh) >> 1);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++)
    px[(y0 + y) * W + x0 + x] = L.px[Math.min(L.h - 1, Math.floor(y / k)) * L.w + Math.min(L.w - 1, Math.floor(x / k / L.sx))];

  const cx = 630, cw = 535;
  label(px, W, name || 'FILE', cx, 60, cw, INK, 6);
  label(px, W, what, cx, 118, cw, DIM, 3);
  // the 16 hues of the TV, as a stripe
  for (let h = 0; h < 16; h++) for (let y = 170; y < 182; y++) px.fill(pal[(h << 3) | 5], y * W + cx + Math.floor((h * cw) / 16), y * W + cx + Math.floor(((h + 1) * cw) / 16));
  // the sound's shape: the loudest sample in each column, in the colour of the byte it came from
  const top = 210, mid = top + 120, n = pcm?.length ?? 0;
  for (let c = 0; c < cw; c++) {
    let m = 0; const a = Math.floor((c * n) / cw), b = Math.max(a + 1, Math.floor(((c + 1) * n) / cw));
    for (let i = a; i < b && i < n; i++) m = Math.max(m, Math.abs(pcm[i]));
    const v = bytes?.length ? bytes[Math.floor((c * bytes.length) / cw)] : 0x0e, colour = pal[((v >> 4) << 3) | 6], r = Math.max(1, Math.round(Math.min(1, m * 1.6) * 110));
    for (let y = mid - r; y <= mid + r; y++) px[y * W + cx + c] = colour;
  }
  label(px, W, 'AS AN ATARI 2600 WOULD SHOW AND PLAY IT', cx, 480, cw, DIM, 2);
  label(px, W, 'BINARY-TO-ATARI.RETROVERSE.STUDIO', cx, 560, cw, INK, 2);
  return { w: W, h: H, px };
}
