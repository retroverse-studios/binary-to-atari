// Reading a file the way a 2600 would see it: a window of at most 64 KB, split into the
// pieces its cartridge swaps (4K banks, or 2K or 1K slices), with each piece's RESET vector
// and the runs of unused bytes marked.
import { detectScheme, SCHEMES } from './scheme.js';

export const WINDOW = 65536;      // the most the page reads at once
export const PIECE = 4096;        // a cartridge's address space
export const UNUSED_RUN = 16;     // this many identical bytes in a row count as unused


// Where a window that is asked to begin at `start` really begins: rounded down to a 4K piece,
// except that the last window ends at the end of the file.
export function windowStart(start, total) {
  const last = Math.max(0, total - WINDOW);
  return start >= last ? last : Math.max(0, start - (start % PIECE));
}

// all: the file's bytes. start: where the window begins (see windowStart). split: 'auto' to cut
// the file the way its cartridge scheme does, or a piece size (4096, 2048, 1024) to choose.
// For a big file, `all` may hold only part of it: the bytes from `offset`, out of `total`.
export function readFile(all, start = 0, { split = 'auto', scheme = detectScheme(all), total = all.length, offset = 0 } = {}) {
  start = windowStart(start, total);
  const bytes = all.subarray(start - offset, start - offset + WINDOW), n = bytes.length;
  const size = split === 'auto' || !split ? (n <= 2048 ? 2048 : SCHEMES[scheme].size) : Math.min(+split, n <= 2048 ? 2048 : PIECE);
  // A piece smaller than 4K is a slice, seen at $F000, except that the cartridge's last slice is
  // always in view at the top, where the console reads its start address. A whole 2K cartridge
  // is seen at $F800 and a 4K piece at $F000.
  const whole = n <= 2048 || size === PIECE, pieces = [];
  for (let off = 0; off < n; off += size) {
    const len = Math.min(size, n - off), top = whole || start + off + size === total;
    const p = { off, len, size, base: top ? 0x10000 - size : 0xF000, vectors: top };
    if (len === size && top) p.reset = bytes[off + size - 4] | (bytes[off + size - 3] << 8);
    pieces.push(p);
  }
  const unused = new Uint8Array(n);
  for (let i = 0; i < n;) {
    let j = i; while (j < n && bytes[j] === bytes[i]) j++;
    if (j - i >= UNUSED_RUN) unused.fill(1, i, j);
    i = j;
  }
  const kind = SCHEMES[scheme].name + (split !== 'auto' && split && +split !== SCHEMES[scheme].size ? `, read in ${size / 1024}K pieces` : '');
  return { bytes, start, total, pieces, unused, scheme, split, kind, windowed: total > WINDOW };
}

// A RESET vector is plausible when it points into cartridge space ($1000-$1FFF and its mirrors).
export const plausibleReset = (v) => (v & 0x1000) !== 0;

export const pieceIndex = (f, i) => Math.min(f.pieces.length - 1, Math.floor(i / (f.pieces[0]?.size || PIECE)));
export const addressOf = (f, i) => { const p = f.pieces[pieceIndex(f, i)]; return p.base + (i - p.off); };
