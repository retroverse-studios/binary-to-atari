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
must(/piton\.bin/.test(await c.js('document.getElementById("fname").textContent')), 'Piton opens with the page');
// the checks below were written for the sample cart, which has code and data in known places
await c.js(`(() => { const s = document.getElementById('example'); s.value = 'sample'; s.dispatchEvent(new Event('change')); })()`); await c.wait(400);
must(/sample-cart\.bin/.test(await c.js('document.getElementById("fname").textContent')), 'the sample cart opens from the list');
must(await c.js('document.documentElement.scrollWidth <= innerWidth'), 'nothing hangs over the side');
for (const [mode, name] of [['cm', 'colour map'], ['ss', 'sprite strip'], ['tv', 'TV frames']]) {
  await pick('look', mode); await c.wait(150);
  must(await c.js(lit('cv')) > 500, `Look, ${name}: a picture`); await c.shot(`${shots}/look-${mode}.png`);
}
await pick('look', 'cm');
for (const [mode, name] of [['smp', 'samples'], ['reg', 'register stream'], ['ops', 'opcode music']]) {
  await pick('listen', mode); await c.wait(150);
  must(/frames/.test(await c.js('document.getElementById("ptime").textContent')), `Listen, ${name}: ${await c.js('document.getElementById("ptime").textContent')}`);
}
const ptime = () => c.js('document.getElementById("ptime").textContent'), set = (id, v) => c.js(`(() => { const e = document.getElementById('${id}'); if (e.type === 'checkbox') e.checked = ${JSON.stringify(v)}; else e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input')); })()`);
const traced = await ptime(); await set('opsWhat', 'all'); const every = await ptime(); await set('opsWhat', 'code');
must(parseFloat(traced.split(' of ')[1]) < parseFloat(every.split(' of ')[1]), `opcode music plays only the code the trace reaches (${traced.split(' · ')[0]}; every byte ${every.split(' · ')[0]})`);
{ const r = await c.js('(() => { const r = document.getElementById("ovl").getBoundingClientRect(); return [r.left + r.width * 0.7, r.top + r.height * 0.3]; })()'); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r[0], y: r[1] }); await c.wait(150); }
must(/bytes of code/.test(await c.js('document.getElementById("traceNote").textContent')) && await c.js('document.querySelectorAll("#listing .data").length') > 0, 'the listing shows data as data: ' + await c.js('document.getElementById("traceNote").textContent.slice(0, 80)'));
await pick('look', 'ss'); await c.js('document.getElementById("ssGuess").click()'); await c.wait(200);
must(/repeat every|Nothing in the data/.test(await c.js('document.getElementById("ssNote").textContent')), 'guess the sprite height: ' + await c.js('document.getElementById("ssNote").textContent.slice(0, 70)'));
await pick('look', 'cm');
await pick('tv', 'secam'); await c.wait(200); must(await c.js(lit('cv')) > 300 && /31,200|frames/.test(await ptime()), 'SECAM: a picture and sound'); await c.shot(`${shots}/secam.png`); await pick('tv', 'ntsc'); await c.wait(200);
const plain = await ptime(); await set('rTempo', '200'); const fast = await ptime();
must(parseFloat(fast.split(' of ')[1]) < parseFloat(plain.split(' of ')[1]) * 0.6, `remix: tempo 200% is shorter (${plain.split(' · ')[0]} → ${fast.split(' · ')[0]})`);
await set('rSwing', '40'); await set('rTrans', '5'); await set('rScale', 'major'); await set('rDrums', false);
must(/tempo 200%, swing 40%, \+5 semitones, major, no drums/.test(await c.js('document.getElementById("remixSum").textContent')), 'remix: every setting is shown: ' + await c.js('document.getElementById("remixSum").textContent'));
await c.js('document.getElementById("rReset").click()'); must(await ptime() === plain, 'remix: back to the file\'s own');
await c.js('document.getElementById("play").click()'); await c.wait(1200);
must(await c.js('document.getElementById("play").textContent') === 'Stop', 'Play starts the sound');
await c.js('document.getElementById("play").click()');
await pick('view', 'watch'); await c.wait(150);
must(await c.js(lit('wv')) > 500, 'Watch: a picture'); await c.shot(`${shots}/watch.png`);
for (const [id, v, name] of [['wCrt', 'rf', 'through the aerial'], ['wCurve', true, 'curved glass'], ['wBleed', true, 'colour bleed'], ['wLines', 'sprite', 'the sprite view'], ['wCrt', 'static', 'poor reception']]) {
  await set(id, v); await c.wait(100);
  must(await c.js(lit('wv')) > 500, `Watch with ${name}`); await c.shot(`${shots}/watch-${name.replace(/ /g, '-')}.png`);
}
for (const [id, v] of [['wCrt', 'crt'], ['wCurve', false], ['wBleed', false], ['wLines', '5']]) await set(id, v);
await set('wTune', true); await c.js('document.getElementById("play").click()'); await c.wait(300); await c.shot(`${shots}/watch-channel-change.png`);
must(await c.js(lit('wv')) > 500, 'Watch with a channel change at the start'); await c.js('document.getElementById("play").click()'); await set('wTune', false);
await pick('view', 'look');
const before = new Set(fs.readdirSync(c.saved)), msg = () => c.js('document.getElementById("xMsg").textContent');
for (const id of ['xPng', 'xWav', 'xJson']) { await c.js(`document.getElementById('${id}').click()`); await c.wait(700); }
await c.js(`document.getElementById('vLen').value = '10'`);
for (const fmt of ['mp4', 'webm']) {
  await c.js(`document.getElementById('vFmt').value = '${fmt}'; document.getElementById('xVid').click()`);
  await c.wait(200); await c.until('!document.body.dataset.busy', 180000); console.log('      video:', await msg()); await c.wait(500);
}
await c.js(`document.getElementById('gLen').value = '3'; document.getElementById('xGif').click()`);
await c.wait(200); await c.until('!document.body.dataset.busy', 180000); console.log('      GIF:', await msg()); await c.wait(800);
const got = fs.readdirSync(c.saved).filter((f) => !before.has(f) && !f.startsWith('downloads.html'));
for (const ext of ['png', 'wav', 'json', 'mp4', 'webm', 'gif']) must(got.some((f) => f.endsWith('.' + ext)), `it saves a .${ext} file`);
const mp4 = got.find((f) => f.endsWith('.mp4')); if (mp4) fs.copyFileSync(path.join(c.saved, mp4), `${shots}/watch.mp4`);
const gif = got.find((f) => f.endsWith('.gif')); if (gif) fs.copyFileSync(path.join(c.saved, gif), `${shots}/watch.gif`);
const w = got.find((f) => f.endsWith('.wav')); if (w) { const b = fs.readFileSync(path.join(c.saved, w)); must(b.toString('latin1', 0, 4) === 'RIFF' && b.readUInt32LE(24) === 31440, 'the WAV is at the TIA rate, 31,440 a second on NTSC'); }
const examples = await c.js('[...document.getElementById("example").options].map((o) => o.value).filter(Boolean)');
must(examples.length >= 12, `${examples.length} examples`);
for (const ex of examples) {
  await c.js(`(() => { const s = document.getElementById('example'); s.value = '${ex}'; s.dispatchEvent(new Event('change')); })()`); await c.wait(300);
  must(await c.js(lit('cv')) > 500, `example ${ex}: ${await c.js('document.getElementById("fmeta").textContent')}`);
  if (ex === 'sound') must(await c.js('document.querySelector("input[name=listen]:checked").value === "smp" && document.getElementById("smpLines").value === "1" && !document.getElementById("smpBoth").checked && document.getElementById("smpRuns").checked'), 'the WAV example sets Samples, 1 line, high half, runs played');
  if (ex === 'wake-diver') {
    must(await c.js('!document.getElementById("winRow").hidden && +document.getElementById("winRange").max > 0'), 'Wake Diver shows the window slider: ' + await c.js('document.getElementById("winLabel").textContent'));
    await c.js(`(() => { const r = document.getElementById('winRange'); r.value = r.max; r.dispatchEvent(new Event('input')); })()`); await c.wait(400);
    must((await c.js('document.getElementById("winLabel").textContent')).includes('$3FFFF of 262,144'), 'Wake Diver, last window: ' + await c.js('document.getElementById("winLabel").textContent'));
    await c.shot(`${shots}/wake-diver-last-window.png`);
  }
}
await c.js(`(() => { const s = document.getElementById('example'); s.value = 'last-spur'; s.dispatchEvent(new Event('change')); })()`); await c.wait(300);
must(await c.js('!document.getElementById("opt-pc").hidden'), 'a cart of many pieces offers the piece layouts');
for (const look of ['cm', 'ss']) {
  await pick('look', look);
  for (const lay of ['row', 'grid', 'one', 'blend']) {
    await c.js(`(() => { const s = document.getElementById('pcLay'); s.value = '${lay}'; s.dispatchEvent(new Event('input')); })()`); await c.wait(250);
    const [w, h] = await c.js('[document.getElementById("cv").width, document.getElementById("cv").height]');
    must(await c.js(lit('cv')) > 300, `${look} with the pieces ${lay}: ${w} x ${h}`); await c.shot(`${shots}/pieces-${look}-${lay}.png`, true);
  }
}
await pick('look', 'cm');
must(/3E: 2K slices/.test(await c.js('document.getElementById("fmeta").textContent')) && await c.js('document.querySelectorAll("#pieces tr").length') === 32, 'Last Spur is read as 3E, in 32 slices of 2K');
await set('split', '4096'); must(await c.js('document.querySelectorAll("#pieces tr").length') === 16, 'and in 4K pieces when asked'); await set('split', 'auto');
const beforePg = new Set(fs.readdirSync(c.saved));
await c.js('document.getElementById("xPcGif").click()'); await c.wait(200); await c.until('!document.body.dataset.busy', 60000);
let pg; for (let i = 0; i < 25 && !pg; i++) { await c.wait(200); pg = fs.readdirSync(c.saved).find((f) => !beforePg.has(f) && f.endsWith('pieces ntsc.gif')); }   // the file lands a moment after the page is done
must(pg && fs.readFileSync(path.join(c.saved, pg)).toString('latin1', 0, 6) === 'GIF89a', 'it saves a GIF of the pieces: ' + pg); if (pg) fs.copyFileSync(path.join(c.saved, pg), `${shots}/pieces.gif`);
await c.js(`(() => { const s = document.getElementById('pcLay'); s.value = 'row'; s.dispatchEvent(new Event('input')); })()`);
{ const before = new Set(fs.readdirSync(c.saved)); await c.js('document.getElementById("xZip").click()'); await c.wait(300); await c.until('!document.body.dataset.busy', 60000); await c.wait(500);
  const z = fs.readdirSync(c.saved).find((f) => !before.has(f) && f.endsWith('.zip')), b = z && fs.readFileSync(path.join(c.saved, z));
  const n = b ? b.readUInt16LE(b.length - 12) : 0; must(n === 32, `every piece as a PNG, in a ZIP: ${z} with ${n} pictures`); if (z) fs.copyFileSync(path.join(c.saved, z), `${shots}/pieces.zip`); }
