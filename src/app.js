// The page: wires the controls to the reading, picture and sound code in core/.
import { PALETTES } from './core/tables.js';
import { TV, samplesPerFrame, sampleRate } from './core/tv.js';
import { detectScheme } from './core/scheme.js';
import { readFile, plausibleReset, pieceIndex, addressOf, windowStart, WINDOW, PIECE } from './core/file.js';
import { decode, format } from './core/cpu.js';
import { trace, decodeTraced } from './core/trace.js';
import { guessSprites } from './core/sprites.js';
import { colourMap, spriteStrip, tvFrame, tvFrameCount, watchPixels } from './core/look.js';
import { registerStream, opcodeMusic, MAX_FRAMES } from './core/listen.js';
import { synth, wav, MIX } from './core/tia.js';
import { open, timeline } from './core/pipeline.js';
import { screenPixels, SX, SY } from './core/screen.js';
import { titleCard, endCard } from './core/cards.js';
import { videoSupport, renderVideo, recordVideo } from './video.js';
import { renderGif } from './gif.js';
import { settingsHash, applyHash } from './settings.js';
import { zip } from './core/zip.js';
import { contactSheet } from './core/sheet.js';
import { buildRom } from './core/rom.js';
import { postcard } from './core/postcard.js';

const EXAMPLES = EXAMPLE_CARTS;   // put in by the build: [{ id, title, note, link, b64, first }]
const OPENING = EXAMPLES.find((e) => e.first) ?? EXAMPLES[0];   // what the page opens on
const OTHER = 1 << 24;            // in a comparison, bytes of the second file are numbered from here

