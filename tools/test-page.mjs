// node tools/test-page.mjs [a file]
// Opens the finished page in a Chrome with no window, as a file on disk, the way someone who
// downloaded it would. It opens the sample cart (and a file of yours, if given), tries every view,
// saves each kind of file, and checks that the page asks the network for nothing and that a page
// told to send something anyway is stopped. Pictures of each view go to build/shots/.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chrome } from './chrome.mjs';
let bad = 0; const must = (ok, what) => { console.log(ok ? 'ok   ' : 'WRONG', what); if (!ok) bad++; };
const page = fs.readFileSync('site/binary-to-atari.html', 'utf8'), file = process.argv[2];
must(page === fs.readFileSync('site/index.html', 'utf8'), 'the page to download is the page on the site');
must(!/<(script|link|img)[^>]+(src|href)="?https?:/i.test(page), 'the page loads nothing from anywhere else');
const shots = 'build/shots'; fs.mkdirSync(shots, { recursive: true });
const c = await chrome(pathToFileURL(path.resolve('site/binary-to-atari.html')).href); await c.wait(800);
const lit = (id) => `(() => { const c = document.getElementById('${id}'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2] > 30; return n; })()`;
const pick = (name, value) => c.js(`(() => { const e = document.querySelector('input[name=${name}][value=${value}]'); e.checked = true; e.dispatchEvent(new Event('change')); })()`);
must(/sample-cart\.bin/.test(await c.js('document.getElementById("fname").textContent')), 'the sample cart opens with the page');
must(await c.js('document.documentElement.scrollWidth <= innerWidth'), 'nothing hangs over the side');
for (const [mode, name] of [['cm', 'colour map'], ['ss', 'sprite strip'], ['tv', 'TV frames']]) {
  await pick('look', mode); await c.wait(150);
  must(await c.js(lit('cv')) > 500, `Look, ${name}: a picture`); await c.shot(`${shots}/look-${mode}.png`);
}
await pick('look', 'cm');
for (const [mode, name] of [['reg', 'register stream'], ['ops', 'opcode music']]) {
  await pick('listen', mode); await c.wait(150);
  must(/frames/.test(await c.js('document.getElementById("ptime").textContent')), `Listen, ${name}: ${await c.js('document.getElementById("ptime").textContent')}`);
}
await c.js('document.getElementById("play").click()'); await c.wait(1200);
must(await c.js('document.getElementById("play").textContent') === 'Stop', 'Play starts the sound');
await c.js('document.getElementById("play").click()');
await pick('view', 'watch'); await c.wait(150);
must(await c.js(lit('wv')) > 500, 'Watch: a picture'); await c.shot(`${shots}/watch.png`);
await pick('view', 'look');
const before = new Set(fs.readdirSync(c.saved));
for (const id of ['xPng', 'xWav', 'xJson']) { await c.js(`document.getElementById('${id}').click()`); await c.wait(700); }
const got = fs.readdirSync(c.saved).filter((f) => !before.has(f) && !f.startsWith('downloads.html'));
for (const ext of ['png', 'wav', 'json']) must(got.some((f) => f.endsWith('.' + ext)), `it saves a .${ext} file`);
const w = got.find((f) => f.endsWith('.wav')); if (w) { const b = fs.readFileSync(path.join(c.saved, w)); must(b.toString('latin1', 0, 4) === 'RIFF' && b.readUInt32LE(24) === 31440, 'the WAV is at the TIA rate, 31,440 a second on NTSC'); }
if (file) {
  await c.choose(file); await c.wait(800);
  must(await c.js('document.getElementById("fname").textContent') === path.basename(file), `${path.basename(file)} opens: ${await c.js('document.getElementById("fmeta").textContent')}`);
  must(await c.js(lit('cv')) > 500, `${path.basename(file)}: a picture`); await c.shot(`${shots}/file.png`, true);
}
must(await c.js(`fetch('http://127.0.0.1:9/', { method: 'POST', body: 'x' }).then(() => 'sent', (e) => 'stopped')`) === 'stopped' && c.errors.some((e) => /Content Security Policy/.test(e)), 'told to send something, the browser refuses');
const out = c.asked.filter((u) => !/^(file|blob|data):/.test(u) && !u.startsWith('http://127.0.0.1:9/')); must(!out.length, 'nothing was asked of the network ' + out.join(' '));
const other = c.errors.filter((e) => !/Content Security Policy|Failed to fetch/.test(e)); must(!other.length, 'no errors ' + other.join(' '));
await c.close(); process.exit(bad ? 1 : 0);
