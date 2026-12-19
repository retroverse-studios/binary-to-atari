// Saving Watch as a video. The fast way draws every frame and encodes it with the browser's
// WebCodecs, faster than real time, into an MP4 or WebM file with a proper duration. Browsers
// without WebCodecs record the screen in real time with MediaRecorder instead.
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';

const RATE = 48000;   // the encoders' sound rate; the TIA's 31,440 is resampled to it
const VIDEO = { mp4: [['avc1.640028', 'avc'], ['vp09.00.40.08', 'vp9'], ['av01.0.04M.08', 'av1']], webm: [['vp09.00.40.08', 'V_VP9'], ['vp8', 'V_VP8'], ['av01.0.04M.08', 'V_AV1']] };
const AUDIO = { mp4: [['mp4a.40.2', 'aac'], ['opus', 'opus']], webm: [['opus', 'A_OPUS']] };
const RECORDER = { mp4: ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'], webm: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] };
const later = () => new Promise((r) => setTimeout(r, 0));

async function codecs(format, width, height, fps) {
  if (!self.VideoEncoder || !self.AudioEncoder || !self.VideoFrame || !self.AudioData) return null;
  let v = null, a = null;
  for (const [codec, name] of VIDEO[format]) if ((await VideoEncoder.isConfigSupported({ codec, width, height, framerate: fps, bitrate: 5e6 }).catch(() => ({}))).supported) { v = { codec, name }; break; }
  for (const [codec, name] of AUDIO[format]) if ((await AudioEncoder.isConfigSupported({ codec, sampleRate: RATE, numberOfChannels: 1, bitrate: 128000 }).catch(() => ({}))).supported) { a = { codec, name }; break; }
  return v && a ? { v, a } : null;
}

// Which formats this browser can save, and how: { mp4: 'fast' | 'live' | null, webm: ... }
export async function videoSupport(width, height, fps) {
  const out = {};
  for (const f of ['mp4', 'webm']) {
    out[f] = (await codecs(f, width, height, fps)) ? 'fast'
      : self.MediaRecorder && RECORDER[f].some((m) => MediaRecorder.isTypeSupported(m)) ? 'live' : null;
  }
  return out;
}

// draw(f) puts frame f on `canvas`. pcm is the sound at `rate`, as long as the video or longer.
export async function renderVideo({ format, canvas, fps, frames, draw, pcm, rate, onProgress = () => {}, cancelled = () => false }) {
  const width = canvas.width, height = canvas.height, c = await codecs(format, width, height, fps);
  if (!c) throw new Error('this browser cannot encode ' + format.toUpperCase());
  const target = format === 'mp4' ? new Mp4Target() : new WebmTarget();
  const tracks = { target, video: { codec: c.v.name, width, height, frameRate: fps }, audio: { codec: c.a.name, numberOfChannels: 1, sampleRate: RATE }, firstTimestampBehavior: 'offset' };
  const muxer = format === 'mp4' ? new Mp4Muxer({ ...tracks, fastStart: 'in-memory' }) : new WebmMuxer(tracks);
  let failed = null;
  const ve = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e; } });
  ve.configure({ codec: c.v.codec, width, height, framerate: fps, bitrate: 5e6 });
  const ae = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failed = e; } });
  ae.configure({ codec: c.a.codec, sampleRate: RATE, numberOfChannels: 1, bitrate: 128000 });

  const seconds = frames / fps, n = Math.floor(seconds * RATE), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * rate / RATE, j = Math.floor(p), t = p - j; s[i] = (pcm[j] || 0) * (1 - t) + (pcm[j + 1] || 0) * t; }
  for (let i = 0; i < n; i += RATE / 10) {
    const part = s.slice(i, Math.min(n, i + RATE / 10));
    const ad = new AudioData({ format: 'f32', sampleRate: RATE, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round(i * 1e6 / RATE), data: part });
    ae.encode(ad); ad.close();
  }
  for (let f = 0; f < frames; f++) {
    if (failed) throw failed;
    if (cancelled()) { ve.close(); ae.close(); throw new Error('cancelled'); }
    draw(f);
    const vf = new VideoFrame(canvas, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
    ve.encode(vf, { keyFrame: f % (fps * 2) === 0 }); vf.close();
    while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
    if (f % 15 === 0) { onProgress(f / frames); await later(); }
  }
  await ve.flush(); await ae.flush(); if (failed) throw failed;
  muxer.finalize();
  return new Blob([target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' });
}

// The real-time way: plays the sound and records the canvas as it is drawn. start(dest) must
// start the sound into `dest` as well as the speakers; stop() ends it. Resolves to a Blob.
export function recordVideo({ format, canvas, fps, ctx, start, seconds, onStart = () => {} }) {
  return new Promise((resolve, reject) => {
    const type = RECORDER[format].find((m) => MediaRecorder.isTypeSupported(m));
    if (!type || !canvas.captureStream) { reject(new Error('this browser cannot record ' + format.toUpperCase())); return; }
    const dest = ctx.createMediaStreamDestination(), vs = canvas.captureStream(fps);
    const rec = new MediaRecorder(new MediaStream([...vs.getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 5e6 }), parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => resolve(new Blob(parts, { type: type.split(';')[0] }));
    rec.start(1000); onStart(rec);
    start(dest, () => { if (rec.state !== 'inactive') rec.stop(); });
    if (seconds) setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, seconds * 1000);
  });
}