const $ = (id) => document.getElementById(id);
const hex = (v, n = 2) => v.toString(16).toUpperCase().padStart(n, '0');
const radio = (n) => document.querySelector(`input[name=${n}]:checked`).value;
const setRadio = (n, v) => { const e = document.querySelector(`input[name=${n}][value=${v}]`); if (e && !e.checked) { e.checked = true; e.dispatchEvent(new Event('change')); } };
const tvName = () => radio('tv');
const pal = () => PALETTES[tvName()];
const msg = (t) => { $('xMsg').textContent = t; };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// An example cart, unpacked from the gzip the build stored it in.
// This page itself, as the browser holds it.
const thisPage = () => new TextEncoder().encode('<!DOCTYPE html>\n' + document.documentElement.outerHTML);
const unpack = async (ex) => new Uint8Array(await new Response(new Blob([fromB64(ex.b64)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

const S = {
  src: null, name: '', example: null, f: null, ins: null, other: null,
  look: null, tl: null, startByte: 0, hoverByte: -1, playByte: -1, playLen: 1,
  audio: null, ctx: null, busy: false,
};

// ---------- opening a file ----------
// A file's bytes. A file bigger than BIG is read one window at a time, so a film of several
// gigabytes never has to fit in memory: `all` then holds only the window that begins at
// `offset`, out of `total` bytes. Files that big are never cartridges.
const BIG = 4 << 20;
const whole = (all) => ({ all, offset: 0, total: all.length, file: null });
const fromFile = async (file) => file.size > BIG ? { all: new Uint8Array(0), offset: -1, total: file.size, file } : whole(new Uint8Array(await file.arrayBuffer()));
const within = (src) => ({ total: src.total, offset: src.offset, ...(src.file ? { scheme: 'raw' } : {}) });
const needs = (src, start) => !!src?.file && src.offset !== windowStart(start, src.total);
async function bring(src, start) {
  const s = windowStart(start, src.total), b = new Uint8Array(await src.file.slice(s, s + WINDOW).arrayBuffer());
  src.all = b; src.offset = s;
}

function load(src, name, example = null, { at = 0, win = 0, scheme = null } = {}) {
  stop(); emuStop();
  S.src = src; S.name = name; S.example = example; S.hoverByte = -1; S.scheme = scheme ?? (src.file ? 'raw' : detectScheme(src.all));
  $('example').value = example?.id ?? '';
  openWindow(win * PIECE, at);
}

function openWindow(start, at = 0) {
  stop();
  const s = windowStart(start, S.src.total), late = [S.src, S.other].filter((x) => needs(x, s));
  if (late.length) {     // read the window first; a later choice made meanwhile wins
    const n = ++ticket;
    Promise.all(late.map((x) => bring(x, s))).then(() => { if (n === ticket) openWindow(start, at); }, (e) => msg('The file could not be read: ' + e.message));
    return;
  }
  S.F = open(S.src.all, { start, split: $('split').value, scheme: S.scheme, total: S.src.total, offset: S.src.offset }); S.f = S.F.f; S.insAll = S.F.insAll; S.tr = S.F.tr; S.insTr = S.F.insTr;
  S.startByte = Math.min(at, Math.max(0, S.f.bytes.length - 1));
  if (S.other) S.other.f = readFile(S.other.all, S.f.start, { split: S.f.pieces[0].size, ...within(S.other) });
  const f = S.f;
  $('fname').textContent = S.name || 'No file';
  $('fmeta').textContent = `${f.total.toLocaleString()} bytes · ${f.kind}`;
  $('fnote').innerHTML = ''; $('ssNote').textContent = '';
  if (S.example) {
    $('fnote').textContent = S.example.note + ' ';
    if (S.example.link) { const a = document.createElement('a'); a.href = S.example.link; a.textContent = 'About the game'; $('fnote').append(a); }
  }
  $('winRow').hidden = !f.windowed;
  if (f.windowed) {
    const r = $('winRange'); r.max = Math.ceil((f.total - WINDOW) / PIECE); r.value = f.start === f.total - WINDOW ? r.max : f.start / PIECE;
    windowLabel();
  }
  let code = 0; for (const k of S.tr.kind) code += k > 0;
  $('traceNote').textContent = `Following the program from its start address reaches ${code.toLocaleString()} bytes of code (${Math.round(code * 100 / Math.max(1, f.bytes.length))}%). Code reached only through a table of addresses is missed and shows as data.`;
  pieces(); compareLabel(); render(); buildTimeline();
}
function windowLabel() {
  const t = S.src.total, s = Math.min(+$('winRange').value * PIECE, t - WINDOW), e = Math.min(t, s + WINDOW);
  $('winLabel').textContent = `bytes $${hex(s, 5)} to $${hex(e - 1, 5)} of ${t.toLocaleString()}`;
}

// Each open takes a ticket, so a slow one finishing after a later choice is dropped.
let ticket = 0;
async function openFile(file) { if (!file) return; const n = ++ticket, src = await fromFile(file); if (n === ticket) load(src, file.name); }
async function openExample(id) {
  const ex = EXAMPLES.find((e) => e.id === id) ?? OPENING;
  if (ex.settings) applyHash(ex.settings);          // the settings that show this example best
  const n = ++ticket, b = ex.self ? thisPage() : await unpack(ex); if (n === ticket) load(whole(b), ex.file, ex);
}

function pieces() {
  const f = S.f;
  $('pieces').innerHTML = f.pieces.map((p, k) => {
    let un = 0; for (let i = p.off; i < p.off + p.len; i++) un += f.unused[i];
    const r = p.reset === undefined ? `<span class="mute">${p.len < p.size ? 'short piece' : 'a slice: no start address'}</span>`
      : plausibleReset(p.reset) ? `<span class="ok">$${hex(p.reset, 4)} plausible</span>` : `<span class="no">$${hex(p.reset, 4)} not a cart start</span>`;
    return `<tr><td>${k}${f.windowed ? ` <span class="mono mute">@$${hex(f.start + p.off, 5)}</span>` : ''}</td><td class="mono">$${hex(p.base, 4)} · ${p.len} B</td><td class="mono">${r}</td><td>${Math.round(un * 100 / p.len)}%</td></tr>`;
  }).join('');
}

// ---------- comparing two files ----------
async function openOther(file) {
  if (!file) return;
  S.other = { ...(await fromFile(file)), name: file.name, f: null };
  setRadio('view', 'look'); openWindow(S.f.start, S.startByte);
}
function compareLabel() {
  $('cmpRow').hidden = !S.other; $('cmp').hidden = !!S.other;
  if (!S.other) return;
  const a = S.f.bytes, b = S.other.f.bytes, n = Math.min(a.length, b.length);
  let d = Math.abs(a.length - b.length); for (let i = 0; i < n; i++) d += a[i] !== b[i];
  $('cmpLabel').textContent = `Comparing with ${S.other.name}, on the right or below: ${d.toLocaleString()} of ${Math.max(a.length, b.length).toLocaleString()} bytes differ. The same bytes are dimmed.`;
}

// ---------- look ----------
function lookOf(f, main = true, { mode = radio('look'), ...over } = {}) {
  const p = pal().u32, pc = { pieces: $('pcLay').value, one: +$('pcOne').value, dimShared: $('pcDim').checked, kind: main ? S.tr.kind : null, mark: $('mark').value, ...over };
  if (mode === 'cm') return colourMap(f, p, { layout: $('cmLayout').value, ...pc });
  if (mode === 'ss') return spriteStrip(f, p, { height: +$('ssH').value, shift: +$('ssShift').value, flip: $('ssFlip').checked, wide: $('ssWide').checked, colour: +$('ssCol').value, ...pc });
  const bgOnly = $('tvBg').checked, K = tvFrameCount(f, tvName(), bgOnly), fr = $('tvF');
  if (main) { fr.max = K - 1; if (+fr.value > K - 1) fr.value = K - 1; $('tvFn').textContent = `${+fr.value + 1} of ${K}`; }
  return tvFrame(f, p, tvName(), { bgOnly, mirror: $('tvMir').checked, frame: +fr.value });
}

// Two pictures side by side (or one above the other), with the bytes that match dimmed.
function compose(A, B) {
  const a = S.f.bytes, b = S.other.f.bytes, dim = (c) => ((c >>> 2) & 0x3f3f3f) | 0xff000000;
  for (const [L, mine, theirs] of [[A, a, b], [B, b, a]]) for (let k = 0; k < L.px.length; k++) { const g = L.c2b[k]; if (g >= 0 && g < theirs.length && mine[g] === theirs[g]) L.px[k] = dim(L.px[k]); }
  const side = A.w * A.sx <= 620, gap = 6, W = side ? A.w + gap + B.w : Math.max(A.w, B.w), H = side ? Math.max(A.h, B.h) : A.h + gap + B.h;
  const ox = side ? A.w + gap : 0, oy = side ? 0 : A.h + gap;
  const L = { w: W, h: H, sx: A.sx, px: new Uint32Array(W * H).fill(0xff0b0908), c2b: new Int32Array(W * H).fill(-1), rect: A.rect, tv: A.tv };
  for (let y = 0; y < A.h; y++) { L.px.set(A.px.subarray(y * A.w, (y + 1) * A.w), y * W); L.c2b.set(A.c2b.subarray(y * A.w, (y + 1) * A.w), y * W); }
  for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) { const k = (y + oy) * W + x + ox, g = B.c2b[y * B.w + x]; L.px[k] = B.px[y * B.w + x]; L.c2b[k] = g < 0 ? -1 : g + OTHER; }
  return L;
}

function applyView() {
  const w = radio('view') === 'watch', mode = radio('look');
  for (const m of ['cm', 'ss', 'tv']) $('opt-' + m).hidden = w || m !== mode;
  const np = S.f ? S.f.pieces.length : 1, lay = $('pcLay').value;
  $('opt-pc').hidden = w || mode === 'tv' || np < 2; $('opt-mark').hidden = w || mode === 'tv';
  $('pcOneBox').hidden = lay !== 'one'; $('pcDimBox').hidden = lay !== 'blend';
  const one = $('pcOne'); one.max = np - 1; if (+one.value > np - 1) one.value = np - 1;
  if (S.f) $('pcOneN').textContent = `${+one.value} of ${np - 1} · $${hex(S.f.pieces[+one.value].base, 4)}`;
  $('lookModes').hidden = w; $('opt-watch').hidden = !w; $('opt-watch2').hidden = !w; $('scr').hidden = w; $('wv').hidden = !w;
  $('hover').hidden = w; $('watchHint').hidden = !w; $('cmpOpen').hidden = false; $('cmp').hidden = w || !!S.other;
  return w;
}
// The instruction list the listing shows: traced, or every byte as an instruction.
const insL = () => ($('listWhat').value === 'all' ? S.insAll : S.insTr);
const nowByte = () => (S.audio && S.playByte >= 0 ? S.playByte : S.startByte);

function render() {
  if (!S.f) return;
  $('ssSw').style.background = `rgb(${pal().rgb[+$('ssCol').value]})`;
  const sh = $('ssShift'); sh.max = +$('ssH').value - 1; if (+sh.value > +sh.max) sh.value = sh.max; $('ssShiftN').textContent = sh.value;
  if (applyView()) { drawStill($('wv'), nowByte()); return; }
  let L = lookOf(S.f);
  if (S.other) L = compose(L, lookOf(S.other.f, false));
  S.look = L;
  const cv = $('cv'); cv.width = L.w; cv.height = L.h; cv.style.aspectRatio = `${L.w * L.sx}/${L.h}`;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(L.px.buffer), L.w, L.h), 0, 0);
  sizeOvl(); drawOvl();
}
function byteRect(g) {
  const L = S.look; if (!L || g < 0 || g >= S.f.bytes.length) return null;
  if (L.tv) { const f = Math.floor(g / L.tv.bpf), y = Math.floor((g % L.tv.bpf) / L.tv.bpl); return f === +$('tvF').value ? [0, y, 160, 1] : null; }
  const r = L.rect.subarray(g * 4, g * 4 + 4); return r[0] < 0 ? null : [...r];
}

// ---------- watch ----------
// Puts TIA pixels on a canvas through the chosen screen look.
function drawPixels(canvas, P, f, cur, still = false, marker = true) {
  const o = screenPixels(P.px, P.H, { look: $('wCrt').value, curve: $('wCurve').checked, bleed: $('wBleed').checked, tune: $('wTune').checked && !still, frame: f, cur, frac: P.frac, marker });
  const W = 160 * SX, HH = P.H * SY; if (canvas.width !== W || canvas.height !== HH) { canvas.width = W; canvas.height = HH; }
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(o.buffer), W, HH), 0, 0);
}
const watchView = () => { const l = $('wLines').value; return l === 'sprite' ? { view: 'sprite', bpl: 1 } : { view: 'tv', bpl: +l }; };
function watchAt(cur, line = null) { const { view, bpl } = watchView(); return watchPixels(S.f, pal().u32, tvName(), cur, { bpl, view, mirror: $('wMir').checked, colour: +$('ssCol').value, line }); }
// The line in the middle at frame f. Smooth scrolling averages it over the frames around, so
// the picture glides instead of jumping a line or two at a time.
function lineAt(f) {
  const T = S.tl, { bpl } = watchView(), raw = (k) => Math.floor(Math.max(0, T.marks[Math.max(0, Math.min(T.frames - 1, k)) * 2]) / bpl);
  if (!$('wSmooth').checked) return raw(f);
  const key = 'smooth' + bpl;
  if (!T[key]) { const a = new Float32Array(T.frames), r = 8; for (let k = 0; k < T.frames; k++) { let s = 0; for (let d = -r; d <= r; d++) s += raw(k + d); a[k] = s / (2 * r + 1); } T[key] = a; }
  return T[key][f];
}
function drawWatch(canvas, f) { const cur = S.tl.marks[f * 2]; drawPixels(canvas, watchAt(cur, lineAt(f)), f, cur); }
function drawStill(canvas, cur) { drawPixels(canvas, watchAt(cur), 0, cur, true); }

