// Pulls the NTSC and PAL palettes and the opcode table out of 6502.ts (MIT).
// Run from this folder:  npm i 6502.ts@1.1.4 && node extract_6502ts.js
const fs = require('fs');
const pal = require('6502.ts/lib/machine/stella/tia/palette');
const hex = (a) => [...a].slice(0, 128).map((v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255].map((b) => b.toString(16).padStart(2, '0')).join('')).join('');
fs.writeFileSync('data/palettes.json', JSON.stringify({ NTSC: hex(pal.NTSC), PAL: hex(pal.PAL) }));
const ops = require('6502.ts/lib/machine/cpu/Instruction').default.opcodes;
const OPS = ['ADC','AND','ASL','BCC','BCS','BEQ','BIT','BMI','BNE','BPL','BRK','BVC','BVS','CLC','CLD','CLI','CLV','CMP','CPX','CPY','DEC','DEX','DEY','EOR','INC','INX','INY','JMP','JSR','LDA','LDX','LDY','LSR','NOP','ORA','PHA','PHP','PLA','PLP','ROL','ROR','RTI','RTS','SBC','SEC','SED','SEI','STA','STX','STY','TAX','TAY','TSX','TXA','TXS','TYA','NOP','NOP','ALR','AXS','DCP','LAX','ARR','SLO','SAX','LAR','ISC','ANC','ATX','RRA','RLA','???'];
const MODES = ['imp','imm','zp','abs','ind','rel','zpx','abx','izx','zpy','aby','izy'];
const rows = [];
for (let i = 0; i < 256; i++) rows.push(OPS[ops[i].operation] + ':' + (MODES[ops[i].addressingMode] || 'imp'));
rows[0x20] = 'JSR:abs'; // 6502.ts lists JSR as implied; it is 3 bytes
fs.writeFileSync('data/opcodes.txt', rows.join(' '));
