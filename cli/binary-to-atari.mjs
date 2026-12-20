#!/usr/bin/env node
// binary-to-atari: the page's readings from the command line, for one file or a whole folder.
// It uses the same code as the page (src/core), so the same file and settings give the same
// picture and sound. Run with no arguments for help.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { open, timeline, picture } from '../src/core/pipeline.js';
import { PALETTES } from '../src/core/tables.js';
import { TV } from '../src/core/tv.js';
import { wav } from '../src/core/tia.js';
import { watchPixels } from '../src/core/look.js';
import { screenPixels, SX, SY } from '../src/core/screen.js';
import { titleCard, endCard } from '../src/core/cards.js';
import { contactSheet } from '../src/core/sheet.js';
import { postcard } from '../src/core/postcard.js';
import { png } from './png.mjs';

const HELP = `binary-to-atari: any file as an Atari 2600 would show and play it

  binary-to-atari look   FILE|FOLDER...   a picture (PNG)
  binary-to-atari listen FILE|FOLDER...   the sound (WAV), and its register list with --json
  binary-to-atari watch  FILE|FOLDER...   the rolling TV picture with its sound (MP4 or WebM, needs ffmpeg)
  binary-to-atari sheet  FILE|FOLDER...   one picture of every file, named (PNG)
  binary-to-atari rom    FILE|FOLDER...   a 2600 cartridge that plays the sound and rolls the picture
  binary-to-atari postcard FILE|FOLDER... one 1200 x 630 picture to post: the Look picture, the name, the sound's shape

For every command
  --tv ntsc|pal|secam       TV standard (ntsc)
  --out DIR | -o DIR        where to write (beside each file); for sheet, the file name
  --window N                which 64 KB of a big file, in 4K steps (0)
  --split auto|4096|2048|1024   how to cut the file (auto: as its cartridge does)

look and sheet
  --mode cm|ss|tv           colour map, sprite strip or TV frames (cm)
  --pieces row|grid|one|blend --one N --dim   how to lay out the pieces (row; grid for sheet)
  --mark none|tint|data     mark code and data (none)
  --layout hil|rows         colour map layout (hil)
  --height N --shift N --flip --narrow --colour N   sprite strip
  --frame N --bg --mirror   TV frames
  --each                    look: one PNG for each piece
  --scale N                 look: size of a pixel (4 for cm, 2 for ss, 2 for tv)

listen, watch and rom
  --listen reg|ops|smp      register stream, opcode music or samples (reg)
  --hold N --one-channel    register stream
  --step N --every-byte     opcode music (plays only traced code unless --every-byte)
  --lines N --high-only --runs   samples (--runs: play long runs of one value too)
  --tempo P --swing P --transpose N --scale-to as|penta|minor|major|blues|chromatic --no-drums
  --json                    listen: also the register list

watch
  --seconds N               only the first N seconds
  --look off|scan|crt|static|rf   (crt)   --curve --bleed --tune --no-smooth --no-cards
  --lines-of 5|1|sprite     what each TV line shows (5)
  --format mp4|webm         (mp4)

rom
  --max-banks 1|2|4|8       the largest cartridge: 4K, 8K, 16K or 32K (8)
  --lines-of 5|1 --mirror   what each TV line shows, as in Watch
`;

// ---------- arguments ----------
const argv = process.argv.slice(2), cmd = argv.shift();
const BOOL = new Set(['dim', 'flip', 'narrow', 'bg', 'mirror', 'each', 'one-channel', 'every-byte', 'high-only', 'no-drums', 'json', 'curve', 'bleed', 'tune', 'no-smooth', 'no-cards', 'runs']);
const flags = {}, files = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-o') flags.out = argv[++i];
  else if (a.startsWith('--')) {
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) flags[k] = v;
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--') && !BOOL.has(k)) flags[k] = argv[++i];
    else flags[k] = true;
  } else files.push(a);
}
const num = (k, d) => (flags[k] === undefined ? d : Number(flags[k]));
const str = (k, d) => (flags[k] === undefined || flags[k] === true ? d : String(flags[k]));

if (!cmd || cmd === 'help' || cmd === '--help' || !['look', 'listen', 'watch', 'sheet', 'rom', 'postcard'].includes(cmd) || !files.length) {
  console.log(HELP); process.exit(cmd && cmd !== 'help' && cmd !== '--help' ? 1 : 0);
}