// ---------- pointing at the picture ----------
const ovl = $('ovl');
function sizeOvl() { const r = $('cv').getBoundingClientRect(), d = devicePixelRatio || 1; ovl.style.width = r.width + 'px'; ovl.style.height = r.height + 'px'; ovl.width = Math.round(r.width * d); ovl.height = Math.round(r.height * d); }
function drawOvl() {
  const c = ovl.getContext('2d'), L = S.look; c.clearRect(0, 0, ovl.width, ovl.height); if (!L) return;
  const kx = ovl.width / L.w, ky = ovl.height / L.h, d = devicePixelRatio || 1;
  const box = (g, len, col, lw) => { c.strokeStyle = col; c.lineWidth = lw * d; for (let j = 0; j < len; j++) { const r = byteRect(g + j); if (!r) continue; const pad = 2 * d; c.strokeRect(r[0] * kx - pad, r[1] * ky - pad, r[2] * kx + 2 * pad, r[3] * ky + 2 * pad); } };
  if (S.playByte >= 0) box(S.playByte, S.playLen || 1, '#ff5a2e', 2.5);
  if (S.hoverByte >= 0 && S.hoverByte < OTHER) box(S.hoverByte, 1, '#ffffff', 1.5);
}
function cellAt(e) {
  const L = S.look, r = ovl.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * L.w), y = Math.floor((e.clientY - r.top) / r.height * L.h);
  return x < 0 || y < 0 || x >= L.w || y >= L.h ? -1 : L.c2b[y * L.w + x];
}
ovl.addEventListener('pointermove', (e) => { const g = cellAt(e); S.hoverByte = g; showByte(g); if (!S.audio && g < OTHER) listing(g); drawOvl(); });
ovl.addEventListener('pointerleave', () => { S.hoverByte = -1; drawOvl(); });
ovl.addEventListener('click', (e) => { const g = cellAt(e); if (g < 0 || g >= OTHER) return; S.startByte = g; buildTimeline(); start(); });
function showByte(g) {
  if (g < 0) { $('hover').textContent = 'Point at the picture to read a byte. Click to play from there.'; return; }
  const theirs = g >= OTHER, i = theirs ? g - OTHER : g, f = theirs ? S.other.f : S.f;
  const v = f.bytes[i], k = pieceIndex(f, i), off = f.start + i;
  let t = `${theirs ? S.other.name + ': ' : ''}offset $${hex(off, 5)} · piece ${k}, address $${hex(addressOf(f, i), 4)} · value $${hex(v)} (${v.toString(2).padStart(8, '0')}) · colour $${hex(v & 0xfe)}${f.unused[i] ? ' · unused run' : ''}`;
  if (!theirs) { const x = format(f, insL(), insL().at[i]); t += ` · ${x.text}${x.note ? ' ; ' + x.note : ''}`; }
  if (!theirs && $('pcLay').value === 'blend' && radio('look') !== 'tv' && f.pieces.length > 1) {
    const j = i - f.pieces[k].off; t += ` · blended; at this place each piece holds ${f.pieces.filter((p) => j < p.len).map((p) => '$' + hex(f.bytes[p.off + j])).join(' ')}`;
  }
  if (S.other) { const o = (theirs ? S.f : S.other.f).bytes[i]; t += o === undefined ? ' · not in the other file' : o === v ? ' · same in both' : ` · the other file has $${hex(o)}`; }
  $('hover').textContent = t;
}
function listing(g) {
  const f = S.f, ins = insL(); if (!f || !f.bytes.length) { $('listing').textContent = ''; return; }
  const k = ins.at[g >= 0 ? g : S.startByte] ?? 0, out = [];
  // A run of unused data bytes is one line.
  const quiet = (j) => ins.data && ins.data[j] && f.unused[ins.off[j]];
  const sameRun = (a, b) => quiet(a) && quiet(b) && f.bytes[ins.off[a]] === f.bytes[ins.off[b]];
  let from = k;
  for (let back = 0; back < 5 && from > 0; back++) { from--; while (from > 0 && sameRun(from - 1, from)) from--; }
  for (let j = from; j < ins.count && out.length < 15; j++) {
    const i = ins.off[j], l = ins.len[j], x = format(f, ins, j);
    if (quiet(j)) {
      let e = j; while (e + 1 < ins.count && sameRun(j, e + 1)) e++;
      out.push(`<div class="data${k >= j && k <= e ? ' cur' : ''}">${hex(addressOf(f, i), 4)}  ${ins.off[e] + ins.len[e] - i} bytes of $${hex(f.bytes[i])}: unused</div>`);
      j = e; continue;
    }
    const bytes = [...f.bytes.subarray(i, i + l)].map((v) => hex(v)).join(' ');
    out.push(`<div class="${j === k ? 'cur' : ''}${x.note && !x.data ? ' tia' : ''}${x.data ? ' data' : ''}">${hex(addressOf(f, i), 4)}  ${bytes.padEnd(9)} ${x.text.padEnd(16)}${x.note && !x.data ? '; ' + x.note : ''}</div>`);
  }
  $('listing').innerHTML = out.join('');
}

