// Back to the console: a 2600 cartridge that plays a conversion. It plays the register list
// (the sound the page makes) and rolls the file's bytes up the screen as TV lines, five bytes a
// line as COLUBK, COLUPF, PF0, PF1, PF2, the same reading as Watch. It plays the conversion,
// not the original file. The program is tools/cartridge/kernel.asm, assembled into rom-kernel.js.
//
// Each 4K bank holds the program, a header, one stretch of the tune (5 bytes a frame: both
// channels' AUDC<<4|AUDV and AUDF, and how many lines the picture rolls) and the TV lines the
// picture passes through in that stretch, stored bottom first because the program draws with
// a count that runs down. When the picture jumps (past an unused run), only the lines on
// screen before and after the jump are stored. What fits in 32K is kept; the rest is left off.
import { KERNEL } from './rom-kernel.js';
import { TV } from './tv.js';

const ORG = 0xF000, HEADER = 0x100, HEADLEN = 18, DATA = HEADER + HEADLEN, END = 0xFF4;   // $FFF4 on: bank-switch addresses and vectors
const SCHEMES = [[1, '4K', 0xF000], [2, 'F8', 0xFFF8], [4, 'F6', 0xFFF6], [8, 'F4', 0xFFF4]];

// f: from readFile; T: a timeline (regs, marks, frames, fps). bpl: 5 for playfield lines, 1 for
// background colour alone. mirror: the playfield's right half mirrors the left.
export function buildRom(f, T, { tv = 'ntsc', bpl = 5, mirror = false, maxBanks = 8 } = {}) {
  const H = TV[tv].visible, kernel = Uint8Array.from(atob(T.fps === 60 ? KERNEL.ntsc : KERNEL.pal), (c) => c.charCodeAt(0)), b = f.bytes;
  // The top line of the screen each frame, as Watch puts the line being heard in the middle.
  const top = new Int32Array(T.frames);
  for (let k = 0; k < T.frames; k++) top[k] = Math.max(k ? top[k - 1] : -1e9, Math.floor(Math.max(0, T.marks[k * 2]) / bpl) - (H >> 1));
  // Where each frame's top line is in the stored lines: a roll of more than a screen is stored
  // as a jump of one screen.
  const store = new Int32Array(T.frames);
  for (let k = 1; k < T.frames; k++) store[k] = store[k - 1] + Math.min(top[k] - top[k - 1], H);
  const lineOf = (t, k) => top[k] + (t - store[k]);   // the file's line at stored line t, seen at frame k
  const bytesOf = (L) => { const i = L * bpl; return i < 0 || i >= b.length ? [0, 0, 0, 0, 0] : bpl === 1 ? [b[i], 0, 0, 0, 0] : [0, 1, 2, 3, 4].map((j) => b[i + j] ?? 0); };

  const banks = [];
  for (let s = 0; s < T.frames && banks.length < maxBanks;) {
    let e = s + 1;                                      // frames s..e-1 go in this bank
    while (e < T.frames && 5 * (e + 1 - s) + 5 * (store[e] - store[s] + H) <= END - DATA) e++;
    const n = e - s, lines = store[e - 1] - store[s] + H, bank = new Uint8Array(4096);
    bank.set(kernel.subarray(0, HEADER));
    const snd = DATA, planes = snd + 5 * n, plane = (j) => planes + j * lines;
    for (let k = s; k < e; k++) {
      const r = T.regs.subarray(k * 6, k * 6 + 6), o = snd + 5 * (k - s);
      bank[o] = (r[0] << 4) | r[2]; bank[o + 1] = r[1]; bank[o + 2] = (r[3] << 4) | r[5]; bank[o + 3] = r[4];
      bank[o + 4] = k === s ? 0 : store[k] - store[k - 1];
    }
    // Stored line t (0 = the bank's first) at offset lines-1-t of each plane. For every stored
    // line, find a frame that shows it.
    let k = s;
    for (let t = 0; t < lines; t++) {
      while (k + 1 < e && store[k + 1] - store[s] <= t) k++;
      const v = bytesOf(lineOf(t + store[s], k));
      // The planes in the order the header lists them: COLUBK, COLUPF, PF0, PF1, PF2.
      for (let j = 0; j < 5; j++) bank[plane(j) + lines - 1 - t] = v[j];
    }
    // the header: frames, sound, the five line pointers for the first frame, then HOT, CTRLPF, next
    const h = new DataView(bank.buffer, HEADER, HEADLEN), word = (o, v) => h.setUint16(o, v & 0xffff, true);
    word(0, n); word(2, ORG + snd);
    for (let j = 0; j < 5; j++) word(4 + 2 * j, ORG + plane(j) + lines - H);
    h.setUint8(16, mirror ? 1 : 0);
    banks.push(bank);
    s = e;
  }
  const [count, scheme, hot] = SCHEMES.find(([c]) => c >= banks.length);
  const frames = banks.reduce((t, x) => t + (x[HEADER] | (x[HEADER + 1] << 8)), 0);
  const rom = new Uint8Array(count * 4096);
  for (let i = 0; i < count; i++) {
    const bank = (banks[i] ?? banks[0]).slice();
    bank[HEADER + 14] = hot & 255; bank[HEADER + 15] = hot >> 8;
    bank[HEADER + 17] = (i + 1) % banks.length;        // after the last stretch, back to the first
    for (const v of [0xFFA, 0xFFC, 0xFFE]) { bank[v] = ORG & 255; bank[v + 1] = ORG >> 8; }
    rom.set(bank, i * 4096);
  }
  return { bytes: rom, scheme, banks: banks.length, frames, seconds: frames / T.fps, whole: frames >= T.frames };
}
