// Tables from 6502.ts (MIT, Christian Speckner): the TV palettes and the 6502 opcode table.
// 6502.ts is CommonJS. Imported from an ES module, its exports arrive as the default export,
// with the module's own default one level further down.
import paletteModule from '6502.ts/lib/machine/stella/tia/palette.js';
import instructionModule from '6502.ts/lib/machine/cpu/Instruction.js';

const { NTSC, PAL, SECAM } = paletteModule.NTSC ? paletteModule : paletteModule.default;
const Instruction = instructionModule.opcodes ? instructionModule : instructionModule.default;

// 128 colours each. 6502.ts packs them as 0xAABBGGRR, which is what an ImageData wants.
const palette = (t) => {
  const u32 = new Uint32Array(128), rgb = [];
  for (let i = 0; i < 128; i++) {
    const v = t[i], r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
    u32[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    rgb.push([r, g, b]);
  }
  return { u32, rgb };
};
export const PALETTES = { ntsc: palette(NTSC), pal: palette(PAL), secam: palette(SECAM) };

// For each opcode byte: [mnemonic, addressing mode].
const MODES = ['imp', 'imm', 'zp', 'abs', 'ind', 'rel', 'zpx', 'abx', 'izx', 'zpy', 'aby', 'izy'];
const RENAME = { dop: 'NOP', top: 'NOP', aax: 'SAX', aac: 'ANC', invalid: '???' };
export const OPS = Instruction.opcodes.map((ins) => {
  const name = Instruction.OperationMap[ins.operation];
  return [RENAME[name] || name.toUpperCase(), MODES[ins.effectiveAddressingMode] || 'imp'];
});