// ---------- listen ----------
function buildTimeline() {
  stop();
  const mode = radio('listen'), tv = tvName();
  $('opt-reg').hidden = mode !== 'reg'; $('opt-ops').hidden = mode !== 'ops'; $('opt-smp').hidden = mode !== 'smp'; $('remixBox').hidden = mode === 'smp';
  const o = { mode, from: S.startByte, hold: +$('regHold').value, oneChannel: $('regOne').checked, step: +$('opsStep').value, opsWhat: $('opsWhat').value, lines: +$('smpLines').value, both: $('smpBoth').checked, runs: $('smpRuns').checked, remix: remixSettings() };
  $('regHoldN').textContent = o.hold; $('opsStepN').textContent = o.step; $('smpLinesN').textContent = o.lines;
  S.tl = timeline(S.F, tv, o);
  $('lsAbout').textContent = mode === 'smp'
    ? `Each byte is ${o.both ? 'two 4-bit volumes, high half first' : 'one 4-bit volume, its high half'}, written to AUDV0 every ${o.lines} TV line${o.lines > 1 ? 's' : ''} with AUDC0 at 0: the way 2600 games play speech. Unused runs are one short rest.`
    : mode === 'reg'
      ? `Each frame plays the next ${o.oneChannel ? 3 : 6} bytes as ${o.oneChannel ? 'AUDC0, AUDF0, AUDV0' : 'AUDC0, AUDF0, AUDV0, AUDC1, AUDF1, AUDV1'}. Unused runs are one short rest.`
      : (S.tl.allBytes ? (S.scheme === 'raw' ? 'This is not a cartridge, so there is no program to follow and every byte plays. ' : 'The trace found almost no code here, so every byte plays. ') : '') + 'Loads, stores and arithmetic play notes on channel 0; branches, jumps and returns play drums on channel 1; BRK ($00) and NOP rest. Unused runs are one short rest.';
  $('xHere').disabled = $('xTitle').disabled = $('xRom').disabled = S.busy || mode === 'smp'; $('xHere').title = $('xTitle').title = $('xRom').title = mode === 'smp' ? 'Samples change the volume several times a TV line; a cartridge made here sets the sound once a frame, so choose the register stream or opcode music' : '';
  S.playByte = -1; updatePlay(0); listing(S.startByte);
}

function remixSettings() {
  const tempo = +$('rTempo').value / 100, swing = +$('rSwing').value / 100, transpose = +$('rTrans').value, scale = $('rScale').value, drums = $('rDrums').checked;
  $('rTempoN').textContent = Math.round(tempo * 100) + '%'; $('rSwingN').textContent = Math.round(swing * 100) + '%'; $('rTransN').textContent = (transpose > 0 ? '+' : '') + transpose;
  const said = [tempo !== 1 && `tempo ${Math.round(tempo * 100)}%`, swing && `swing ${Math.round(swing * 100)}%`, transpose && `${transpose > 0 ? '+' : ''}${transpose} semitones`, scale !== 'as' && $('rScale').selectedOptions[0].textContent.toLowerCase(), !drums && 'no drums'].filter(Boolean);
  $('remixSum').textContent = said.length ? '· ' + said.join(', ') : '';
  return { tempo, swing, transpose, scale, drums };
}