// Every file named, and every file in each folder named (not hidden ones), in order.
const inputs = files.flatMap((p) => fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).filter((n) => !n.startsWith('.')).sort().map((n) => path.join(p, n)).filter((f) => fs.statSync(f).isFile())
  : [p]);
const tv = str('tv', 'ntsc'), pal = PALETTES[tv].u32;
if (!TV[tv]) { console.error('--tv must be ntsc, pal or secam'); process.exit(1); }
const outFor = (file, ext) => {
  const dir = flags.out && cmd !== 'sheet' ? flags.out : path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, path.basename(file).replace(/\.[^.]*$/, '') + ext);
};
const read = (file) => open(new Uint8Array(fs.readFileSync(file)), { start: num('window', 0) * 4096, split: str('split', 'auto') });

function lookSettings(F, defaults = {}) {
  return {
    mode: str('mode', 'cm'), pieces: str('pieces', defaults.pieces ?? 'row'), one: num('one', 0), dimShared: !!flags.dim, mark: str('mark', 'none'),
    layout: str('layout', 'hil'), height: num('height', 128), shift: num('shift', 0), flip: !!flags.flip, wide: !flags.narrow, colour: num('colour', 15),
    frame: num('frame', 0), bgOnly: !!flags.bg, mirror: !!flags.mirror,
  };
}
function listenSettings() {
  return {
    mode: str('listen', 'reg'), hold: num('hold', 1), oneChannel: !!flags['one-channel'], step: num('step', 4), opsWhat: flags['every-byte'] ? 'all' : 'code',
    lines: num('lines', 2), both: !flags['high-only'], runs: !!flags.runs,
    remix: { tempo: num('tempo', 100) / 100, swing: num('swing', 0) / 100, transpose: num('transpose', 0), scale: str('scale-to', 'as'), drums: !flags['no-drums'] },
  };
}
const write = (file, data) => { fs.writeFileSync(file, data); console.log('wrote', file); };

// ---------- the commands ----------
async function run() {
  if (cmd === 'sheet') {
    const items = inputs.map((file) => { const F = read(file); return { name: path.basename(file), L: picture(F, pal, tv, lookSettings(F, { pieces: 'grid' })) }; });
    const s = contactSheet(items, { tile: num('tile', 256) });
    write(flags.out || 'contact-sheet.png', png(s.px, s.w, s.h));
    return;
  }
  for (const file of inputs) {
    const F = read(file);
    if (cmd === 'look') {
      const o = lookSettings(F), k = num('scale', o.mode === 'cm' ? 4 : 2);
      const one = (L, suffix) => write(outFor(file, `${suffix} ${o.mode} ${tv}.png`), png(L.px, L.w, L.h, L.sx * k, k));
      if (flags.each && o.mode !== 'tv') F.f.pieces.forEach((_, n) => one(picture(F, pal, tv, { ...o, pieces: 'one', one: n }), ` piece ${String(n).padStart(2, '0')}`));
      else one(picture(F, pal, tv, o), '');
    } else if (cmd === 'listen') {
      const ls = listenSettings(), T = timeline(F, tv, ls);
      write(outFor(file, ` ${ls.mode} ${tv}.wav`), wav(T.pcm, T.rate));
      if (flags.json) {
        const frames = []; for (let f = 0; f < T.frames; f++) frames.push([...T.regs.subarray(f * 6, f * 6 + 6)]);
        write(outFor(file, ` registers.json`), JSON.stringify({ file: path.basename(file), tv, fps: T.fps, listen: ls.mode, remix: ls.remix, registers: ['AUDC0', 'AUDF0', 'AUDV0', 'AUDC1', 'AUDF1', 'AUDV1'], frames }));
      }
    } else if (cmd === 'watch') {
      await watch(file, F);
    } else if (cmd === 'postcard') {
      const ls = listenSettings(), T = timeline(F, tv, ls), k = F.f.kind.split(':')[0].replace(/ in 4K pieces.*/, '');
      const what = `${/^[A-Z0-9+]+$/.test(k) ? k + ' cartridge' : k}, ${{ reg: 'register stream', ops: 'opcode music', smp: 'samples' }[ls.mode]}`;
      const p = postcard({ L: picture(F, pal, tv, lookSettings(F)), name: path.basename(file), what, pcm: T.pcm, bytes: F.f.bytes, pal });
      write(outFor(file, ` postcard ${tv}.png`), png(p.px, p.w, p.h));
    } else if (cmd === 'rom') {
      const ls = listenSettings(), T = timeline(F, tv, ls), lines = str('lines-of', '5');
      const { buildRom } = await import('../src/core/rom.js');
      const r = buildRom(F.f, T, { tv, bpl: lines === '1' ? 1 : 5, mirror: !!flags.mirror, maxBanks: num('max-banks', 8) });
      write(outFor(file, ` ${ls.mode} ${tv}.a26`), r.bytes);
      console.log(`  ${r.seconds.toFixed(1)} s of ${(T.frames / T.fps).toFixed(1)} s fit in ${r.bytes.length / 1024}K (${r.scheme})`);
    }
  }
}

