// A short animated GIF of Watch, for places where video will not play. Each frame gets its
// own 256-colour palette. gifenc is by Matt DesLauriers (MIT).
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

// draw(i) puts frame i on `canvas`; each is scaled to width x height and shown `delay` ms.
export async function renderGif({ canvas, width, height, frames, draw, delay, onProgress = () => {} }) {
  const small = document.createElement('canvas'); small.width = width; small.height = height;
  const sc = small.getContext('2d', { willReadFrequently: true }), gif = GIFEncoder();
  for (let i = 0; i < frames; i++) {
    draw(i); sc.drawImage(canvas, 0, 0, width, height);
    const { data } = sc.getImageData(0, 0, width, height), palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay });
    if (i % 4 === 0) { onProgress(i / frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}
