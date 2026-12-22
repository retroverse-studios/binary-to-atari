// Builds site/index.html, the whole tool in one page, and site/binary-to-atari.html, the same
// page for people to download and use offline. Run `make`.
import { build } from 'esbuild';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';

// The example carts, Retroverse Studios' own games, go inside the page, gzipped (a 256K cart
// packs to about 22 KB); the browser unpacks one when it is chosen, with no network.
const examples = JSON.parse(fs.readFileSync('samples/examples.json', 'utf8')).map((e) => ({ ...e, b64: e.self ? '' : gzipSync(fs.readFileSync('samples/' + e.file), { level: 9 }).toString('base64') }));
// The emulator that plays a cartridge on the page (6502.ts, as Cartwright uses it): its worker
// and its screen, each bundled on its own and packed the same way. The page unpacks them only
// when someone first presses "Play it here". Its ARM part (thumbulator.ts) asks for Node's fs
// only when it runs in Node.
// Two packages make code from strings, which the page's security policy forbids (no eval), so
// they are changed as they are bundled, to code that does the same without it:
// - setimmediate2 finds the global object with (1, eval)("this"); globalThis is that object.
// - microevent.ts writes a dispatcher function for each number of handlers with new Function;
//   a closure over the handlers calls them in the same order with the same arguments.
const DISPATCHER = `function compileFactory(handlerCount) {
    return function () {
        var hs = Array.prototype.slice.call(arguments, 0, handlerCount), cs = Array.prototype.slice.call(arguments, handlerCount);
        return function dispatcher(payload) { for (var i = 0; i < handlerCount; i++) hs[i](payload, cs[i]); };
    };
}
var Event =`;
const PATCHES = [
  [/setimmediate2\/.*\.js$/, (t) => t.replace(/\(1,\s*eval\)\(['"]this['"]\)/g, 'globalThis')],
  [/microevent\.ts\/lib\/Event\.js$/, (t) => t.replace(/function compileFactory\(handlerCount\) \{[\s\S]*?\n\}\nvar Event =/, DISPATCHER)],
];
const noEval = { name: 'no-eval', setup(b) {
  for (const [filter, fix] of PATCHES) b.onLoad({ filter }, (a) => {
    const u = fix(fs.readFileSync(a.path, 'utf8'));
    if (/\beval\s*[()]|Function\.bind|new Function/.test(u)) throw new Error('still makes code from a string: ' + a.path);
    return { contents: u, loader: 'js' };
  });
} };
// And a check that nothing else in the emulator does.
const evalFree = (text, what) => { if (/\beval\s*\(|\(\s*\d\s*,\s*eval\s*\)|new\s*\(?\s*Function\b|Function\.bind/.test(text)) throw new Error(what + ' makes code from a string'); return text; };
const part = (entry) => build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', write: false, metafile: true, plugins: [noEval],
  legalComments: 'none', external: ['fs', 'path', 'crypto'], define: { 'process.env.NODE_ENV': '"production"' } });
const parts = { worker: await part('src/emulator/worker.js'), front: await part('src/emulator/front.js') };
const emulator = Object.fromEntries(Object.entries(parts).map(([k, b]) => [k, gzipSync(evalFree(b.outputFiles[0].text, 'the emulator ' + k), { level: 9 }).toString('base64')]));

const r = await build({
  entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false, metafile: true,
  legalComments: 'inline', define: { EXAMPLE_CARTS: JSON.stringify(examples), EMULATOR: JSON.stringify(emulator) },
});
const app = r.outputFiles[0].text;

// The licence of every package that ends up in the page, printed at its foot.
const used = new Set();
for (const b of [r, parts.worker, parts.front]) for (const i of Object.keys(b.metafile.inputs)) { const m = i.match(/^.*node_modules\/((?:@[^/]+\/)?[^/]+)/); if (m) used.add(m[0]); }
const notices = [...used].sort().map((d) => {
  const p = JSON.parse(fs.readFileSync(d + '/package.json', 'utf8')), f = fs.readdirSync(d).find((n) => /^(licen[cs]e|copying)/i.test(n));
  const readme = f ? '' : (fs.readFileSync(d + '/README.md', 'utf8').match(/\n[^\n]*licen[cs]e[^\n]*\n[\s\S]*Permission is hereby[\s\S]*/i)?.[0] ?? '').trim();
  if (!f && !readme) throw new Error('No licence text for ' + p.name);
  return `${p.name} ${p.version} (${typeof p.license === 'string' ? p.license : p.license?.type})\n\n${f ? fs.readFileSync(d + '/' + f, 'utf8').trim() : readme}`;
}).join('\n\n----\n\n').replace(/&/g, '&amp;').replace(/</g, '&lt;');

let page = fs.readFileSync('page/page.html', 'utf8');
page = page.replace('/*NOTICES*/', () => notices)
  .replace('/*APP*/', () => app.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'));
for (const f of ['index.html', 'binary-to-atari.html']) fs.writeFileSync('site/' + f, page);
console.log('Made site/index.html,', Math.round(page.length / 1024), 'KB, with', [...used].map((d) => d.split('node_modules/')[1]).join(', '));
