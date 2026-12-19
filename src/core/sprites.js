// Guessing how tall a cartridge's sprites are. Graphics tables hold one row of 8 pixels a byte,
// one sprite after another, so in a table of sprites the same rows tend to come back every
// sprite-height bytes: blank rows at the same place in each frame, and rows that stay the same
// from one frame of an animation to the next. This scores each height by how often a byte
// equals the byte one height further on, counting only data (not code, not unused runs).

// f: from readFile; kind: from trace.js, or null to use every byte that is not unused.
// Returns { height, shift, score }, or null when nothing repeats clearly. shift: the byte of
// each piece where a column should start so frames line up, a blank row first.
export function guessSprites(f, kind = null, { min = 5, max = 40 } = {}) {
  const b = f.bytes, n = b.length;
  const ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) ok[i] = !f.unused[i] && !(kind && kind[i]);
  const pieceEnd = (i) => { const p = f.pieces[Math.min(f.pieces.length - 1, Math.floor(i / f.pieces[0].size))]; return p.off + p.len; };
  const scores = [];
  for (let h = min; h <= max; h++) {
    let same = 0, blank = 0, pairs = 0;
    for (let i = 0; i + h < n; i++) {
      if (!ok[i] || !ok[i + h] || i + h >= pieceEnd(i)) continue;
      pairs++;
      if (b[i] === b[i + h]) { if (b[i]) same++; else blank++; }
    }
    scores.push({ h, s: pairs >= 64 ? (same + 0.4 * blank) / pairs : 0 });
  }
  const best = Math.max(...scores.map((x) => x.s));
  if (best < 0.12) return null;
  // The smallest height that does nearly as well: a table repeating every 8 also repeats every 16.
  const { h, s } = scores.find((x) => x.s >= best * 0.85);
  // Where a column should start: just after a blank row, at a blank row, where one sprite
  // ends and the next begins.
  const blanks = new Array(h).fill(0);
  for (let i = 0; i < n; i++) if (ok[i] && b[i] === 0) blanks[(i - f.pieces[Math.min(f.pieces.length - 1, Math.floor(i / f.pieces[0].size))].off) % h]++;
  const at = blanks.map((v, p) => v + blanks[(p + h - 1) % h]), shift = at.indexOf(Math.max(...at));
  return { height: h, shift, score: s };
}
