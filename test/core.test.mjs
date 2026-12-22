// node --test test/
// Checks the reading, picture and sound code, and that it gives exactly what the first
// prototype gave (test/prototype-outputs.json was recorded by running that page in Chrome).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile, addressOf, plausibleReset, windowStart, WINDOW } from '../src/core/file.js';
import { decode, format } from '../src/core/cpu.js';
import { PALETTES, OPS } from '../src/core/tables.js';
import { colourMap, spriteStrip, tvFrame, hilbert } from '../src/core/look.js';
import { registerStream, opcodeMusic } from '../src/core/listen.js';
import { synth, wav } from '../src/core/tia.js';
import { samplesPerFrame, sampleRate } from '../src/core/tv.js';

const hash = (a) => { let x = 2166136261; for (const v of a) { x ^= Math.round(v * 1e6) >>> 0; x = Math.imul(x, 16777619) >>> 0; } return x; };
const golden = JSON.parse(fs.readFileSync('test/prototype-outputs.json', 'utf8'));
const files = { sample: 'samples/sample-cart.bin', rom: 'samples/still-life.bin' };

for (const [key, path] of Object.entries(files)) {
  test(`${path} gives what the prototype gave`, () => {
    const f = readFile(new Uint8Array(fs.readFileSync(path)), 0, { split: 4096 }), ins = decode(f);   // the prototype cut every file in 4K pieces
    for (const tv of ['ntsc', 'pal']) {
      const pal = PALETTES[tv].u32;
      for (const [m, tl] of [['reg', registerStream(f)], ['ops', opcodeMusic(f, ins)]]) {
        const g = golden[key][`${tv}-${m}`], pcm = synth(tl.regs, tl.frames, samplesPerFrame(tv));
        assert.equal(tl.frames, g.frames, `${tv} ${m} frames`);
        assert.equal(hash(tl.regs), g.regs, `${tv} ${m} registers`);
        assert.equal(hash(tl.marks), g.marks, `${tv} ${m} marks`);
        assert.equal(pcm.length, g.n, `${tv} ${m} samples`);
        assert.equal(hash(pcm), g.pcm, `${tv} ${m} sound`);
      }
      for (const [m, L] of [['cm', colourMap(f, pal)], ['ss', spriteStrip(f, pal)], ['tv', tvFrame(f, pal, tv)], ['rows', colourMap(f, pal, { layout: 'rows' })]]) {
        const g = golden[key][`${tv}-look-${m}`];
        assert.deepEqual([L.w, L.h, hash(L.px)], [g.w, g.h, g.px], `${tv} ${m} picture`);
        if (g.c2b) assert.equal(hash(L.c2b), g.c2b, `${tv} ${m} byte map`);
      }
    }
  });
}

test('pieces, addresses and vectors', () => {
  const f = readFile(new Uint8Array(fs.readFileSync('samples/sample-cart.bin')));
  assert.equal(f.pieces.length, 1); assert.equal(f.pieces[0].reset, 0xF000); assert.ok(plausibleReset(0xF000));
  assert.equal(addressOf(f, 0x3A2), 0xF3A2);
  const two = readFile(new Uint8Array(2048)); assert.equal(two.pieces[0].base, 0xF800);
  const big = readFile(new Uint8Array(8192)); assert.equal(big.pieces.length, 2); assert.equal(addressOf(big, 4096), 0xF000);
  assert.ok(!plausibleReset(0x0400));
});

test('a window into a big file', () => {
  const all = new Uint8Array(300000); for (let i = 0; i < all.length; i++) all[i] = i * 7;
  const f = readFile(all, 100000);
  assert.equal(f.start, 98304); assert.equal(f.bytes.length, WINDOW); assert.equal(f.bytes[0], all[98304]); assert.ok(f.windowed);
  assert.equal(readFile(all, 1e9).start, 300000 - WINDOW);   // the last window ends at the end
  assert.equal(readFile(new Uint8Array(100)).start, 0);
});

test('unused runs are found and play as one rest', () => {
  const b = Uint8Array.from({ length: 64 }, (_, i) => i); b.fill(0xFF, 10, 40);
  const f = readFile(b); assert.equal(f.unused.reduce((a, v) => a + v, 0), 30);
  const tl = registerStream(f); assert.equal(tl.frames, 7); assert.deepEqual([...tl.regs.subarray(12, 18)], [0, 0, 0, 0, 0, 0]);   // frames at bytes 0, 6, then one rest for 12-39
});

test('the colour ignores bit 0, as the TIA does', () => {
  const pal = PALETTES.ntsc.u32, f = readFile(Uint8Array.from([0x1E, 0x1F, 0x00, 0x01]));
  const L = colourMap(f, pal, { layout: 'rows' }); assert.equal(L.px[0], L.px[1]); assert.equal(L.px[2], L.px[3]);
});

