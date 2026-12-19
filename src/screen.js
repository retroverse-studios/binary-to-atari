// Draws the rolling Watch picture onto a canvas in one of four screen looks: clean pixels,
// scanlines, CRT glow, and poor reception (snow, a rolling hum bar, lines that slip sideways).
// The snow comes from a generator seeded by the byte and frame, so the same file and settings
// always give the same video.
export const SX = 4, SY = 3;   // each TIA pixel is drawn 4 wide and 3 tall

export function drawScreen(canvas, small, px, H, look, f, cur) {
  small.width = 160; small.height = H;
  small.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.length * 4), 160, H), 0, 0);
  const W = 160 * SX, HH = H * SY;
  if (canvas.width !== W || canvas.height !== HH) { canvas.width = W; canvas.height = HH; }
  const c = canvas.getContext('2d');
  c.save(); c.imageSmoothingEnabled = false; c.filter = 'none'; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  let seed = (Math.imul(cur + 1, 2654435761) ^ Math.imul(f + 1, 40503)) >>> 0;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  if (look === 'static') {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, HH);
    for (let y = 0; y < H; y++) { const dx = rnd() < 0.06 ? Math.round((rnd() - 0.5) * 10) : 0; c.drawImage(small, 0, y, 160, 1, dx, y * SY, W, SY); }
  } else c.drawImage(small, 0, 0, W, HH);
  if (look !== 'off') { c.fillStyle = 'rgba(0,0,0,0.42)'; for (let y = 0; y < H; y++) c.fillRect(0, y * SY + SY - 1, W, 1); }
  if (look === 'crt' || look === 'static') {
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28; c.filter = 'blur(4px)'; c.drawImage(small, 0, 0, W, HH);
    c.filter = 'none'; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const g = c.createRadialGradient(W / 2, HH / 2, HH * 0.35, W / 2, HH / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = g; c.fillRect(0, 0, W, HH);
  }
  if (look === 'static') {
    const sn = c.getImageData(0, 0, W, HH), d = sn.data;
    for (let i = 0; i < d.length; i += 4) { const v = rnd() * 255; d[i] = d[i] * 0.8 + v * 0.2; d[i + 1] = d[i + 1] * 0.8 + v * 0.2; d[i + 2] = d[i + 2] * 0.8 + v * 0.2; }
    c.putImageData(sn, 0, 0);
    const bar = (f * 3) % (HH + 120) - 60, gb = c.createLinearGradient(0, bar - 60, 0, bar + 60);
    gb.addColorStop(0, 'rgba(255,255,255,0)'); gb.addColorStop(0.5, 'rgba(255,255,255,0.09)'); gb.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gb; c.fillRect(0, bar - 60, W, 120);
  }
  // the line being heard, marked at both edges
  const y0 = (H >> 1) * SY + SY / 2; c.fillStyle = '#ff5a2e';
  c.beginPath(); c.moveTo(0, y0 - 9); c.lineTo(14, y0); c.lineTo(0, y0 + 9); c.fill();
  c.beginPath(); c.moveTo(W, y0 - 9); c.lineTo(W - 14, y0); c.lineTo(W, y0 + 9); c.fill();
  c.restore();
}
