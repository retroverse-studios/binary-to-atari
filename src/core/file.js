// Reading a file the way a 2600 would see it: a window of at most 64 KB, split into the
// 2K or 4K pieces a cartridge slot shows, with each piece's RESET vector and the runs of
// unused bytes marked.

export const WINDOW = 65536;      // the most the page reads at once
export const PIECE = 4096;        // a cartridge's address space
export const UNUSED_RUN = 16;     // this many identical bytes in a row count as unused

const KINDS = {
  2048: '2K cartridge size', 4096: '4K cartridge size', 8192: '8K (two 4K banks)',
  16384: '16K (four banks)', 32768: '32K (eight banks)', 65536: '64K (sixteen 4K pieces)',
  131072: '128K cartridge size', 262144: '256K cartridge size', 524288: '512K cartridge size',
};

// all: the whole file. start: where the window begins, rounded down to a 4K piece, except
// that the last window ends at the end of the file.
export function readFile(all, start = 0) {
  const total = all.length, last = Math.max(0, total - WINDOW);
  start = start >= last ? last : Math.max(0, start - (start % PIECE));
  const bytes = all.subarray(start, start + WINDOW), n = bytes.length;
  const size = n <= 2048 ? 2048 : PIECE, base = size === 2048 ? 0xF800 : 0xF000;
  const pieces = [];
  for (let off = 0; off < n; off += size) {
    const len = Math.min(size, n - off), p = { off, len, size, base };
    if (len === size) p.reset = bytes[off + size - 4] | (bytes[off + size - 3] << 8);
    pieces.push(p);
  }
  const unused = new Uint8Array(n);
  for (let i = 0; i < n;) {
    let j = i; while (j < n && bytes[j] === bytes[i]) j++;
    if (j - i >= UNUSED_RUN) unused.fill(1, i, j);
    i = j;
  }
  return { bytes, start, total, pieces, unused, kind: KINDS[total] || 'not a cartridge size: raw bytes', windowed: total > WINDOW };
}

// A RESET vector is plausible when it points into cartridge space ($1000-$1FFF and its mirrors).
export const plausibleReset = (v) => (v & 0x1000) !== 0;

export const pieceIndex = (f, i) => Math.min(f.pieces.length - 1, Math.floor(i / (f.pieces[0]?.size || PIECE)));
export const addressOf = (f, i) => { const p = f.pieces[pieceIndex(f, i)]; return p.base + (i - p.off); };
