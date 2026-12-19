// Telling code from data by following the program, after Cartwright's disassembler
// (Michael Borck's own code, used here under MIT). A ROM mixes instructions with pictures and
// tables, with nothing to say which is which. This starts where the console starts (the RESET
// vector, and the BRK vector when it differs) and follows every branch, jump and subroutine
// call, marking what it reaches as instructions. Code reached only through a jump table or an
// address worked out at run time is missed, and shown as data: it is a best effort.
//
// In a cartridge that swaps slices, the slice always in view is followed first; each place it
// reaches outside itself is then followed in every other slice, since which slice is in view
// at that moment cannot be known from the file.
import { OPS } from './tables.js';
import { LEN } from './cpu.js';

export const DATA = 0, CODE = 1, OPERAND = 2;   // what each byte is

const top4K = (a) => 0xf000 | (a & 0x0fff);

// f: from readFile. Returns { kind: Uint8Array (DATA, CODE or OPERAND per byte), entries }.
export function trace(f) {
  const b = f.bytes, kind = new Uint8Array(b.length);
  const sliced = f.pieces.length > 1 && f.pieces[0].size < 4096;
  let entries = 0;

  // Where `address` is in piece p, or -1. A piece that fills the whole view repeats, so every
  // cartridge address lands in it.
  const offsetIn = (p, address) => {
    if (!sliced) return address & (p.size - 1);
    const at = top4K(address) - p.base;
    return at >= 0 && at < p.len ? at : -1;
  };

  function follow(p, starts) {
    const end = p.vectors && p.len === p.size ? p.len - 6 : p.len, outward = [], todo = [];
    const word = (o) => b[p.off + o] | (b[p.off + ((o + 1) % p.len)] << 8);
    const enter = (address) => {
      if (!(address & 0x1000)) return;            // not in the cartridge
      const o = offsetIn(p, address);
      if (o < 0) { outward.push(top4K(address)); return; }
      if (o < end) todo.push(o);
    };
    starts.forEach(enter);
    while (todo.length) {
      let o = todo.pop();
      while (o < end && kind[p.off + o] === DATA) {
        const op = b[p.off + o], [m, md] = OPS[op], l = LEN[md];
        if (m === '???' || o + l > end) break;
        let overlaps = false; for (let k = 1; k < l; k++) if (kind[p.off + o + k]) overlaps = true;
        if (overlaps) break;
        kind[p.off + o] = CODE; for (let k = 1; k < l; k++) kind[p.off + o + k] = OPERAND;
        entries++;
        if (md === 'rel') { const d = b[p.off + o + 1]; enter(p.base + o + 2 + (d > 127 ? d - 256 : d)); }
        else if (m === 'JSR') enter(word(o + 1));
        else if (m === 'JMP') { if (md === 'abs') enter(word(o + 1)); break; }
        if (m === 'RTS' || m === 'RTI' || m === 'BRK') break;
        o += l;
      }
    }
    return outward;
  }

  const vectorsOf = (p) => {
    if (!p.vectors || p.len !== p.size) return [];
    const at = (o) => b[p.off + o] | (b[p.off + o + 1] << 8), reset = at(p.size - 4), brk = at(p.size - 2);
    return brk === reset ? [reset] : [reset, brk];
  };

  if (!sliced) {
    for (const p of f.pieces) follow(p, vectorsOf(p));
  } else {
    let fresh = f.pieces.filter((p) => p.vectors).flatMap((p) => follow(p, vectorsOf(p)));
    const sent = new Set();
    for (let round = 0; round < 8 && fresh.length; round++) {
      fresh = [...new Set(fresh)].filter((a) => !sent.has(a)); fresh.forEach((a) => sent.add(a));
      const next = [];
      for (const p of f.pieces) next.push(...follow(p, fresh));
      fresh = next;
    }
  }
  return { kind, entries };
}

// The instruction list (as cpu.js's decode gives it) of a traced file: instructions where the
// trace found code, and every other byte on its own, marked as data.
export function decodeTraced(f, kind) {
  const b = f.bytes, off = [], len = [], op = [], data = [], at = new Int32Array(b.length).fill(-1);
  for (let i = 0; i < b.length;) {
    let l = 1;
    if (kind[i] === CODE) { l = 1; while (i + l < b.length && kind[i + l] === OPERAND) l++; }
    const k = off.length; off.push(i); len.push(l); op.push(b[i]); data.push(kind[i] === CODE ? 0 : 1);
    at.fill(k, i, i + l); i += l;
  }
  return { off: Int32Array.from(off), len: Int8Array.from(len), op: Uint8Array.from(op), data: Uint8Array.from(data), at, count: off.length };
}