// ---------- playback ----------
let raf = 0, onEnd = null;
async function start(extra, ended) {
  stop(); emuStop(); if (!S.tl || !S.tl.frames) return;
  try {
    const ctx = S.ctx || (S.ctx = new AudioContext()); await ctx.resume();
    const buf = ctx.createBuffer(1, S.tl.pcm.length, S.tl.rate); buf.copyToChannel(S.tl.pcm, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); if (extra) src.connect(extra); src.start();
    S.audio = { src, t0: ctx.currentTime }; onEnd = ended || null;
    src.onended = () => { if (S.audio && S.audio.src === src) stop(true); };
    $('play').textContent = 'Stop'; raf = requestAnimationFrame(tick);
  } catch (e) { msg('Sound could not start: ' + e.message); }
}
function stop(ended) {
  if (S.audio) { try { S.audio.src.onended = null; S.audio.src.stop(); } catch {} S.audio = null; }
  cancelAnimationFrame(raf); $('play').textContent = 'Play';
  if (onEnd) { const f = onEnd; onEnd = null; f(); }
  if (ended) { S.playByte = -1; drawOvl(); }
}
function tick() {
  if (!S.audio) return;
  const t = S.ctx.currentTime - S.audio.t0, f = Math.floor(t * S.tl.fps);
  if (f >= S.tl.frames) { stop(true); return; }
  updatePlay(f, t); raf = requestAnimationFrame(tick);
}
function updatePlay(f, t = 0) {
  const T = S.tl; if (!T) return;
  $('progBar').style.width = (T.frames ? f / T.frames * 100 : 0) + '%';
  $('ptime').textContent = `${t.toFixed(1)} s of ${(T.frames / T.fps).toFixed(1)} s · ${T.frames.toLocaleString()} frames${T.capped ? ` (the first ${Math.round(MAX_FRAMES / T.fps / 60)} minutes)` : ''}`;
  const r = T.regs.subarray(f * 6, f * 6 + 6);
  const cell = (v, mx) => `<span>${v}<div class="bar"><i style="width:${v / mx * 100}%"></i></div></span>`;
  $('regs').innerHTML = `<span class="h"></span><span class="h">AUDC</span><span class="h">AUDF</span><span class="h">AUDV</span><span>Ch 0</span>${cell(r[0] | 0, 15)}${cell(r[1] | 0, 31)}${cell(r[2] | 0, 15)}<span>Ch 1</span>${cell(r[3] | 0, 15)}${cell(r[4] | 0, 31)}${cell(r[5] | 0, 15)}`;
  if (S.audio) {
    const g = T.marks[f * 2]; S.playByte = g; S.playLen = T.marks[f * 2 + 1];
    if (radio('view') === 'watch') drawWatch($('wv'), f);
    else {
      if (S.look && S.look.tv) { const fr = Math.floor(g / S.look.tv.bpf); if (fr !== +$('tvF').value) { $('tvF').value = fr; render(); } }
      else if ($('pcLay').value === 'one' && g >= 0) { const k = pieceIndex(S.f, g); if (k !== +$('pcOne').value) { $('pcOne').value = k; render(); } }
      drawOvl();
    }
    if (f % 4 === 0) { listing(g); const x = format(S.f, insL(), insL().at[g]); $('nowOp').textContent = `$${hex(addressOf(S.f, g), 4)}  ${x.text}${x.note ? ' ; ' + x.note : ''}`; }
  }
  scope(f);
}
const sc = $('scope');
function scope(f) {
  const T = S.tl, d = devicePixelRatio || 1, r = sc.getBoundingClientRect(); sc.width = r.width * d; sc.height = r.height * d;
  const c = sc.getContext('2d'); c.clearRect(0, 0, sc.width, sc.height); if (!T) return;
  const n = Math.min(T.spf * 2, T.pcm.length), o = Math.min(f * T.spf, Math.max(0, T.pcm.length - n));
  c.strokeStyle = '#ff6a3d'; c.lineWidth = 1.5 * d; c.beginPath();
  for (let i = 0; i < n; i++) { const x = i / n * sc.width, y = sc.height / 2 - (T.pcm[o + i] || 0) * sc.height * 0.9; i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
}

// ---------- TV frames animation ----------
let anim = 0, animLast = 0;
$('tvAnim').onclick = () => {
  if (anim) { cancelAnimationFrame(anim); anim = 0; $('tvAnim').textContent = 'Animate'; return; }
  $('tvAnim').textContent = 'Pause';
  const step = (ts) => {
    if (ts - animLast > 1000 / TV[tvName()].fps * 6) { animLast = ts; const fr = $('tvF'); fr.value = (+fr.value + 1) % (+fr.max + 1); render(); }
    anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
};

// ---------- guessing the sprite height ----------
function setHeight(h) {
  const sel = $('ssH');
  if (![...sel.options].some((o) => +o.value === h)) {
    const o = document.createElement('option'); o.value = o.textContent = h;
    const after = [...sel.options].find((x) => +x.value > h); sel.insertBefore(o, after ?? null);
  }
  sel.value = h;
}
$('ssGuess').onclick = () => {
  const g = guessSprites(S.f, S.tr.kind);
  if (!g) { $('ssNote').textContent = ('Nothing in the data repeats clearly enough to guess a height. Try the heights in the list.'); return; }
  setHeight(g.height); $('ssShift').value = g.shift; render();
  $('ssNote').textContent = (`The data seems to repeat every ${g.height} bytes, so the columns are ${g.height} tall, starting at byte ${g.shift} of each piece. It is a guess: try twice or half the height too.`);
};

// ---------- flipping through the pieces ----------
let flip = 0;
function stopFlip() { clearInterval(flip); flip = 0; $('pcAnim').textContent = 'Flip through'; }
$('pcAnim').onclick = () => {
  if (flip) { stopFlip(); return; }
  $('pcAnim').textContent = 'Pause';
  flip = setInterval(() => { const o = $('pcOne'); o.value = (+o.value + 1) % (+o.max + 1); render(); }, +$('pgDelay').value);
};

// ---------- saving ----------
function save(filename, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  msg('Saved ' + filename);
}
const base = () => (S.name || 'file').replace(/\.[^.]*$/, '').replace(/[^\w -]+/g, '_');
const busy = (on) => { S.busy = on; document.body.dataset.busy = on ? '1' : ''; for (const id of ['xVid', 'xGif', 'xPcGif', 'xZip', 'xSheet', 'xRom', 'xTitle', 'xHere', 'xCard']) $(id).disabled = on || (['xRom', 'xTitle', 'xHere'].includes(id) && radio('listen') === 'smp'); };

$('xPng').onclick = () => {
  if (radio('view') === 'watch') { $('wv').toBlob((bl) => save(`${base()} watch ${tvName()}.png`, bl), 'image/png'); return; }
  const L = S.look, k = Math.max(1, Math.floor(1600 / Math.max(L.w * L.sx, L.h))), c = document.createElement('canvas');
  c.width = L.w * L.sx * k; c.height = L.h * k; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage($('cv'), 0, 0, c.width, c.height);
  c.toBlob((bl) => save(`${base()} ${radio('look')} ${tvName()}${S.other ? ' compare' : ''}.png`, bl), 'image/png');
};
$('xWav').onclick = () => { const T = S.tl; if (T && T.frames) save(`${base()} ${radio('listen')} ${tvName()}.wav`, new Blob([wav(T.pcm, T.rate)], { type: 'audio/wav' })); };
const cartridge = (maxBanks) => buildRom(S.f, S.tl, { tv: tvName(), bpl: $('wLines').value === '1' ? 1 : 5, mirror: $('wMir').checked, maxBanks });
$('xRom').onclick = () => {
  const T = S.tl; if (!T || !T.frames || radio('listen') === 'smp') return;
  const r = cartridge(+$('romMax').value);
  save(`${base()} ${radio('listen')} ${tvName()}.a26`, new Blob([r.bytes], { type: 'application/octet-stream' }));
  msg(`Saved a ${r.bytes.length / 1024}K cartridge (${r.scheme}) with ${r.seconds.toFixed(1)} s${r.whole ? ', all of it' : ` of the ${(T.frames / T.fps).toFixed(1)} s`}. It starts again at the end.`);
};
$('xTitle').onclick = () => {
  const T = S.tl; if (!T || !T.frames || radio('listen') === 'smp') return;
  const r = cartridge(1), b64 = btoa(String.fromCharCode(...r.bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  window.open(`https://title-cart.retroverse.studio/#rom=${b64}&name=${encodeURIComponent(`${base()} ${radio('listen')} ${tvName()}.a26`)}`, '_blank', 'noopener');
  msg(`Opened Title Cart with a 4K cartridge of ${r.seconds.toFixed(1)} s${r.whole ? '' : ` (of ${(T.frames / T.fps).toFixed(1)} s)`}.`);
};

// ---------- playing the cartridge here ----------
// Stellerator, the emulator from 6502.ts, as Cartwright uses it. Its two parts are packed in the
// page (EMULATOR, put in by the build) and unpacked the first time someone presses Play it here.
let emu = null;
const unpackText = (b64) => new Response(new Blob([fromB64(b64)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const blobUrl = (text) => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
async function emulator() {
  if (emu) return emu;
  const [front, worker] = await Promise.all([unpackText(EMULATOR.front), unpackText(EMULATOR.worker)]);
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = blobUrl(front); s.onload = ok; s.onerror = () => no(new Error('the emulator did not load')); document.head.append(s); });
  emu = new self.Stellerator6502($('emuCv'), blobUrl(worker), {
    keyboardTarget: $('emuBox'), enableKeyboard: false, enableGamepad: false, enableTouch: false,   // the cartridge reads no controls
    fullscreenViaKeyboard: false, pauseViaKeyboard: false, resetViaKeyboard: false,
    tvEmulation: 'composite', scalingMode: 'qis', phosphorLevel: 0.5, scanlineLevel: 0.2,
  });
  // It reports its speed as the TIA's clock: 3,579,545 a second on an NTSC console, 3,546,894 on PAL and SECAM.
  emu.frequencyUpdate.addHandler((hz) => { if (emu.getState() === 'running') $('emuNote').textContent = `Running in the emulator, at ${Math.round(hz * 100 / (tvName() === 'ntsc' ? 3579545 : 3546894))}% of a real console's speed.`; });
  return emu;
}
function emuStop() { if (emu && emu.getState() === 'running') { emu.stop(); $('emuNote').textContent = 'Stopped.'; } }
$('xHere').onclick = async () => {
  const T = S.tl; if (!T || !T.frames || radio('listen') === 'smp') return;
  stop(); const r = cartridge(+$('romMax').value);
  $('emuBox').hidden = false; $('emuNote').textContent = 'Starting the emulator…';
  try {
    const e = await emulator(); await e.stop();
    if (await e.run(r.bytes, tvName()) === 'error') throw e.lastError() ?? new Error('it would not start');
    e.resize(); $('emuBox').scrollIntoView({ block: 'nearest' });
    msg(`Playing a ${r.bytes.length / 1024}K cartridge (${r.scheme}) of ${r.seconds.toFixed(1)} s in the emulator. It starts again at the end.`);
  } catch (err) { $('emuNote').textContent = 'The emulator could not start: ' + (err.message ?? err); }
};
$('emuStop').onclick = emuStop;

$('xCard').onclick = () => {
  if (!S.look) return;
  const k = S.f.kind.split(':')[0].replace(/ in 4K pieces.*/, ''), what = `${/^[A-Z0-9+]+$/.test(k) ? k + ' cartridge' : k}, ${LISTEN_NAMES[radio('listen')]}`;
  const p = postcard({ L: S.look, name: S.name || 'file', what, pcm: S.tl?.pcm, bytes: S.f.bytes, pal: pal().u32 }), c = document.createElement('canvas');
  c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.px.buffer), p.w, p.h), 0, 0);
  c.toBlob((bl) => save(`${base()} postcard ${tvName()}.png`, bl), 'image/png');
};
$('xJson').onclick = () => {
  const T = S.tl, frames = []; for (let f = 0; f < T.frames; f++) frames.push([...T.regs.subarray(f * 6, f * 6 + 6)]);
  save(`${base()} registers.json`, new Blob([JSON.stringify({ file: S.name, tv: tvName(), fps: T.fps, listen: radio('listen'), remix: radio('listen') === 'smp' ? null : remixSettings(), from: S.f.start + S.startByte, registers: ['AUDC0', 'AUDF0', 'AUDV0', 'AUDC1', 'AUDF1', 'AUDV1'], frames })], { type: 'application/json' }));
};

// The frames a video or GIF covers, and a function that draws frame f of them.
// With cards, `lead` frames of title come first and as many of the end card after.
const LISTEN_NAMES = { reg: 'register stream', ops: 'opcode music', smp: 'samples' };
function watchFrames(seconds, cardSeconds = 0) {
  const T = S.tl, n = seconds ? Math.min(T.frames, Math.round(seconds * T.fps)) : T.frames, lead = Math.round(cardSeconds * T.fps);
  const what = `${TV[tvName()].name} ${LISTEN_NAMES[radio('listen')]}`.toUpperCase();
  const draw = (canvas) => (f) => {
    if (f < lead) drawPixels(canvas, titleCard(pal().u32, tvName(), S.name || 'file', what, f >> 2), f, 0, true, false);
    else if (f >= lead + n) drawPixels(canvas, endCard(pal().u32, tvName(), (f - lead - n) >> 2), f, 0, true, false);
    else drawWatch(canvas, f - lead);
  };
  // the sound, with silence under the cards
  let pcm = T.pcm.subarray(0, n * T.spf);
  if (lead) { const p = new Float32Array((n + 2 * lead) * T.spf); p.set(pcm, lead * T.spf); pcm = p; }
  return { T, frames: n + 2 * lead, draw, pcm };
}

$('xVid').onclick = async () => {
  if (S.busy) return;
  if (!S.tl?.frames) return;
  busy(true);
  const fmt = $('vFmt').value, how = $('vHow').value, len = $('vLen').value === 'all' ? 0 : +$('vLen').value;
  const cards = $('vCards').checked && how === 'fast' ? 2 : 0, { T, frames, draw, pcm } = watchFrames(len, cards), canvas = document.createElement('canvas');
  drawWatch(canvas, 0);
  const can = await videoSupport(canvas.width, canvas.height, T.fps);
  if (!can[fmt]) { msg(`This browser cannot save ${fmt.toUpperCase()} video. Try the other format.`); busy(false); return; }
  try {
    let blob;
    if (how === 'fast' && can[fmt] === 'fast') {
      blob = await renderVideo({ format: fmt, canvas, fps: T.fps, frames, draw: draw(canvas), pcm, rate: T.rate, onProgress: (p) => msg(`Making the video… ${Math.round(p * 100)}%`) });
    } else {
      if (how === 'fast') msg('This browser cannot draw video quickly, so it records as it plays…');
      else msg('Recording as it plays… it stops at the end.' + ($('vCards').checked ? ' (Cards need the fast way.)' : ''));
      setRadio('view', 'watch');
      const ctx = S.ctx || (S.ctx = new AudioContext()); await ctx.resume();
      blob = await recordVideo({ format: fmt, canvas: $('wv'), fps: T.fps, ctx, seconds: len || 0, start: (dest, done) => start(dest, done) });
      stop(true);
    }
    save(`${base()} watch ${radio('listen')} ${tvName()}.${fmt}`, blob);
  } catch (e) { msg('The video could not be made: ' + e.message); }
  busy(false);
};

$('xGif').onclick = async () => {
  if (S.busy || !S.tl?.frames) return;
  const { T, frames, draw } = watchFrames(+$('gLen').value, $('vCards').checked ? 1 : 0), step = T.fps === 60 ? 3 : 2, canvas = document.createElement('canvas');
  busy(true);
  try {
    drawWatch(canvas, 0);
    const d = draw(canvas), w = canvas.width / 2, h = canvas.height / 2;
    const blob = await renderGif({ canvas, width: w, height: h, frames: Math.ceil(frames / step), draw: (i) => d(i * step), delay: 1000 * step / T.fps, onProgress: (p) => msg(`Making the GIF… ${Math.round(p * 100)}%`) });
    save(`${base()} watch ${tvName()}.gif`, blob);
  } catch (e) { msg('The GIF could not be made: ' + e.message); }
  busy(false);
};

// One GIF frame for each piece, drawn as a whole picture at a whole-number scale.
$('xPcGif').onclick = async () => {
  if (S.busy || !S.f) return;
  const f = S.f, mode = radio('look') === 'ss' ? 'ss' : 'cm';
  const Ls = f.pieces.map((_, k) => lookOf(f, false, { mode, pieces: 'one', one: k, kind: S.tr.kind }));
  const W = Math.max(...Ls.map((L) => L.w * L.sx)), H = Math.max(...Ls.map((L) => L.h)), k = Math.max(1, Math.floor(512 / Math.max(W, H)));
  const canvas = document.createElement('canvas'), tmp = document.createElement('canvas'); canvas.width = W * k; canvas.height = H * k;
  const x = canvas.getContext('2d');
  const draw = (i) => {
    const L = Ls[i]; tmp.width = L.w; tmp.height = L.h; tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(L.px.buffer.slice(0)), L.w, L.h), 0, 0);
    x.fillStyle = '#000'; x.fillRect(0, 0, canvas.width, canvas.height); x.imageSmoothingEnabled = false; x.drawImage(tmp, 0, 0, L.w * L.sx * k, L.h * k);
  };
  busy(true);
  try {
    const blob = await renderGif({ canvas, width: canvas.width, height: canvas.height, frames: Ls.length, draw, delay: +$('pgDelay').value, onProgress: (p) => msg(`Making the GIF… ${Math.round(p * 100)}%`) });
    save(`${base()} ${mode} pieces ${tvName()}.gif`, blob);
  } catch (e) { msg('The GIF could not be made: ' + e.message); }
  busy(false);
};