test('the Hilbert curve visits every cell once, and neighbours stay neighbours', () => {
  const seen = new Set(); let last = null;
  for (let d = 0; d < 64 * 64; d++) {
    const [x, y] = hilbert(64, d); seen.add(y * 64 + x);
    if (last) assert.equal(Math.abs(x - last[0]) + Math.abs(y - last[1]), 1);
    last = [x, y];
  }
  assert.equal(seen.size, 4096);
});

test('the 6502 decode', () => {
  const f = readFile(new Uint8Array(fs.readFileSync('samples/sample-cart.bin'))), ins = decode(f);
  assert.deepEqual([0, 1, 2].map((k) => format(f, ins, k).text), ['SEI', 'CLD', 'LDX #$00']);
  const k = [...Array(ins.count).keys()].find((j) => format(f, ins, j).note === 'AUDF0');
  assert.ok(k !== undefined, 'a store to AUDF0 is named');
  assert.equal(OPS.length, 256); assert.deepEqual(OPS[0x20], ['JSR', 'abs']); assert.deepEqual(OPS[0xA7], ['LAX', 'zp']);
});

test('the sound rate and the WAV file', () => {
  assert.equal(sampleRate('ntsc'), 31440); assert.equal(sampleRate('pal'), 31200);
  const w = wav(new Float32Array([0, 1, -1]), 31440), d = new DataView(w.buffer);
  assert.equal(String.fromCharCode(...w.subarray(0, 4)), 'RIFF'); assert.equal(d.getUint32(24, true), 31440);
  assert.equal(d.getInt16(46, true), 32767); assert.equal(d.getInt16(48, true), -32767);
});

test('the same file and settings always give the same sound', () => {
  const f = readFile(new Uint8Array(fs.readFileSync('samples/piton.bin'))), tl = registerStream(f, { hold: 2 });
  assert.equal(hash(synth(tl.regs, tl.frames, 524)), hash(synth(tl.regs, tl.frames, 524)));
});

test('pieces in a row, in a square grid, one at a time, and blended', () => {
  const pal = PALETTES.ntsc.u32, all = new Uint8Array(8 * 4096);
  for (let k = 0; k < 8; k++) for (let i = 0; i < 4096; i++) all[k * 4096 + i] = i < 2048 ? i & 0xff : (i * 7 + k * 31) & 0xff;
  const f = readFile(all);
  assert.equal(f.pieces.length, 8);
  const row = colourMap(f, pal), grid = colourMap(f, pal, { pieces: 'grid' });
  assert.deepEqual([row.w, row.h], [4 * 64 + 6, 2 * 64 + 2], 'eight pieces in a row: four across, two down');
  assert.deepEqual([grid.w, grid.h], [3 * 64 + 4, 3 * 64 + 4], 'eight pieces in a grid: three by three');
  const one = colourMap(f, pal, { pieces: 'one', one: 5 });
  assert.deepEqual([one.w, one.h], [64, 64]);
  assert.equal(one.rect[(5 * 4096) * 4], 0, 'the first byte of piece 5 is drawn');
  assert.equal(one.rect[0], -1, 'piece 0 is not');
  const blend = colourMap(f, pal, { pieces: 'blend' }), dimmed = colourMap(f, pal, { pieces: 'blend', dimShared: true });
  assert.deepEqual([blend.w, blend.h], [64, 64]);
  const [x, y] = hilbert(64, 100); assert.equal(blend.px[y * 64 + x], pal[100 >> 1], 'a byte every piece shares keeps its colour');
  assert.notEqual(dimmed.px[y * 64 + x], blend.px[y * 64 + x], 'and is dimmed when asked');
  const [x2, y2] = hilbert(64, 3000); assert.equal(dimmed.px[y2 * 64 + x2], blend.px[y2 * 64 + x2], 'a byte that differs is not dimmed');
  assert.equal(blend.rect[(7 * 4096 + 3000) * 4], x2, 'every piece\'s byte points at the blended cell');
  const ss = spriteStrip(f, pal, { pieces: 'blend', height: 128 });
  assert.equal(ss.w, 32 * 18 - 2, 'a blended sprite strip is one piece wide');
  const sg = spriteStrip(f, pal, { pieces: 'grid' });
  assert.equal(sg.w, 3 * (32 * 18 - 2) + 20, 'a sprite strip grid is three pieces wide');
});

