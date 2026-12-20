// node tools/make-everyday.mjs: makes the "everyday files" examples in samples/ from our own
// material, so no one else's work is in the page:
//   picture.png  the postcard of the sample cart, as this page makes it
//   sound.wav    2 seconds of the sample cart's register stream, 8-bit, 15,720 samples a
//                second: one sample per NTSC TV line, so Listen's samples mode (1 line, high
//                half only) plays it back at 4 bits
//   text.txt     this project's MIT licence
import fs from 'node:fs';
import { open, timeline, picture } from '../src/core/pipeline.js';
import { PALETTES } from '../src/core/tables.js';
import { postcard } from '../src/core/postcard.js';
import { png } from '../cli/png.mjs';

const F = open(new Uint8Array(fs.readFileSync('samples/sample-cart.bin'))), pal = PALETTES.ntsc.u32, T = timeline(F, 'ntsc', { mode: 'reg' });
const p = postcard({ L: picture(F, pal, 'ntsc', { mode: 'cm' }), name: 'sample-cart.bin', what: '4K cartridge, register stream', pcm: T.pcm, bytes: F.f.bytes, pal });
fs.writeFileSync('samples/picture.png', png(p.px, p.w, p.h));

const RATE = 15720, n = 2 * RATE, data = Buffer.alloc(n);                      // T.rate is 31,440: two samples to one
let peak = 1e-6; for (let i = 0; i < 2 * n && i < T.pcm.length; i++) peak = Math.max(peak, Math.abs(T.pcm[i]));
for (let i = 0; i < n; i++) { const v = ((T.pcm[2 * i] ?? 0) + (T.pcm[2 * i + 1] ?? 0)) / 2; data[i] = Math.max(0, Math.min(255, Math.round(128 + (v / peak) * 120))); }
const h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
fs.writeFileSync('samples/sound.wav', Buffer.concat([h, data]));

fs.copyFileSync('LICENSE', 'samples/text.txt');
console.log('wrote samples/picture.png, sound.wav and text.txt');
