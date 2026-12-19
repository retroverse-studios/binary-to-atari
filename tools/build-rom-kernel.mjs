// node tools/build-rom-kernel.mjs: assembles tools/cartridge/kernel.asm with dasm, for NTSC and for
// PAL, and writes the program's bytes into src/core/rom-kernel.js, so the page and the command
// line can build cartridges without dasm. Run it after changing kernel.asm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b2a-kernel-')), out = {};
for (const [tv, def] of [['ntsc', []], ['pal', ['-DPAL=1']]]) {
  const bin = path.join(tmp, tv + '.bin');
  const r = spawnSync('dasm', ['kernel.asm', '-f3', '-o' + bin, ...def], { cwd: 'tools/cartridge', encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(bin) || fs.statSync(bin).size !== 4096) { console.error(r.stdout, r.stderr); process.exit(1); }
  out[tv] = fs.readFileSync(bin).subarray(0, 256).toString('base64');
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync('src/core/rom-kernel.js', `// Made by tools/build-rom-kernel.mjs from tools/cartridge/kernel.asm: the program at $F000-$F0FF of
// every bank of a cartridge made by "Back to the console". Do not edit by hand.
export const KERNEL = ${JSON.stringify(out, null, 2)};
`);
console.log('wrote src/core/rom-kernel.js');