test('remix: tempo, swing, transpose, scale and drums', async () => {
  const { remix, nearest, freq } = await import('../src/core/remix.js');
  const f = readFile(new Uint8Array(fs.readFileSync('samples/sample-cart.bin'))), T = opcodeMusic(f, decode(f));
  assert.equal(remix(T, {}), T, 'no remix leaves the score alone');
  assert.equal(remix(T, { tempo: 2 }).frames, Math.floor(T.frames / 2));
  assert.equal(remix(T, { tempo: 0.5 }).frames, T.frames * 2);
  const sw = remix(T, { swing: 0.5, beat: 4 });
  assert.ok(Math.abs(sw.frames - T.frames) <= T.frames / 8 + 4, 'swing keeps the length about the same');
  assert.deepEqual([...sw.marks.subarray(0, 12)].filter((_, i) => i % 2 === 0), [0, 0, 0, 0, 0, 0].map((_, k) => T.marks[Math.floor(k * 4 / 6) * 2]), 'the first beat is held longer');
  // An octave up halves the divider of a pure tone.
  assert.deepEqual(nearest(31440, 12, 12 * Math.log2(freq(31440, 12, 11) / 440) + 12), [12, 5]);
  const up = remix(T, { transpose: 12 });
  for (let j = 0; j < up.frames; j++) if (T.regs[j * 6] === 12 && T.regs[j * 6 + 2]) {
    const a = freq(31440, T.regs[j * 6], T.regs[j * 6 + 1]), b = freq(31440, up.regs[j * 6], up.regs[j * 6 + 1]);
    assert.ok(Math.abs(12 * Math.log2(b / a) - 12) < 1.1, `frame ${j}: an octave up, within a semitone`);
  }
  const major = remix(T, { scale: 'major' }), inC = new Set([0, 2, 4, 5, 7, 9, 11]);
  for (let j = 0; j < major.frames; j++) for (const ch of [0, 3]) {
    const c = major.regs[j * 6 + ch]; if (![4, 12, 6].includes(c)) continue;
    const semi = Math.round(12 * Math.log2(freq(31440, c, major.regs[j * 6 + ch + 1]) / 440) + 9 + 1200) % 12;   // semitones above C
    const err = Math.abs(12 * Math.log2(freq(31440, c, major.regs[j * 6 + ch + 1]) / 440) - Math.round(12 * Math.log2(freq(31440, c, major.regs[j * 6 + ch + 1]) / 440)));
    if (err < 0.35) assert.ok(inC.has(semi), `frame ${j}: a note of C major`);
  }
  const quiet = remix(T, { drums: false });
  for (let j = 0; j < quiet.frames; j++) for (const ch of [0, 3]) if ([2, 3, 7, 8, 9, 14, 15].includes(quiet.regs[j * 6 + ch])) assert.equal(quiet.regs[j * 6 + ch + 2], 0);
});

test('samples: each byte is two 4-bit volumes', async () => {
  const { sampleStream } = await import('../src/core/remix.js');
  const { MIX } = await import('../src/core/tia.js');
  const f = readFile(Uint8Array.from([0xF0, 0x0F, 0x5A]));
  const s = sampleStream(f, { lines: 1, spf: 524, MIX });
  assert.equal(s.pcm.length, 6 * 2, 'six volumes, two samples a line');
  assert.ok(s.pcm[0] > 0.5 && s.pcm[2] < 0, 'loud, then silent');
  const hi = sampleStream(f, { lines: 1, both: false, spf: 524, MIX });
  assert.equal(hi.pcm.length, 3 * 2);
});

test('cartridge schemes: 3E carts are read in 2K slices, the last always in view', async () => {
  const { detectScheme } = await import('../src/core/scheme.js');
  const ls = new Uint8Array(fs.readFileSync('samples/last-spur.bin')), dd = new Uint8Array(fs.readFileSync('samples/dot-and-dash.bin'));
  assert.equal(detectScheme(ls), '3E'); assert.equal(detectScheme(new Uint8Array(fs.readFileSync('samples/still-life.bin'))), '3E');
  assert.equal(detectScheme(dd), 'F8'); assert.equal(detectScheme(new Uint8Array(fs.readFileSync('samples/piton.bin'))), '4K');
  assert.equal(detectScheme(new Uint8Array(300000)), 'raw');
  const f = readFile(ls);
  assert.equal(f.pieces.length, 32); assert.equal(f.pieces[0].base, 0xF000); assert.equal(f.pieces[31].base, 0xF800);
  assert.equal(f.pieces[0].reset, undefined, 'a slice that swaps has no start address');
  assert.ok(plausibleReset(f.pieces[31].reset), 'the last slice has the start address');
  assert.equal(addressOf(f, 31 * 2048 + 5), 0xF805);
  assert.equal(readFile(ls, 0, { split: 4096 }).pieces.length, 16, 'the visitor can still choose 4K pieces');
});