// the WAV example left Samples on; the rest of the test plays opcode music, as before
await c.js(`(() => { const r = document.getElementById('ls-ops'); r.checked = true; r.dispatchEvent(new Event('change')); })()`); await c.wait(300);
// typed text
await c.js('document.getElementById("typeBtn").click()'); await c.wait(400);
must(await c.js('document.getElementById("fname").textContent') === 'Hello from the Atari 2600!' && /4,096 bytes · raw/.test(await c.js('document.getElementById("fmeta").textContent')), 'Type text opens the text as plain bytes, repeated to 4K: ' + await c.js('document.getElementById("fmeta").textContent'));
await c.js(`(() => { const t = document.getElementById('textIn'); t.value = 'Binary to Atari'; t.dispatchEvent(new Event('input')); })()`); await c.wait(600);
must(await c.js('document.getElementById("fname").textContent') === 'Binary to Atari' && /4,096 bytes/.test(await c.js('document.getElementById("fmeta").textContent')), 'typing reads the new text, still 4K');
await c.js(`(() => { const r = document.getElementById('textRep'); r.value = '1'; r.dispatchEvent(new Event('change')); })()`); await c.wait(400);
must(/^15 bytes/.test(await c.js('document.getElementById("fmeta").textContent')), 'once: 15 bytes for 15 letters: ' + await c.js('document.getElementById("fmeta").textContent'));
await c.js(`(() => { const r = document.getElementById('textRep'); r.value = '4096'; r.dispatchEvent(new Event('change')); })()`); await c.wait(400);
await c.shot(`${shots}/typed-text.png`);
await c.js('document.activeElement.blur()');
// the postcard
// Waits up to 5 s for a new saved file whose name passes `test`. Chrome gives a file its name
// only once it is written in full.
async function savedFile(before, test) {
  for (let t = 0; t < 50; t++) { const f = fs.readdirSync(c.saved).find((f) => !before.has(f) && test(f) && !f.endsWith('.crdownload')); if (f) return f; await c.wait(100); }
}
{ const before = new Set(fs.readdirSync(c.saved)); await c.js('document.getElementById("xCard").click()');
  const p = await savedFile(before, (f) => f.includes('postcard')), b = p && fs.readFileSync(path.join(c.saved, p));
  must(!!b && b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630, `a postcard, 1200 x 630: ${p}`); if (p) fs.copyFileSync(path.join(c.saved, p), `${shots}/postcard.png`); }