// A Look picture as PNG bytes, scaled up by a whole number to about `size` pixels.
function pngOf(L, size) {
  const k = Math.max(1, Math.floor(size / Math.max(L.w * L.sx, L.h))), c = document.createElement('canvas'), t = document.createElement('canvas');
  t.width = L.w; t.height = L.h; t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(L.px.buffer.slice(0)), L.w, L.h), 0, 0);
  c.width = L.w * L.sx * k; c.height = L.h * k; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(async (b) => ok(new Uint8Array(await b.arrayBuffer())), 'image/png'));
}

$('xZip').onclick = async () => {
  if (S.busy || !S.f) return;
  const f = S.f, mode = radio('look') === 'ss' ? 'ss' : 'cm', files = [];
  busy(true);
  try {
    for (let k = 0; k < f.pieces.length; k++) {
      const L = lookOf(f, false, { mode, pieces: 'one', one: k, kind: S.tr.kind });
      files.push({ name: `${base()} piece ${String(k).padStart(2, '0')} $${hex(f.start + f.pieces[k].off, 5)} ${mode}.png`, data: await pngOf(L, 512) });
      msg(`Making the pictures… ${k + 1} of ${f.pieces.length}`);
    }
    save(`${base()} ${mode} pieces ${tvName()}.zip`, new Blob([zip(files)], { type: 'application/zip' }));
  } catch (e) { msg('The ZIP could not be made: ' + e.message); }
  busy(false);
};

