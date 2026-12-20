// node --test test/: the everyday examples do what the page says they do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { open, timeline } from '../src/core/pipeline.js';

const corr = (a, b) => {
  const n = Math.min(a.length, b.length); let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; } return ab / Math.sqrt(aa * bb);
};

test('the WAV example plays back in samples mode, 1 line, high half only', () => {
  const b = new Uint8Array(fs.readFileSync('samples/sound.wav')), wave = b.subarray(44);
  const T = timeline(open(b), 'ntsc', { mode: 'smp', lines: 1, both: false, runs: true });
  // the samples mode plays 2 output samples per byte; compare its output with the WAV's own wave
  const heard = new Float32Array(wave.length); for (let i = 0; i < wave.length; i++) heard[i] = T.pcm[2 * (44 + i)];
  const r = corr(heard.subarray(1000, 30000), Float32Array.from(wave.subarray(1000, 30000)));
  assert.ok(r > 0.8, 'the 4-bit playback follows the wave: correlation ' + r.toFixed(3));
});

test('the text example is 97% five hues, as its note says', () => {
  const b = fs.readFileSync('samples/text.txt'), hues = new Map();
  for (const v of b) hues.set(v >> 4, (hues.get(v >> 4) ?? 0) + 1);
  const top = [...hues.values()].sort((x, y) => y - x).slice(0, 5).reduce((s, x) => s + x, 0);
  assert.ok(top / b.length > 0.97, `five hues cover ${((100 * top) / b.length).toFixed(1)}% of the bytes`);
});
