// The two ways to listen. Each turns the file into a register list: one entry per TV frame of
// AUDC0, AUDF0, AUDV0, AUDC1, AUDF1, AUDV1, and for each frame the bytes it came from (marks).
// The synth plays the list, and Watch rolls the picture along the marks.
import { OPS } from './tables.js';
import { operand, tiaRegister } from './cpu.js';

export const MAX_FRAMES = 18000;     // five minutes on NTSC

function list(max) {
  const regs = [], marks = [];
  return {
    regs, marks,
    full: () => marks.length / 2 >= max,
    push(r, from, len) { regs.push(...r); marks.push(from, len); },
    done: () => ({ regs: Uint8Array.from(regs), marks: Int32Array.from(marks), frames: marks.length / 2, capped: marks.length / 2 >= max }),
  };
}
const REST = [0, 0, 0, 0, 0, 0];

// Register stream: each frame reads the next 6 bytes (3 with oneChannel) straight into the
// sound registers, keeping only the bits each has, like a 2600 music driver with the file as
// its score. A run of unused bytes plays as one short rest: $FF padding would be full volume.
export function registerStream(f, { from = 0, hold = 1, oneChannel = false, maxFrames = MAX_FRAMES } = {}) {
  const b = f.bytes, n = b.length, bpe = oneChannel ? 3 : 6, L = list(maxFrames);
  for (let o = from; o < n && !L.full();) {
    if (f.unused[o]) {
      let j = o; while (j < n && f.unused[j]) j++;
      for (let h = 0; h < hold; h++) L.push(REST, o, Math.min(bpe, j - o));
      o = j; continue;
    }
    const g = (j) => (o + j < n ? b[o + j] : 0);
    const r = oneChannel ? [g(0) & 15, g(1) & 31, g(2) & 15, 0, 0, 0] : [g(0) & 15, g(1) & 31, g(2) & 15, g(3) & 15, g(4) & 31, g(5) & 15];
    for (let h = 0; h < hold; h++) L.push(r, o, Math.min(bpe, n - o));
    o += bpe;
  }
  return L.done();
}

// Tuning: AUDF values within 20 cents of A minor pentatonic (Stolberg's frequency guide, as in
// Cartwright's Music tab). Drums after Cartwright, from Paul Slocum's guide.
const SC12 = [31, 26, 23, 19, 17, 15, 11, 9, 8, 7, 5, 4];   // AUDC 12, low to high
const SC4 = [29, 26, 23, 19, 17, 14, 11, 9, 8];             // AUDC 4, low to high
const LOADS = /^(LDA|LDX|LDY|LAX|LAR)$/, STORES = /^(STA|STX|STY|SAX)$/, ALU = /^(ADC|SBC|AND|ORA|EOR|CMP|CPX|CPY|BIT)$/;
const BRANCH = /^B(CC|CS|EQ|MI|NE|PL|VC|VS)$/, ODD = /^(\?\?\?|ALR|AXS|DCP|ARR|SLO|ISC|ANC|ATX|RRA|RLA)$/;

// Opcode music: each instruction is one step of a tune, `step` frames long. Channel 0 plays
// notes (loads, stores, arithmetic), channel 1 drums (branches, jumps, returns, odd opcodes).
export function opcodeMusic(f, ins, { from = 0, step = 4, maxFrames = MAX_FRAMES } = {}) {
  const L = list(maxFrames);
  let c0 = [12, 0, 0], c1 = [0, 0, 0], fade = 2;
  for (let k = Math.max(0, ins.at[from]); k < ins.count && !L.full(); k++) {
    const i = ins.off[k];
    if (ins.data && ins.data[k]) continue;     // a traced list: data does not play
    if (f.unused[i]) {
      while (k + 1 < ins.count && f.unused[ins.off[k + 1]]) k++;
      c0[2] = 0; c1[2] = 0;
      for (let h = 0; h < step; h++) L.push(REST, i, 1);
      continue;
    }
    const o = ins.op[k], [m, md] = OPS[o], v = operand(f, ins, k), note = v < 0 ? o : v & 255, l = ins.len[k];
    const r = (md === 'zp' || md === 'abs') && v >= 0 ? tiaRegister(v) : -1, sound = r >= 0x15 && r <= 0x1a;
    let ring = false;
    if (LOADS.test(m)) c0 = [12, SC12[note % 12], 10];
    else if (STORES.test(m)) c0 = [4, SC4[note % 9], sound ? 15 : 8];
    else if (ALU.test(m)) c0 = [12, SC12[note % 6], 6];
    else if (BRANCH.test(m)) { c1 = [8, 0, 8]; fade = 2; }
    else if (m === 'JSR' || m === 'JMP') { c1 = [15, 30, 14]; fade = 2; }
    else if (m === 'RTS' || m === 'RTI') { c1 = [8, 8, 12]; fade = 2; }
    else if (ODD.test(m) || (m === 'NOP' && o !== 0xEA)) { c1 = [3, 5, 6]; fade = 1; }
    else if (m === 'BRK' || o === 0xEA) { c0 = [c0[0], c0[1], 0]; c1 = [c1[0], c1[1], 0]; }
    else ring = true;                       // the last note rings on and fades
    for (let h = 0; h < step; h++) {
      L.push([...c0, ...c1], i, l);
      c1[2] = Math.max(0, c1[2] - fade);
      if (ring) c0[2] = Math.max(0, c0[2] - 1);
    }
  }
  return L.done();
}