// Title Cart gets a 4K cartridge in its link
{ await c.js('window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; document.getElementById("xTitle").click()'); await c.wait(300);
  const u = await c.js('window.__opened[0] || ""'), m = /^https:\/\/title-cart\.retroverse\.studio\/#rom=([\w-]+)&name=(.+)$/.exec(u), b = m && Buffer.from(m[1], 'base64url');
  must(!!b && b.length === 4096 && b[0] === 0x78, `Title Cart opens with a 4K cartridge in its link: ${b?.length} bytes, ${m && decodeURIComponent(m[2])}`); }
// the cartridge plays on the page, in the emulator
{ await c.js('document.getElementById("xHere").click()'); let note = '';
  for (let t = 0; t < 80 && !/Running|could not/.test(note); t++) { await c.wait(100); note = await c.js('document.getElementById("emuNote").textContent'); }
  must(/Running in the emulator/.test(note), 'Play it here runs the cartridge in the emulator: ' + note);
  await c.wait(1500); await c.shot(`${shots}/play-here.png`);
  await c.js('document.getElementById("emuStop").click()'); must(await c.js('document.getElementById("emuNote").textContent') === 'Stopped.', 'and Stop stops it'); }
// a size for the cartridge
{ await c.js(`(() => { const s = document.getElementById('example'); s.value = 'piton'; s.dispatchEvent(new Event('change')); })()`); await c.wait(500);
  await c.js(`(() => { const s = document.getElementById('romMax'); s.value = '2'; s.dispatchEvent(new Event('change')); })()`);
  const before = new Set(fs.readdirSync(c.saved)); await c.js('document.getElementById("xRom").click()'); await c.wait(800);
  const a = fs.readdirSync(c.saved).find((f) => !before.has(f) && f.endsWith('.a26')); must(!!a && fs.statSync(path.join(c.saved, a)).size === 8192, 'up to 8K gives an 8K cartridge: ' + a);
  await c.js(`(() => { const s = document.getElementById('romMax'); s.value = '8'; s.dispatchEvent(new Event('change')); const e = document.getElementById('example'); e.value = 'last-spur'; e.dispatchEvent(new Event('change')); })()`); await c.wait(500); }
{ const before = new Set(fs.readdirSync(c.saved)); await c.js('document.getElementById("xRom").click()'); await c.wait(800);
  const a = fs.readdirSync(c.saved).find((f) => !before.has(f) && f.endsWith('.a26')), b = a && fs.readFileSync(path.join(c.saved, a));
  must(!!b && b.length % 4096 === 0 && b.length <= 32768 && b[0] === 0x78, `back to the console: ${a}, ${b?.length} bytes, ${await c.js('document.getElementById("xMsg").textContent')}`); if (a) fs.copyFileSync(path.join(c.saved, a), `${shots}/cartridge.a26`); }
{ const before = new Set(fs.readdirSync(c.saved)), { root } = await c.send('DOM.getDocument'), { nodeId } = await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#file3' });
  await c.send('DOM.setFileInputFiles', { files: fs.readdirSync('samples').filter((f) => f.endsWith('.bin') && !f.startsWith('._')).map((f) => path.resolve('samples', f)), nodeId });
  await c.wait(300); await c.until('!document.body.dataset.busy', 60000); await c.wait(500);
  const sh = fs.readdirSync(c.saved).find((f) => !before.has(f) && f.startsWith('contact sheet')); must(!!sh, 'a contact sheet of the six carts: ' + sh); if (sh) fs.copyFileSync(path.join(c.saved, sh), `${shots}/contact-sheet.png`); }
