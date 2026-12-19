// What differs between the TV standards. SECAM runs at PAL's rate, with its own 8 colours. The TIA makes two sound samples a TV line.
export const TV = {
  ntsc: { name: 'NTSC', fps: 60, lines: 262, visible: 192 },
  pal: { name: 'PAL', fps: 50, lines: 312, visible: 228 },
  secam: { name: 'SECAM', fps: 50, lines: 312, visible: 228 },
};
export const samplesPerFrame = (tv) => TV[tv].lines * 2;
export const sampleRate = (tv) => TV[tv].fps * samplesPerFrame(tv);   // 31,440 or 31,200