// Draws every frame and hands them to ffmpeg with the sound.
async function watch(file, F) {
  if (spawnSync('ffmpeg', ['-version']).error) { console.error('watch needs ffmpeg on the PATH'); process.exit(1); }
  const ls = listenSettings(), T = timeline(F, tv, ls), fmt = str('format', 'mp4');
  const n = flags.seconds ? Math.min(T.frames, Math.round(num('seconds', 0) * T.fps)) : T.frames, lead = flags['no-cards'] ? 0 : 2 * T.fps;
  const lines = str('lines-of', '5'), view = lines === 'sprite' ? 'sprite' : 'tv', bpl = view === 'sprite' ? 1 : Number(lines);
  const look = { look: str('look', 'crt'), curve: !!flags.curve, bleed: !!flags.bleed, tune: !!flags.tune };
  const raw = (k) => Math.floor(Math.max(0, T.marks[Math.max(0, Math.min(T.frames - 1, k)) * 2]) / bpl);
  const lineAt = (k) => { if (flags['no-smooth']) return raw(k); let s = 0; for (let d = -8; d <= 8; d++) s += raw(k + d); return s / 17; };
  const what = `${TV[tv].name} ${{ reg: 'register stream', ops: 'opcode music', smp: 'samples' }[ls.mode]}`.toUpperCase();
  const H = TV[tv].visible, W = 160 * SX, HH = H * SY;
  const pcm = new Float32Array((n + 2 * lead) * T.spf); pcm.set(T.pcm.subarray(0, n * T.spf), lead * T.spf);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'binary-to-atari-')), audio = path.join(tmp, 'sound.wav');
  fs.writeFileSync(audio, wav(pcm, T.rate));
  const out = outFor(file, ` watch ${ls.mode} ${tv}.${fmt}`);
  const codec = fmt === 'webm' ? ['-c:v', 'libvpx-vp9', '-b:v', '4M', '-c:a', 'libopus'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-c:a', 'aac', '-movflags', '+faststart'];
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${HH}`, '-r', String(T.fps), '-i', '-', '-i', audio, ...codec, '-shortest', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => ff.on('exit', (c) => (c ? no(new Error('ffmpeg failed')) : ok())));
  const frames = n + 2 * lead;
  for (let k = 0; k < frames; k++) {
    let P, cur = 0, still = true;
    if (k < lead) P = titleCard(pal, tv, path.basename(file), what, k >> 2);
    else if (k >= lead + n) P = endCard(pal, tv, (k - lead - n) >> 2);
    else { const f = k - lead; cur = T.marks[f * 2]; P = watchPixels(F.f, pal, tv, cur, { bpl, view, mirror: !!flags.mirror, colour: num('colour', 15), line: lineAt(f) }); still = false; }
    const px = screenPixels(P.px, P.H, { ...look, tune: look.tune && !still, frame: k - lead, cur, frac: P.frac, marker: !still });
    if (!ff.stdin.write(Buffer.from(px.buffer))) await new Promise((r) => ff.stdin.once('drain', r));
    if (k % 300 === 0) process.stdout.write(`\r  ${Math.round((k / frames) * 100)}%`);
  }
  ff.stdin.end(); await done; process.stdout.write('\r');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('wrote', out);
}

run().catch((e) => { console.error(e.message); process.exit(1); });