for (const m of ['tint', 'data']) { await set('mark', m); must(await c.js(lit('cv')) > 300, `code and data ${m}`); await c.shot(`${shots}/mark-${m}.png`, true); }
await set('mark', 'none');
const big = path.join(c.saved, '../big.bin'); fs.writeFileSync(big, Buffer.from(Array.from({ length: 300000 }, (_, i) => (i * 37) ^ (i >> 9))));
await c.choose(big); await c.wait(600);
must(await c.js('!document.getElementById("winRow").hidden'), 'a 300,000-byte file shows the window slider');
await c.js(`(() => { const r = document.getElementById('winRange'); r.value = r.max; r.dispatchEvent(new Event('change')); })()`); await c.wait(400);
must(/to \$493DF of 300,000/.test(await c.js('document.getElementById("winLabel").textContent')), 'the window slides to the end: ' + await c.js('document.getElementById("winLabel").textContent'));
// a file too big to hold in memory is read a window at a time
{ const huge = path.join(c.saved, '../huge.bin'), fd = fs.openSync(huge, 'w'), chunk = Buffer.alloc(1 << 20);
  for (let m = 0; m < 20; m++) { for (let i = 0; i < chunk.length; i++) chunk[i] = ((m << 20) + i) * 37 ^ (((m << 20) + i) >> 9); fs.writeSync(fd, chunk); } fs.closeSync(fd);
  await c.choose(huge); await c.wait(800);
  must(/^20,971,520 bytes/.test(await c.js('document.getElementById("fmeta").textContent')), 'a 20 MB file opens: ' + await c.js('document.getElementById("fmeta").textContent'));
  await c.js(`(() => { const r = document.getElementById('winRange'); r.value = r.max; r.dispatchEvent(new Event('change')); })()`); await c.wait(600);
  must(/to \$13FFFFF of 20,971,520/i.test(await c.js('document.getElementById("winLabel").textContent')), 'and slides to its end: ' + await c.js('document.getElementById("winLabel").textContent'));
  must(await c.js(lit('cv')) > 300, 'the end of it is drawn'); fs.unlinkSync(huge); }
