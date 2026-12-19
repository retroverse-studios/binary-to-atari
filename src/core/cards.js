// Title and end cards for a video: a few seconds of words drawn the way a 2600 draws them,
// in big playfield blocks and small player-sized letters, with the colour changing line by
// line as 2600 title screens do. A 3 x 5 font, one string a letter, rows top to bottom.
import { TV } from './tv.js';

const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
  9: '111101111001110', '.': '000000000000010', '-': '000000111000000', ':': '000010000010000', '/': '001001010100100',
  '_': '000000000000111', '(': '010100100100010', ')': '010001001001010', '&': '010101010101011', '+': '000010111010000',
  ',': '000000000010100', "'": '010010000000000', '!': '010010010000010', '?': '110001010000010', ' ': '000000000000000',
};
const BLACK = 0xff000000;

// Text in letters `scale` TIA pixels wide and tall, centred at line y. Each letter row takes
// the colour colourAt(line). Long text is cut with an ellipsis.
function write(px, H, text, y, scale, colourAt) {
  const per = 4 * scale, fit = Math.floor(160 / per);
  let t = text.toUpperCase().replace(/[^A-Z0-9.\-:/_()&+,'!? ]/g, '?');
  if (t.length > fit) t = t.slice(0, fit - 2) + '..';
  const x0 = Math.floor((160 - t.length * per + scale) / 2);
  [...t].forEach((ch, k) => {
    const g = FONT[ch] ?? FONT['?'];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      if (g[r * 3 + c] !== '1') continue;
      for (let dy = 0; dy < scale; dy++) {
        const yy = y + r * scale + dy; if (yy < 0 || yy >= H) continue;
        const col = colourAt(yy);
        for (let dx = 0; dx < scale; dx++) { const xx = x0 + k * per + c * scale + dx; if (xx >= 0 && xx < 160) px[yy * 160 + xx] = col; }
      }
    }
  });
}

// A card: 160 x (H + 1) pixels, like watchPixels gives. lines: [{ text, scale }], drawn down the
// screen. frame: the frame within the card, which moves the colours.
export function cardPixels(pal, tv, lines, frame = 0) {
  const H = TV[tv].visible, px = new Uint32Array(160 * (H + 1)).fill(BLACK);
  const total = lines.reduce((t, l) => t + 5 * l.scale + 8, -8);
  let y = Math.floor((H - total) / 2);
  for (const l of lines) {
    const hue = l.hue ?? null;
    write(px, H, l.text, y, l.scale, (yy) => pal[hue === null ? ((((yy >> 1) + frame) * 16 + 0x0c) & 0xff) >> 1 : hue]);
    y += 5 * l.scale + 8;
  }
  return { px, frac: 0, H };
}

// The cards for a video of file `name`: Binary to Atari and the file first, the address last.
export function titleCard(pal, tv, name, what, frame) {
  return cardPixels(pal, tv, [
    { text: 'BINARY', scale: 4 }, { text: 'TO ATARI', scale: 4 },
    { text: name, scale: 1, hue: 0x0e >> 1 }, { text: what, scale: 1, hue: 0x46 >> 1 },
  ], frame);
}
export function endCard(pal, tv, frame) {
  return cardPixels(pal, tv, [
    { text: 'THE END', scale: 3 },
    { text: 'BINARY-TO-ATARI.RETROVERSE.STUDIO', scale: 1, hue: 0x0e >> 1 },
  ], frame);
}

// Text on any picture `w` wide: letters 2 pixels to a font dot, centred in `width` from x,
// with its top at y. Long text is cut with two dots.
export function label(px, w, text, x, y, width, colour, scale = 2) {
  const per = 4 * scale, fit = Math.max(1, Math.floor(width / per));
  let t = text.toUpperCase().replace(/[^A-Z0-9.\-:/_()&+,'!? ]/g, '?');
  if (t.length > fit) t = t.slice(0, Math.max(1, fit - 2)) + '..';
  const x0 = x + Math.floor((width - t.length * per + scale) / 2), h = px.length / w;
  [...t].forEach((ch, k) => {
    const g = FONT[ch] ?? FONT['?'];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r * 3 + c] === '1')
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const xx = x0 + k * per + c * scale + dx, yy = y + r * scale + dy;
        if (xx >= 0 && xx < w && yy >= 0 && yy < h) px[yy * w + xx] = colour;
      }
  });
}