test('tracing finds code from the start address, and the rest is data', async () => {
  const { trace, decodeTraced, CODE } = await import('../src/core/trace.js');
  const f = readFile(new Uint8Array(fs.readFileSync('samples/sample-cart.bin'))), t = trace(f);
  const reset = f.bytes[4092] | (f.bytes[4093] << 8);
  assert.equal(t.kind[reset & 0xfff], CODE, 'the start is code');
  assert.equal(t.kind[0xF600 & 0xfff], 0, 'the digit pictures are data');
  const ins = decodeTraced(f, t.kind);
  assert.equal(ins.off[ins.at[reset & 0xfff]], reset & 0xfff);
  assert.equal(ins.data[ins.at[0x600]], 1);
  const T = opcodeMusic(f, ins);
  for (let fr = 0; fr < T.frames; fr++) { const g = T.marks[fr * 2]; if (!f.unused[g]) assert.ok(t.kind[g] === CODE, 'only code plays'); }
});

test('a guess at the sprite height', async () => {
  const { guessSprites } = await import('../src/core/sprites.js');
  const b = new Uint8Array(4096); b.fill(0xEA, 0, 1000);
  for (let k = 0; k < 40; k++) b.set([0, 0x18, 0x3c, 0x7e, 0xff, 0x7e, 0x3c, 0x18, 0x24, 0x42, 0x81, 0], 1000 + k * 12);
  const g = guessSprites(readFile(b));
  assert.equal(g.height, 12); assert.equal(g.shift, 1000 % 12, 'columns start where each sprite starts');
  const r = new Uint8Array(32768).map((_, i) => (Math.imul(i, 2654435761) >>> 13) & 255);
  assert.equal(guessSprites(readFile(r)), null, 'random bytes repeat at no height');
});

test('SECAM has eight colours at PAL\'s rate', () => {
  assert.equal(new Set(PALETTES.secam.u32).size, 8);
  assert.equal(sampleRate('secam'), 31200);
});

test('the Watch screen: looks, curved glass, smooth scrolling, sprite view and cards', async () => {
  const { watchPixels } = await import('../src/core/look.js');
  const { screenPixels, SX, SY } = await import('../src/core/screen.js');
  const { titleCard, endCard } = await import('../src/core/cards.js');
  const f = readFile(new Uint8Array(fs.readFileSync('samples/piton.bin'))), pal = PALETTES.ntsc.u32;
  const P = watchPixels(f, pal, 'ntsc', 2000), Q = watchPixels(f, pal, 'ntsc', 2000, { line: 400.5 });
  assert.equal(P.px.length, 160 * 193); assert.equal(Q.frac, 0.5);
  for (const look of ['off', 'scan', 'crt', 'static', 'rf']) {
    const a = screenPixels(P.px, P.H, { look, frame: 3, cur: 2000 }), b = screenPixels(P.px, P.H, { look, frame: 3, cur: 2000 });
    assert.equal(a.length, 160 * SX * 192 * SY); assert.deepEqual(a, b, `${look}: the same every time`);
  }
  const curved = screenPixels(P.px, P.H, { curve: true, marker: false });
  assert.equal(curved[0], 0xff000000, 'the corner of curved glass is bezel');
  const sprite = watchPixels(f, pal, 'ntsc', 2000, { view: 'sprite' }), row = 96 * 160, v = f.bytes[2000];
  for (let bit = 0; bit < 8; bit++) assert.equal(sprite.px[row + 64 + bit * 4] !== 0xff000000, !!(v & (0x80 >> bit)), 'the middle line is the byte, as a quad-width player');
  for (const card of [titleCard(pal, 'ntsc', 'piton.bin', 'NTSC OPCODE MUSIC', 0), endCard(pal, 'pal', 0)]) assert.ok(card.px.some((c) => c !== 0xff000000));
});

test('a window read from part of a big file is the same as one read from the whole file', () => {
  const all = new Uint8Array(1_000_000); for (let i = 0; i < all.length; i++) all[i] = (i * 37) ^ (i >> 9);
  for (const start of [0, 5000, 400_000, 999_000]) {
    const a = readFile(all, start, { scheme: 'raw' });
    const off = windowStart(start, all.length), part = all.slice(off, off + WINDOW);
    const b = readFile(part, start, { scheme: 'raw', total: all.length, offset: off });
    assert.equal(b.start, a.start); assert.equal(b.total, a.total); assert.deepEqual(b.bytes, a.bytes);
    assert.deepEqual(b.pieces, a.pieces); assert.deepEqual(b.unused, a.unused);
  }
});