$('xSheet').onclick = () => $('file3').click();
$('file3').onchange = async (e) => {
  const list = [...e.target.files]; e.target.value = ''; if (!list.length || S.busy) return;
  busy(true);
  try {
    const mode = radio('look'), items = [];
    for (const file of list) {
      const src = await fromFile(file); if (src.file) await bring(src, 0);
      const F = open(src.all, { split: $('split').value, ...within(src) });
      const o = { pieces: $('pcLay').value === 'row' ? 'grid' : $('pcLay').value, dimShared: $('pcDim').checked, mark: $('mark').value, kind: F.tr.kind };
      const L = mode === 'ss' ? spriteStrip(F.f, pal().u32, { height: +$('ssH').value, flip: $('ssFlip').checked, wide: $('ssWide').checked, colour: +$('ssCol').value, ...o })
        : mode === 'tv' ? tvFrame(F.f, pal().u32, tvName(), { bgOnly: $('tvBg').checked, mirror: $('tvMir').checked })
        : colourMap(F.f, pal().u32, { layout: $('cmLayout').value, ...o });
      items.push({ name: file.name, L });
    }
    const s = contactSheet(items, { tile: 256 }), c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(s.px.buffer), s.w, s.h), 0, 0);
    await new Promise((ok) => c.toBlob((b) => { save(`contact sheet ${mode} ${tvName()}.png`, b); ok(); }, 'image/png'));
  } catch (err) { msg('The contact sheet could not be made: ' + err.message); }
  busy(false);
};

