// Builds site/index.html, the whole tool in one page, and site/binary-to-atari.html, the same
// page for people to download and use offline. Run `make`.
import { build } from 'esbuild';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';

// The example carts, Retroverse Studios' own games, go inside the page, gzipped (a 256K cart
// packs to about 22 KB); the browser unpacks one when it is chosen, with no network.
const examples = JSON.parse(fs.readFileSync('samples/examples.json', 'utf8')).map((e) => ({ ...e, b64: e.self ? '' : gzipSync(fs.readFileSync('samples/' + e.file), { level: 9 }).toString('base64') }));
const r = await build({
  entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false, metafile: true,
  legalComments: 'inline', define: { EXAMPLE_CARTS: JSON.stringify(examples) },
});
const app = r.outputFiles[0].text;

// The licence of every package that ends up in the page, printed at its foot.
const used = new Set();
for (const i of Object.keys(r.metafile.inputs)) { const m = i.match(/^.*node_modules\/((?:@[^/]+\/)?[^/]+)/); if (m) used.add(m[0]); }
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
