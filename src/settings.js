// The settings a link can carry, in the part of the address after #. Never the file: only
// which example cart is open, if one is, and the byte to play from.
const CONTROLS = ['split', 'pcLay', 'pcOne', 'pcDim', 'pgDelay', 'cmLayout', 'ssH', 'ssShift', 'ssFlip', 'ssWide', 'ssCol', 'tvBg', 'tvMir', 'wLines', 'wMir', 'wCrt', 'wSmooth', 'wCurve', 'wBleed', 'wTune', 'vCards', 'regHold', 'regOne', 'opsStep', 'opsWhat', 'listWhat', 'mark', 'smpLines', 'smpBoth', 'smpRuns', 'romMax', 'textRep', 'rTempo', 'rSwing', 'rTrans', 'rScale', 'rDrums', 'vFmt', 'vLen', 'vHow', 'gLen'];
const RADIOS = ['tv', 'view', 'look', 'listen'];

export function settingsHash(extra = {}) {
  const q = new URLSearchParams();
  for (const n of RADIOS) q.set(n, document.querySelector(`input[name=${n}]:checked`).value);
  for (const id of CONTROLS) { const e = document.getElementById(id); q.set(id, e.type === 'checkbox' ? (e.checked ? '1' : '0') : e.value); }
  for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined && v !== '') q.set(k, v);
  return '#' + q.toString();
}

// Sets the controls from the address. Returns the rest: { ex, at }.
export function applyHash(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  for (const n of RADIOS) { const e = q.has(n) && document.querySelector(`input[name=${n}][value="${CSS.escape(q.get(n))}"]`); if (e) e.checked = true; }
  for (const id of CONTROLS) {
    if (!q.has(id)) continue;
    const e = document.getElementById(id), v = q.get(id);
    if (e.type === 'checkbox') e.checked = v === '1';
    else if (e.tagName === 'SELECT') {
      if (id === 'ssH' && /^\d+$/.test(v) && +v >= 1 && +v <= 256 && ![...e.options].some((o) => o.value === v)) { const o = document.createElement('option'); o.value = o.textContent = v; e.append(o); }
      if ([...e.options].some((o) => o.value === v)) e.value = v;
    }
    else e.value = v;
  }
  return { ex: q.get('ex'), at: q.has('at') ? Math.max(0, parseInt(q.get('at'), 10) || 0) : 0, win: q.has('win') ? Math.max(0, parseInt(q.get('win'), 10) || 0) : 0 };
}