$('xLink').onclick = async () => {
  const hash = settingsHash({ ex: S.example?.id, at: S.startByte || '', win: S.f.start ? S.f.start / PIECE : '' });
  history.replaceState(null, '', hash);
  const url = location.href;
  try { await navigator.clipboard.writeText(url); msg('Copied a link to these settings.'); }
  catch { msg('The link is in the address bar: ' + url); }
};

// ---------- wiring ----------
$('open').onclick = () => $('file').click();
$('file').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
$('cmp').onclick = () => $('file2').click();
$('file2').onchange = (e) => { openOther(e.target.files[0]); e.target.value = ''; };
$('cmpStop').onclick = () => { S.other = null; compareLabel(); applyView(); render(); };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); openFile(e.dataTransfer.files[0]); });
for (const [group, label] of [['cart', 'Retroverse carts'], ['file', 'Everyday files']]) {
  const g = document.createElement('optgroup'); g.label = label;
  for (const ex of EXAMPLES.filter((e) => (e.group ?? 'cart') === group)) { const o = document.createElement('option'); o.value = ex.id; o.textContent = ex.title; g.append(o); }
  $('example').append(g);
}

// ---------- typed text ----------
let typing = 0;
function loadText() {
  const t = new TextEncoder().encode($('textIn').value || ' '), fill = +$('textRep').value, n = Math.max(t.length, fill), b = new Uint8Array(n);
  for (let i = 0; i < n; i += t.length) b.set(t.subarray(0, Math.min(t.length, n - i)), i);
  ++ticket; load(whole(b), $('textIn').value.trim().replace(/\s+/g, ' ').slice(0, 40) || 'typed text', null, { scheme: 'raw' });   // text, never a cartridge
}
$('typeBtn').onclick = () => { $('textRow').hidden = false; loadText(); $('textIn').focus(); $('textIn').select(); };
$('textIn').oninput = () => { clearTimeout(typing); typing = setTimeout(loadText, 250); };
$('textRep').onchange = loadText;
$('example').onchange = (e) => { if (e.target.value) openExample(e.target.value); };
$('winRange').addEventListener('input', windowLabel);
$('split').addEventListener('input', () => openWindow(S.f.start, S.startByte));
$('winRange').addEventListener('change', () => openWindow(+$('winRange').value * PIECE));
$('play').onclick = () => (S.audio ? stop(true) : start());
$('fromStart').onclick = () => { S.startByte = 0; buildTimeline(); start(); };
$('pcLay').addEventListener('input', () => { if ($('pcLay').value !== 'one') stopFlip(); });
$('pgDelay').addEventListener('input', () => { if (flip) { stopFlip(); $('pcAnim').click(); } });
for (const id of ['wSmooth', 'wCurve', 'wBleed', 'wTune', 'ssShift', 'mark', 'pcLay', 'pcOne', 'pcDim', 'cmLayout', 'ssH', 'ssFlip', 'ssWide', 'ssCol', 'tvBg', 'tvMir', 'tvF', 'wLines', 'wMir', 'wCrt']) $(id).addEventListener('input', render);
for (const el of document.querySelectorAll('input[name=view]')) el.addEventListener('change', () => { render(); if (radio('view') === 'look') { sizeOvl(); drawOvl(); } });
for (const el of document.querySelectorAll('input[name=look]')) el.addEventListener('change', render);
for (const el of document.querySelectorAll('input[name=tv]')) el.addEventListener('change', () => { render(); buildTimeline(); });
for (const el of document.querySelectorAll('input[name=listen]')) el.addEventListener('change', buildTimeline);
$('listWhat').addEventListener('input', () => listing(S.startByte));
for (const id of ['opsWhat', 'regHold', 'regOne', 'opsStep', 'smpLines', 'smpBoth', 'rTempo', 'rSwing', 'rTrans', 'rScale', 'rDrums']) $(id).addEventListener('input', buildTimeline);
$('rReset').onclick = () => { $('rTempo').value = 100; $('rSwing').value = 0; $('rTrans').value = 0; $('rScale').value = 'as'; $('rDrums').checked = true; buildTimeline(); };
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $('bezel').requestFullscreen?.());
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; sizeOvl(); drawOvl(); });
new ResizeObserver(() => { sizeOvl(); drawOvl(); }).observe($('scr'));

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); S.audio ? stop(true) : start(); }
  else if (k === 'l') setRadio('view', 'look');
  else if (k === 'w') setRadio('view', 'watch');
  else if (k === 'f') $('full').click();
  else if (k === 'home') { e.preventDefault(); $('fromStart').click(); }
  else if ('123'.includes(k) && k) { setRadio('view', 'look'); setRadio('look', ['cm', 'ss', 'tv'][+k - 1]); }
});

// Settings from a link, then the example it names (or the sample cart).
const linked = applyHash(location.hash);
const first = EXAMPLES.find((e) => e.id === linked.ex) ?? OPENING;
unpack(first).then((b) => load(whole(b), first.file, first, linked));
