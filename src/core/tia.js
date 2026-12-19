// The TIA's two sound channels: a port of 6502.ts's PCMChannel and PCMAudio mixing table
// (MIT, Christian Speckner). Each channel has AUDC (tone), AUDF (pitch divider) and AUDV
// (volume), driving a 4-bit pulse counter and a 5-bit noise counter.
export class Channel {
  constructor() { this.audc = 0; this.audf = 0; this.audv = 0; this.clk = false; this.noiseFeedback = false; this.noiseBit4 = false; this.hold = false; this.div = 0; this.noise = 0; this.pulse = 0; }
  phase0() {
    if (this.clk) {
      this.noiseBit4 = !!(this.noise & 1);
      switch (this.audc & 3) {
        case 0: case 1: this.hold = false; break;
        case 2: this.hold = (this.noise & 0x1e) !== 2; break;
        case 3: this.hold = !this.noiseBit4; break;
      }
      this.noiseFeedback = (this.audc & 3) === 0
        ? !!((this.pulse ^ this.noise) & 1) || !(this.noise !== 0 || this.pulse !== 0x0a) || !(this.audc & 0x0c)
        : !!(((this.noise & 4) ? 1 : 0) ^ (this.noise & 1)) || this.noise === 0;
    }
    this.clk = this.div === this.audf;
    if (this.div === this.audf || this.div === 0x1f) this.div = 0; else this.div++;
  }
  phase1() {
    let pulseFeedback = false;
    if (this.clk) {
      switch (this.audc >>> 2) {
        case 0: pulseFeedback = !!(((this.pulse & 2) ? 1 : 0) ^ (this.pulse & 1)) && this.pulse !== 0x0a && !!(this.audc & 3); break;
        case 1: pulseFeedback = !(this.pulse & 8); break;
        case 2: pulseFeedback = !this.noiseBit4; break;
        case 3: pulseFeedback = !(!!(this.pulse & 2) || !(this.pulse & 0x0e)); break;
      }
      this.noise >>>= 1;
      if (this.noiseFeedback) this.noise |= 0x10;
      if (!this.hold) { this.pulse = ~(this.pulse >>> 1) & 7; if (pulseFeedback) this.pulse |= 8; }
    }
    return (this.pulse & 1) * this.audv;
  }
}

// Both channels' outputs summed (0-30) to a level, as the console's output stage mixes them.
export const MIX = new Float32Array(31);
for (let v = 0; v <= 30; v++) MIX[v] = (v / 30) * (30 + 30) / (30 + v);

// Plays a register list: `spf` samples a frame (two a TV line), through a one-pole high-pass
// filter that takes away the DC offset. Returns samples from -1 to 1.
export function synth(regs, frames, spf) {
  const out = new Float32Array(Math.max(1, frames * spf)), A = new Channel(), B = new Channel();
  let w = 0, y = 0, prev = 0;
  for (let f = 0; f < frames; f++) {
    const r = f * 6;
    A.audc = regs[r]; A.audf = regs[r + 1]; A.audv = regs[r + 2]; B.audc = regs[r + 3]; B.audf = regs[r + 4]; B.audv = regs[r + 5];
    for (let s = 0; s < spf; s++) {
      A.phase0(); B.phase0();
      const x = MIX[A.phase1() + B.phase1()];
      y = 0.995 * (y + x - prev); prev = x; out[w++] = y * 0.8;
    }
  }
  return out;
}

// 16-bit mono WAV at the TIA's own rate.
export function wav(pcm, rate) {
  const n = pcm.length, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
  const s = (o, t) => { for (let k = 0; k < t.length; k++) d.setUint8(o + k, t.charCodeAt(k)); };
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true);
  d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true);
  for (let k = 0; k < n; k++) d.setInt16(44 + k * 2, Math.max(-32768, Math.min(32767, Math.round(pcm[k] * 32767))), true);
  return new Uint8Array(buf);
}
