// node --test test/: a cartridge from "Back to the console" runs in an emulator (6502.ts) and
// sends the TIA the same sound, frame by frame, and the same lines as Watch shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { open, timeline } from '../src/core/pipeline.js';
import { buildRom } from '../src/core/rom.js';
import { TV } from '../src/core/tv.js';

const require = createRequire(import.meta.url), unwrap = (m) => m.default ?? m;
const Board = unwrap(require('6502.ts/lib/machine/stella/Board'));
const Config = unwrap(require('6502.ts/lib/machine/stella/Config'));
const CartridgeFactory = unwrap(require('6502.ts/lib/machine/stella/cartridge/CartridgeFactory'));

// Runs the cartridge and returns, for each frame, the sound registers and the first H values
// written to COLUBK, COLUPF, PF0, PF1 and PF2 (the picture lines, top first).
async function run(rom, tv, frames) {
  const H = TV[tv].visible, cart = await new CartridgeFactory().createCartridge(rom);
  const board = new Board(Config.create({ tvMode: tv === 'ntsc' ? 0 : 1 }), cart), tia = board._tia, write = tia.write.bind(tia);
  const out = [], snd = new Array(6).fill(0), REG = { 0x09: 0, 0x08: 1, 0x0d: 2, 0x0e: 3, 0x0f: 4 }, SND = { 0x15: 0, 0x17: 1, 0x19: 2, 0x16: 3, 0x18: 4, 0x1a: 5 };
  let cur = null, vs = 0;
  tia.write = (a, v) => {
    a &= 0x3f;
    if (a === 0 && v & 2 && !vs) { if (cur) cur.sound = [...snd]; cur = { lines: [[], [], [], [], []] }; out.push(cur); }
    if (a === 0) vs = v & 2;
    if (cur && a in REG && cur.lines[REG[a]].length < H) cur.lines[REG[a]].push(v);
    if (a in SND) snd[SND[a]] = v;
    return write(a, v);
  };
  board.boot();
  while (out.length < frames + 1) board.tick(76 * 50);
  return out.slice(0, frames);
}

async function check(file, tv, settings, frames) {
  const F = open(new Uint8Array(fs.readFileSync(file))), T = timeline(F, tv, settings), r = buildRom(F.f, T, { tv });
  const n = Math.min(frames, r.frames), seen = await run(r.bytes, tv, n), b = F.f.bytes, H = TV[tv].visible;
  let top = -1e9, sameAsWatch = 0;
  for (let k = 0; k < n; k++) {
    const want = [...T.regs.subarray(k * 6, k * 6 + 6)];
    assert.deepEqual(seen[k].sound, want, `${file} frame ${k}: the sound registers`);
    const watchTop = Math.floor(Math.max(0, T.marks[k * 2]) / 5) - (H >> 1);
    top = Math.max(top, watchTop); if (top === watchTop) sameAsWatch++;
    for (let y = 0; y < H; y++) {
      const i = (top + y) * 5, v = [0, 1, 2, 3, 4].map((j) => (i < 0 || i >= b.length ? 0 : b[i + j] ?? 0));
      assert.deepEqual(seen[k].lines.map((l) => l[y]), v, `${file} frame ${k} line ${y}`);
    }
  }
  return { r, n, sameAsWatch };
}

test('the cartridge plays the register stream and shows the lines, across every bank and back', async () => {
  const { r, n, sameAsWatch } = await check('samples/sample-cart.bin', 'ntsc', {}, 1e9);
  assert.equal(r.scheme, 'F8'); assert.ok(r.whole); assert.equal(n, r.frames); assert.equal(sameAsWatch, n);
});

test('opcode music on a PAL cartridge, through a bank switch', async () => {
  const { r, n, sameAsWatch } = await check('samples/piton.bin', 'pal', { mode: 'ops' }, 900);
  assert.equal(r.scheme, 'F4'); assert.ok(n === 900 && sameAsWatch > 0.95 * n, `${sameAsWatch} of ${n} frames as Watch shows them`);
});
