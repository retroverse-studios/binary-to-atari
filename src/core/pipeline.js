// The steps from a file to its pictures and sound, shared by the page and the command line,
// so both give the same result for the same settings.
import { readFile } from './file.js';
import { detectScheme } from './scheme.js';
import { decode } from './cpu.js';
import { trace, decodeTraced } from './trace.js';
import { registerStream, opcodeMusic, MAX_FRAMES } from './listen.js';
import { remix, sampleStream } from './remix.js';
import { synth, MIX } from './tia.js';
import { TV, samplesPerFrame, sampleRate } from './tv.js';
import { colourMap, spriteStrip, tvFrame } from './look.js';

// A window of the file, read, decoded both ways and traced.
export function open(all, { start = 0, split = 'auto', scheme = detectScheme(all), total = all.length, offset = 0 } = {}) {
  const f = readFile(all, start, { split, scheme, total, offset }), tr = trace(f);
  return { f, scheme, tr, insAll: decode(f), insTr: decodeTraced(f, tr.kind) };
}

export const LISTEN_DEFAULTS = { mode: 'reg', from: 0, hold: 1, oneChannel: false, step: 4, opsWhat: 'code', lines: 2, both: true, remix: {} };

// The sound and its register list: { regs, marks, frames, pcm, fps, spf, rate, capped, allBytes }.
// allBytes: true when opcode music was asked to play only code but the file is no cartridge or
// the trace found almost none.
export function timeline(F, tv, settings = {}) {
  const o = { ...LISTEN_DEFAULTS, ...settings }, f = F.f, spf = samplesPerFrame(tv), rate = sampleRate(tv), fps = TV[tv].fps;
  if (o.mode === 'smp') return { ...sampleStream(f, { from: o.from, lines: o.lines, both: o.both, runs: o.runs, spf, maxFrames: MAX_FRAMES, MIX }), fps, spf, rate };
  let tl, allBytes = false;
  if (o.mode === 'reg') tl = registerStream(f, { from: o.from, hold: o.hold, oneChannel: o.oneChannel });
  else {
    const code = o.opsWhat === 'code' && F.tr.entries >= 16 && F.scheme !== 'raw';   // a file that is no cartridge has no program to follow allBytes = o.opsWhat === 'code' && !code;
    tl = opcodeMusic(f, code ? F.insTr : F.insAll, { from: o.from, step: o.step });
  }
  tl = remix(tl, { ...o.remix, beat: o.mode === 'ops' ? o.step : 6, clock: rate, maxFrames: MAX_FRAMES });
  return { ...tl, fps, spf, rate, allBytes, pcm: synth(tl.regs, tl.frames, spf) };
}

// One Look picture. mode: cm, ss or tv; the rest as colourMap, spriteStrip and tvFrame take them.
export function picture(F, pal, tv, { mode = 'cm', ...o } = {}) {
  const kind = F.tr.kind;
  if (mode === 'ss') return spriteStrip(F.f, pal, { kind, ...o });
  if (mode === 'tv') return tvFrame(F.f, pal, tv, o);
  return colourMap(F.f, pal, { kind, ...o });
}
