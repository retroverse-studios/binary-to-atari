// node --test test/: the command line makes the same sound as the page's code, and its files open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { open, timeline } from '../src/core/pipeline.js';
import { wav } from '../src/core/tia.js';
import { zip } from '../src/core/zip.js';

const cli = (...a) => spawnSync(process.execPath, ['cli/binary-to-atari.mjs', ...a], { encoding: 'utf8' });

test('look, listen, sheet and watch from the command line', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'b2a-cli-'));
  try {
    let r = cli('look', 'samples/piton.bin', '-o', out); assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(path.join(out, 'piton cm ntsc.png')).toString('latin1', 1, 4), 'PNG');
    r = cli('look', 'samples/still-life.bin', '--each', '-o', out); assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readdirSync(out).filter((f) => f.startsWith('still-life piece')).length, 16, 'one PNG for each 2K slice');
    r = cli('listen', 'samples/piton.bin', '--listen', 'ops', '--tempo', '150', '--json', '-o', out); assert.equal(r.status, 0, r.stderr);
    const F = open(new Uint8Array(fs.readFileSync('samples/piton.bin'))), T = timeline(F, 'ntsc', { mode: 'ops', remix: { tempo: 1.5 } });
    assert.deepEqual(fs.readFileSync(path.join(out, 'piton ops ntsc.wav')), Buffer.from(wav(T.pcm, T.rate)), 'the same sound as the page makes');
    assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'piton registers.json'), 'utf8')).frames.length, T.frames);
    r = cli('sheet', 'samples', '-o', path.join(out, 'sheet.png')); assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.statSync(path.join(out, 'sheet.png')).size > 1000);
    if (!spawnSync('ffmpeg', ['-version']).error) {
      r = cli('watch', 'samples/piton.bin', '--seconds', '1', '-o', out); assert.equal(r.status, 0, r.stderr);
      const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(out, 'piton watch reg ntsc.mp4')], { encoding: 'utf8' });
      assert.ok(Math.abs(parseFloat(p.stdout) - 5) < 0.2, 'one second and two seconds of card each end: ' + p.stdout);
    }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('a ZIP of stored files', () => {
  const z = Buffer.from(zip([{ name: 'a.txt', data: new TextEncoder().encode('hello') }, { name: 'b.txt', data: new Uint8Array(3) }]));
  assert.equal(z.readUInt32LE(0), 0x04034b50); assert.equal(z.readUInt16LE(z.length - 12), 2);
  assert.equal(z.readUInt32LE(14), 0x3610a686, 'the CRC of "hello"');
});
