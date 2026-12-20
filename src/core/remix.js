// Remix: plays the same score a different way. It works on a finished register list, so it
// applies to the register stream and opcode music alike, and never adds notes of its own:
//   tempo      faster or slower, by taking frames more or less often
//   swing      every other beat a little longer, the one after it shorter
//   transpose  every pitched note up or down by semitones
//   scale      every pitched note moved to the nearest note of a scale
//   drums      the noise voices on or off
// Pitches are tuned to the nearest AUDF the TIA can play, which is where 2600 music gets its
// slightly out-of-tune sound. The tuning follows the TIA's dividers: a tone's frequency is the
// audio clock / (AUDF + 1) / the length of its waveform for that AUDC.

// How long each AUDC's waveform is, in audio clocks. Pure tones are the ones a scale can use.
const WAVE = [0, 15, 465, 465, 2, 2, 31, 31, 511, 31, 31, 0, 6, 6, 93, 93];
const PURE = new Set([4, 5, 6, 10, 12, 13]);
export const NOISE = new Set([2, 3, 7, 8, 9, 14, 15]);

export const SCALES = {
  as: null,                                      // as the file plays it
  penta: [0, 3, 5, 7, 10],                        // A minor pentatonic
  minor: [0, 2, 3, 5, 7, 8, 10],                  // A minor
  major: [0, 2, 4, 5, 7, 9, 11].map((d) => (d + 3) % 12).sort((a, b) => a - b), // C major, counted from A
  blues: [0, 3, 5, 6, 7, 10],                     // A blues
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const freq = (clock, audc, audf) => (WAVE[audc] ? clock / (audf + 1) / WAVE[audc] : 0);
const semis = (f) => 12 * Math.log2(f / 440);    // semitones from A440

// The nearest pitch the TIA can play with this AUDC, as [audc, audf]. If the note is out of
// reach of this AUDC, the other pure tones are tried, so a note can move to another voice
// rather than jump an octave.
export function nearest(clock, audc, target) {
  let best = null;
  const tryVoice = (c) => { for (let f = 0; f < 32; f++) { const e = Math.abs(semis(freq(clock, c, f)) - target); if (!best || e < best.e) best = { c, f, e }; } };
  tryVoice(audc);
  if (best.e >= 0.5) for (const c of [12, 4, 6]) if (c !== audc) tryVoice(c);
  return [best.c, best.f];
}

function snap(target, scale) {
  const oct = Math.floor(target / 12), d = target - oct * 12;
  let best = 0, be = 99;
  for (const s of [...scale, scale[0] + 12]) { const e = Math.abs(d - s); if (e < be) { be = e; best = s; } }
  return oct * 12 + best;
}

// T: { regs, marks, frames }. beat: frames per beat, for swing. clock: the TIA audio clock.
export function remix(T, { tempo = 1, swing = 0, transpose = 0, scale = 'as', drums = true, beat = 4, clock = 31440, maxFrames = Infinity } = {}) {
  const sc = SCALES[scale];
  const plain = tempo === 1 && !swing && !transpose && !sc && drums;
  if (plain) return T;

  // Which source frame each output frame plays: swing first, then tempo.
  let order = [];
  if (swing && beat > 1) {
    for (let a = 0; a < T.frames; a += 2 * beat) {
      for (const [from, len] of [[a, Math.round(beat * (1 + swing))], [a + beat, Math.max(1, Math.round(beat * (1 - swing)))]]) {
        if (from >= T.frames) break;
        const have = Math.min(beat, T.frames - from), n = Math.max(1, Math.round(len * have / beat));
        for (let k = 0; k < n; k++) order.push(from + Math.floor(k * have / n));
      }
    }
  } else order = Array.from({ length: T.frames }, (_, i) => i);
  if (tempo !== 1) { const n = Math.max(1, Math.floor(order.length / tempo)), o = order; order = Array.from({ length: n }, (_, j) => o[Math.min(o.length - 1, Math.floor(j * tempo))]); }
  if (order.length > maxFrames) order.length = maxFrames;

  const regs = new Uint8Array(order.length * 6), marks = new Int32Array(order.length * 2), cache = new Map();
  order.forEach((s, j) => {
    regs.set(T.regs.subarray(s * 6, s * 6 + 6), j * 6); marks[j * 2] = T.marks[s * 2]; marks[j * 2 + 1] = T.marks[s * 2 + 1];
    for (const ch of [0, 3]) {
      const c = regs[j * 6 + ch], f = regs[j * 6 + ch + 1];
      if (!drums && NOISE.has(c)) { regs[j * 6 + ch + 2] = 0; continue; }
      if (!PURE.has(c) || (!sc && !transpose)) continue;
      const key = c * 32 + f;
      if (!cache.has(key)) {
        let t = semis(freq(clock, c, f));
        if (sc) t = snap(t, sc);
        cache.set(key, nearest(clock, c, t + transpose));
      }
      const [nc, nf] = cache.get(key); regs[j * 6 + ch] = nc; regs[j * 6 + ch + 1] = nf;
    }
  });
  return { ...T, regs, marks, frames: order.length };
}

// Listen mode three: the file as a sampled sound. Each byte is two 4-bit volumes, high half
// first (or the high half alone), written to AUDV0 with AUDC0 = 0, which holds the output
// steady at the volume: the trick 2600 games use for speech. `lines`: how many TV lines each
// volume lasts. Returns samples straight away, with a register list a frame at a time for the
// picture and the saved JSON.
export function sampleStream(f, { from = 0, lines = 2, both = true, runs = false, spf, maxFrames = 18000, MIX }) {
  const b = f.bytes, n = b.length, per = 2 * lines, cap = Math.floor(maxFrames * spf / per);
  // The volumes to play, and the byte each came from; an unused run is one frame of silence.
  const vol = [], from_ = [];
  for (let i = from; i < n && vol.length < cap;) {
    if (f.unused[i] && !runs) { let j = i; while (j < n && f.unused[j]) j++; for (let k = 0; k < Math.ceil(spf / per); k++) { vol.push(0); from_.push(i); } i = j; continue; }
    vol.push(b[i] >> 4); from_.push(i);
    if (both) { vol.push(b[i] & 15); from_.push(i); }
    i++;
  }
  const out = new Float32Array(Math.max(1, vol.length * per)), frames = Math.ceil(vol.length * per / spf);
  const regs = new Uint8Array(frames * 6), marks = new Int32Array(frames * 2);
  let y = 0, prev = 0, w = 0;
  for (let k = 0; k < vol.length; k++) {
    for (let s = 0; s < per; s++, w++) {
      const x = MIX[vol[k]]; y = 0.995 * (y + x - prev); prev = x; out[w] = y * 0.8;
      if (w % spf === 0) { const fr = w / spf; regs[fr * 6 + 2] = vol[k]; marks[fr * 2] = from_[k]; marks[fr * 2 + 1] = 1; }
    }
  }
  return { regs, marks, frames, pcm: out, capped: vol.length >= cap };
}
