// How a cartridge swaps its banks, guessed from its size and from the instructions that do
// the swapping, as 6502.ts and Stella do. Most schemes swap whole 4K banks; a few swap
// smaller slices, with one slice always in view at the top of the cartridge's addresses.
// The signatures are 6502.ts's (MIT, Christian Speckner); the search is its own code.
import utilModule from '6502.ts/lib/machine/stella/cartridge/util.js';

const { searchForSignatures } = utilModule.searchForSignatures ? utilModule : utilModule.default;
const has = (b, sigs, min = 1) => searchForSignatures(b, sigs).some((n) => n >= min);

export const SCHEMES = {
  '2K': { size: 2048, name: '2K cartridge' },
  '4K': { size: 4096, name: '4K cartridge' },
  F8: { size: 4096, name: 'F8: two 4K banks' },
  FE: { size: 4096, name: 'FE (Activision): two 4K banks' },
  UA: { size: 4096, name: 'UA: two 4K banks' },
  '0840': { size: 4096, name: '0840: two 4K banks' },
  FA: { size: 4096, name: 'FA: three 4K banks' },
  F6: { size: 4096, name: 'F6: four 4K banks' },
  F4: { size: 4096, name: 'F4: eight 4K banks' },
  F0: { size: 4096, name: 'F0: sixteen 4K banks' },
  EF: { size: 4096, name: 'EF: sixteen 4K banks' },
  'DPC+': { size: 4096, name: 'DPC+, with an ARM chip: 4K banks of 6502 code and the rest for the ARM' },
  E0: { size: 1024, name: 'E0 (Parker Brothers): 1K slices, the last always in view', sliced: true },
  E7: { size: 2048, name: 'E7 (M Network): 2K slices, the last always in view', sliced: true },
  '3F': { size: 2048, name: '3F (Tigervision): 2K slices, the last always in view', sliced: true },
  '3E': { size: 2048, name: '3E: 2K slices, the last always in view, and RAM', sliced: true },
  raw: { size: 4096, name: 'raw bytes in 4K pieces, not a cartridge the page knows' },
};

const plausibleEnd = (b) => b.length >= 4 && (b[b.length - 3] & 0x10) !== 0;

// b: the whole file. Returns a key of SCHEMES.
export function detectScheme(b) {
  const n = b.length;
  if (n === 2048) return '2K';
  if (n === 4096) return '4K';
  const cart = n >= 4096 && n <= 512 * 1024 && n % 2048 === 0 && plausibleEnd(b);
  if (!cart) return 'raw';
  if (n === 8192 && has(b, [[0x8d, 0xe0, 0x1f], [0x8d, 0xe0, 0x5f], [0x8d, 0xe9, 0xff], [0x0c, 0xe0, 0x1f], [0xad, 0xe0, 0x1f], [0xad, 0xe9, 0xff], [0xad, 0xed, 0xff], [0xad, 0xf3, 0xbf]])) return 'E0';
  if (has(b, [[0x85, 0x3e, 0xa9, 0x00]])) return '3E';
  if (has(b, [[0x85, 0x3f]], 2)) return '3F';
  if (n === 16384 && has(b, [[0xad, 0xe2, 0xff], [0xad, 0xe5, 0xff], [0xad, 0xe5, 0x1f], [0xad, 0xe7, 0x1f], [0x0c, 0xe7, 0x1f], [0x8d, 0xe7, 0xff], [0x8d, 0xe7, 0x1f]])) return 'E7';
  if (has(b, [[0x44, 0x50, 0x43, 0x2b]], 2)) return 'DPC+';
  if (n === 8192) {
    if (has(b, [[0x8d, 0x40, 0x02], [0xad, 0x40, 0x02], [0xbd, 0x1f, 0x02]])) return 'UA';
    if (has(b, [[0x20, 0x00, 0xd0, 0xc6, 0xc5], [0x20, 0xc3, 0xf8, 0xa5, 0x82], [0xd0, 0xfb, 0x20, 0x73, 0xfe], [0x20, 0x00, 0xf0, 0x84, 0xd6]])) return 'FE';
    if (has(b, [[0xad, 0x00, 0x08], [0xad, 0x40, 0x08], [0x2c, 0x00, 0x08], [0x0c, 0x00, 0x08, 0x4c], [0x0c, 0xff, 0x0f, 0x4c]], 2)) return '0840';
    return 'F8';
  }
  if (n === 12288) return 'FA';
  if (n === 16384) return 'F6';
  if (n === 32768) return 'F4';
  if (n === 65536) return String.fromCharCode(...b.subarray(0xfff8, 0xfffc)) === 'EFEF' ? 'EF' : 'F0';
  return 'raw';
}