await c.js(`(() => { const s = document.getElementById('example'); s.value = 'sample'; s.dispatchEvent(new Event('change')); })()`); await c.wait(300);
const otherFile = path.join(c.saved, '../other.bin'), sample = fs.readFileSync('samples/sample-cart.bin'); const changed = Buffer.from(sample); for (let i = 0x400; i < 0x420; i++) changed[i] ^= 0xFF; fs.writeFileSync(otherFile, changed);
{ const { root } = await c.send('DOM.getDocument'), { nodeId } = await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#file2' }); await c.send('DOM.setFileInputFiles', { files: [otherFile], nodeId }); }
await c.wait(600);
must(/: 32 of 4,096 bytes differ/.test(await c.js('document.getElementById("cmpLabel").textContent')), 'compare: ' + await c.js('document.getElementById("cmpLabel").textContent'));
await c.shot(`${shots}/compare.png`);
await c.js('document.getElementById("cmpStop").click()');
await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '2', code: 'Digit2', text: '2' }); await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '2', code: 'Digit2' }); await c.wait(200);
must(await c.js('document.querySelector("input[name=look]:checked").value') === 'ss', 'the 2 key shows the sprite strip');
await c.js(`(() => { const p = document.getElementById('tv-pal'); p.checked = true; p.dispatchEvent(new Event('change')); const s = document.getElementById('example'); s.value = 'piton'; s.dispatchEvent(new Event('change')); })()`); await c.wait(300);
await c.js('document.getElementById("xLink").click()'); await c.wait(300);
const link = await c.js('location.hash'); must(/tv=pal/.test(link) && /ex=piton/.test(link) && /look=ss/.test(link), 'the link carries the settings: ' + link.slice(0, 80) + '…');
await c.send('Page.navigate', { url: pathToFileURL(path.resolve('site/binary-to-atari.html')).href + link }); await c.wait(300); await c.send('Page.reload'); await c.wait(1200);
must(await c.js('document.querySelector("input[name=tv]:checked").value === "pal" && document.getElementById("example").value === "piton" && document.querySelector("input[name=look]:checked").value === "ss"'), 'opening the link brings them back');
if (file) {
  await c.choose(file); await c.wait(800);
  must(await c.js('document.getElementById("fname").textContent') === path.basename(file), `${path.basename(file)} opens: ${await c.js('document.getElementById("fmeta").textContent')}`);
  must(await c.js(lit('cv')) > 500, `${path.basename(file)}: a picture`); await c.shot(`${shots}/file.png`, true);
}
must(await c.js(`fetch('http://127.0.0.1:9/', { method: 'POST', body: 'x' }).then(() => 'sent', (e) => 'stopped')`) === 'stopped' && c.errors.some((e) => /Content Security Policy/.test(e)), 'told to send something, the browser refuses');
const out = c.asked.filter((u) => !/^(file|blob|data):/.test(u) && !u.startsWith('http://127.0.0.1:9/')); must(!out.length, 'nothing was asked of the network ' + out.join(' '));
const other = c.errors.filter((e) => !/Content Security Policy|Failed to fetch/.test(e)); must(!other.length, 'no errors ' + other.join(' '));
await c.close();
// The tool and the document pages on a phone: nothing may hang over the side.
const phone = await chrome('about:blank', { width: 390, height: 844, mobile: true });
for (const name of ['index', 'spec', 'journal', 'ai-use']) {
  await phone.send('Page.navigate', { url: pathToFileURL(path.resolve(`site/${name}.html`)).href }); await phone.wait(700);
  const wide = await phone.js('[...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest("table, pre")).map((e) => e.tagName + "." + e.className).slice(0, 4).join(" ")');
  must(await phone.js('document.documentElement.scrollWidth <= innerWidth') && !wide, `${name}.html fits a phone ${wide}`);
  await phone.shot(`${shots}/phone-${name}.png`);
}
await phone.close(); process.exit(bad ? 1 : 0);
