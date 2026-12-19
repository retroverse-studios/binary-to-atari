// The Watch screen, drawn pixel by pixel so the page and the command line give the same
// picture. Each TIA pixel is 4 wide and 3 tall. Looks:
//   off     clean pixels
//   scan    dark gaps between the lines, as on a TV
//   crt     scanlines, a glow around bright colours, and darker corners
//   static  poor reception: snow, lines that slip sideways, a hum bar rolling down
//   rf      a set tuned through the aerial socket: a faint ghost and a moving interference pattern
// and three extras that go with any look:
//   curve   the curved glass of an old tube
//   bleed   colours smearing into the pixel to their right, as composite video does
//   tune    the first moments of a channel change: the picture rolls, flashes and settles
// The snow comes from a generator seeded by the byte and frame, so the same file and settings
// always give the same video.
export const SX = 4, SY = 3;

const R = (c) => c & 255, G = (c) => (c >>> 8) & 255, B = (c) => (c >>> 16) & 255;
const pack = (r, g, b) => (0xff000000 | (Math.max(0, Math.min(255, b)) << 16) | (Math.max(0, Math.min(255, g)) << 8) | Math.max(0, Math.min(255, r))) >>> 0;

const tables = new Map();
function tablesFor(W, HH, curve) {
  const key = `${W}x${HH}${curve ? 'c' : ''}`;
  if (tables.has(key)) return tables.get(key);
  // darker corners, as a tube's edges are
  const vig = new Float32Array(W * HH), cx = W / 2, cy = HH / 2, r0 = HH * 0.35, r1 = W * 0.62;
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - cx, y - cy), t = Math.max(0, Math.min(1, (d - r0) / (r1 - r0))); vig[y * W + x] = 1 - 0.6 * t; }
  // the curved glass: where each screen pixel looks on the flat picture, or -1 for the bezel
  let warp = null;
  if (curve) {
    warp = new Int32Array(W * HH);
    for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
      const u = (x / W) * 2 - 1, v = (y / HH) * 2 - 1, k = 1 + 0.09 * (u * u + v * v) + 0.01 * u * u * v * v;
      const sx = Math.round(((u * k * 1.04) + 1) / 2 * W), sy = Math.round(((v * k * 1.04) + 1) / 2 * HH);
      warp[y * W + x] = sx < 0 || sy < 0 || sx >= W || sy >= HH ? -1 : sy * W + sx;
    }
  }
  const t = { vig, warp }; tables.set(key, t); return t;
}

