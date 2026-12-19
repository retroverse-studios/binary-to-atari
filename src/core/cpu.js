// Every byte decoded as a 6502 instruction, in order, piece by piece. Code and data are not
// told apart: a picture decodes as whatever a 6502 would make of it.
import { OPS } from './tables.js';
import { addressOf } from './file.js';

export const LEN = { imp: 1, imm: 2, zp: 2, zpx: 2, zpy: 2, izx: 2, izy: 2, rel: 2, abs: 3, abx: 3, aby: 3, ind: 3 };
// TIA write registers, $00-$2C.
export const TIA = ['VSYNC', 'VBLANK', 'WSYNC', 'RSYNC', 'NUSIZ0', 'NUSIZ1', 'COLUP0', 'COLUP1', 'COLUPF', 'COLUBK', 'CTRLPF', 'REFP0', 'REFP1', 'PF0', 'PF1', 'PF2', 'RESP0', 'RESP1', 'RESM0', 'RESM1', 'RESBL', 'AUDC0', 'AUDC1', 'AUDF0', 'AUDF1', 'AUDV0', 'AUDV1', 'GRP0', 'GRP1', 'ENAM0', 'ENAM1', 'ENABL', 'HMP0', 'HMP1', 'HMM0', 'HMM1', 'HMBL', 'VDELP0', 'VDELP1', 'VDELBL', 'RESMP0', 'RESMP1', 'HMOVE', 'HMCLR', 'CXCLR'];

// off/len/op per instruction, and at[i]: the instruction that byte i belongs to.
export function decode(f) {
  const b = f.bytes, off = [], len = [], op = [], at = new Int32Array(b.length).fill(-1);
  for (const p of f.pieces) {
    for (let i = p.off, end = p.off + p.len; i < end;) {
      const o = b[i]; let l = LEN[OPS[o][1]];
      if (i + l > end) l = end - i;            // cut short by the end of the piece
      const k = off.length; off.push(i); len.push(l); op.push(o);
      at.fill(k, i, i + l); i += l;
    }
  }
  return { off: Int32Array.from(off), len: Int8Array.from(len), op: Uint8Array.from(op), at, count: off.length };
}

export function operand(f, ins, k) {
  const b = f.bytes, i = ins.off[k], l = ins.len[k];
  return l === 2 ? b[i + 1] : l === 3 ? b[i + 1] | (b[i + 2] << 8) : -1;
}

// A TIA address as the console decodes it: A12 and A7 low.
export const tiaRegister = (a) => (a & 0x1080) === 0 ? a & 0x3f : -1;

const hex = (v, n = 2) => v.toString(16).toUpperCase().padStart(n, '0');
// The instruction as text, and the TIA register it writes, if any.
const picture = (v) => Array.from({ length: 8 }, (_, i) => (v & (0x80 >> i) ? '#' : '.')).join('');
// TIA read registers ($00-$0D), and the RIOT's ports and timer ($280-$297).
const TIA_READ = ['CXM0P', 'CXM1P', 'CXP0FB', 'CXP1FB', 'CXM0FB', 'CXM1FB', 'CXBLPF', 'CXPPMM', 'INPT0', 'INPT1', 'INPT2', 'INPT3', 'INPT4', 'INPT5'];
const RIOT = { 0x280: 'SWCHA', 0x281: 'SWACNT', 0x282: 'SWCHB', 0x283: 'SWBCNT', 0x284: 'INTIM', 0x285: 'TIMINT', 0x294: 'TIM1T', 0x295: 'TIM8T', 0x296: 'TIM64T', 0x297: 'T1024T' };
const WRITERS = /^(ST|SAX|INC|DEC|ASL|LSR|ROL|ROR|DCP|ISC|SLO|RLA|RRA)/;
// The name of a hardware address, as the console decodes it, or ''.
export function hardwareName(a, write) {
  if ((a & 0x1080) === 0) { const r = a & 0x3f; return write ? (TIA[r] ?? '') : (TIA_READ[a & 0x0f] ?? ''); }
  if ((a & 0x1280) === 0x280) {
    if (!(a & 4)) return RIOT[0x280 + (a & 3)];                          // the ports
    if (write) return a & 0x10 ? RIOT[0x294 + (a & 3)] : '';             // setting the timer
    return RIOT[a & 1 ? 0x285 : 0x284];                                  // reading it
  }
  return '';
}

export function format(f, ins, k) {
  const o = ins.op[k], [m, md] = OPS[o], l = ins.len[k], v = operand(f, ins, k), i = ins.off[k];
  if (ins.data && ins.data[k]) return { text: `.byte $${hex(o)}  ${picture(o)}`, note: f.unused[i] ? 'unused' : '', data: true };
  if (l < LEN[md]) return { text: '.byte $' + hex(o), note: '' };
  let text = m, note = '';
  const writes = (a) => { const name = md === 'zpy' || md === 'aby' || md === 'izx' || md === 'izy' ? '' : hardwareName(a, WRITERS.test(m)); if (name && (WRITERS.test(m) || /^(LD|BIT|CMP|CP|AND|ORA|EOR|ADC|SBC|LAX)/.test(m))) note = name; };
  switch (md) {
    case 'imm': text += ' #$' + hex(v); break;
    case 'zp': text += ' $' + hex(v); writes(v); break;
    case 'zpx': text += ' $' + hex(v) + ',X'; writes(v); break;
    case 'zpy': text += ' $' + hex(v) + ',Y'; break;
    case 'izx': text += ' ($' + hex(v) + ',X)'; break;
    case 'izy': text += ' ($' + hex(v) + '),Y'; break;
    case 'rel': text += ' $' + hex((addressOf(f, i) + 2 + ((v << 24) >> 24)) & 0xffff, 4); break;
    case 'abs': text += ' $' + hex(v, 4); writes(v); break;
    case 'abx': text += ' $' + hex(v, 4) + ',X'; writes(v); break;
    case 'aby': text += ' $' + hex(v, 4) + ',Y'; break;
    case 'ind': text += ' ($' + hex(v, 4) + ')'; break;
  }
  return { text, note };
}