// px: 160 x (H + 1) TIA pixels (one spare line for smooth scrolling). frac: how far into the
// first line the screen starts, 0 to 1. f: the frame number, cur: the byte being heard.
export function screenPixels(px, H, { look = 'off', curve = false, bleed = false, tune = false, frame: f = 0, cur = 0, frac = 0, out = null, marker = true } = {}) {
  const W = 160 * SX, HH = H * SY, o = out && out.length === W * HH ? out : new Uint32Array(W * HH);
  let seed = (Math.imul(cur + 1, 2654435761) ^ Math.imul(f + 1, 40503)) >>> 0;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const rows = H + 1;
  // Colours smear right: each pixel takes a little of the one to its left.
  let src = px;
  if (bleed) {
    src = new Uint32Array(px.length);
    for (let y = 0; y < rows; y++) for (let x = 0; x < 160; x++) {
      const k = y * 160 + x, a = px[k], l = x ? px[k - 1] : a;
      src[k] = pack(R(a) * 0.62 + R(l) * 0.38, G(a) * 0.8 + G(l) * 0.2, B(a) * 0.62 + B(l) * 0.38);
    }
  }
  const glow = look === 'crt' || look === 'static' || look === 'rf';
  // The glow: the picture blurred, at TIA resolution, added back faintly.
  let gl = null;
  if (glow) {
    gl = new Float32Array(rows * 160 * 3);
    const tmp = new Float32Array(rows * 160 * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < 160; x++) for (let ch = 0; ch < 3; ch++) {
      let s = 0; for (let d = -2; d <= 2; d++) { const c = src[y * 160 + Math.max(0, Math.min(159, x + d))]; s += ch === 0 ? R(c) : ch === 1 ? G(c) : B(c); }
      tmp[(y * 160 + x) * 3 + ch] = s / 5;
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < 160; x++) for (let ch = 0; ch < 3; ch++) {
      let s = 0; for (let d = -1; d <= 1; d++) s += tmp[(Math.max(0, Math.min(rows - 1, y + d)) * 160 + x) * 3 + ch];
      gl[(y * 160 + x) * 3 + ch] = s / 3;
    }
  }
  const { vig, warp } = tablesFor(W, HH, curve);
  // A channel change: for the first 40 frames the picture rolls up, slowing to a stop.
  const settle = tune && f < 40 ? 1 - f / 40 : 0;
  const roll = settle ? Math.floor(settle * settle * HH * 2.2) % HH : 0, flash = tune && f < 5 ? (5 - f) * 36 : 0;
  const noise = look === 'static' ? 0.2 : 0, snow = Math.max(noise, settle * 0.6);
  const bar = look === 'static' ? (f * 3) % (HH + 120) - 60 : -1e9;
  for (let y = 0; y < HH; y++) {
    const yy = (y + roll) % HH, line = Math.min(rows - 1, Math.floor(yy / SY + frac));
    const dx = look === 'static' && rnd() < 0.06 ? Math.round((rnd() - 0.5) * 10) : settle && rnd() < settle ? Math.round((rnd() - 0.5) * 40 * settle) : 0;
    const scan = look !== 'off' && Math.floor(yy / SY + frac) !== Math.floor((yy + 1) / SY + frac) ? 0.58 : 1;
    const hum = Math.abs(y - bar) < 60 ? 0.09 * 255 * (1 - Math.abs(y - bar) / 60) : 0;
    for (let x = 0; x < W; x++) {
      const sx = (x + dx) >> 2, k = y * W + x;
      if (sx < 0 || sx > 159) { o[k] = 0xff000000; continue; }
      const c = src[line * 160 + sx];
      let r = R(c), g = G(c), b = B(c);
      if (gl) {
        const gi = (line * 160 + sx) * 3; r += gl[gi] * 0.28; g += gl[gi + 1] * 0.28; b += gl[gi + 2] * 0.28;
      }
      if (look === 'rf') {
        const gx = Math.min(159, sx + 2), gc = src[line * 160 + gx], wave = Math.sin((x * 0.9 + y * 0.35 + f * 6) * 0.25) * 9;
        r = r * 0.86 + R(gc) * 0.14 + wave; g = g * 0.86 + G(gc) * 0.14 + wave; b = b * 0.86 + B(gc) * 0.14 + wave;
      }
      r *= scan; g *= scan; b *= scan;
      if (glow) { const v = vig[k]; r *= v; g *= v; b *= v; }
      if (snow) { const v = rnd() * 255; r = r * (1 - snow) + v * snow; g = g * (1 - snow) + v * snow; b = b * (1 - snow) + v * snow; }
      r += hum + flash; g += hum + flash; b += hum + flash;
      o[k] = pack(r, g, b);
    }
  }
  if (warp) {
    const flat = o.slice();
    for (let k = 0; k < o.length; k++) o[k] = warp[k] < 0 ? 0xff000000 : flat[warp[k]];
  }
  // the line being heard, marked at both edges
  if (marker) {
    const y0 = Math.round((H >> 1) * SY + SY / 2), red = pack(255, 90, 46);
    for (let dy = -9; dy <= 9; dy++) { const w = 14 - Math.round(Math.abs(dy) * 14 / 9), y = y0 + dy; if (y < 0 || y >= HH) continue; for (let x = 0; x < w; x++) { o[y * W + x] = red; o[y * W + W - 1 - x] = red; } }
  }
  return o;
}
