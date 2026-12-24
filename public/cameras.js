'use strict';
{
const RUNS = GH.host === 'apk' ? 'Check that its notification is showing on the phone that runs it' : 'Check that it is still running', cap = s => s[0].toUpperCase() + s.slice(1);
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const req = async (p, o = {}) => { let r; try { r = await fetch(p, {...o, headers: {'x-growdouble': '1', 'content-type': 'application/json'}, body: o.body && JSON.stringify(o.body)}); } catch { throw new Error('GrowDouble didn’t answer. ' + RUNS + '.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'That didn’t work.'); return j; };
const post = (p, body = {}) => req(p, {method: 'POST', body});
let tt = 0; const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 6000); };
const guard = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
const num = v => Math.round(v * 100) / 100;

let setup = false, view = 'main', S = null, docs = {}, cam = null, photos = [], at = null, img = null, sel = null, mode = null, map = false, days = 7, draft = null;
const nice = ts => new Date(ts).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
const plantIn = (res, n) => Object.entries(docs).filter(([k, p]) => k.startsWith('plants/') && p.status === 'active' && p.res === res && p.site === n).map(e => e[1])[0];
const word = z => S.words[z.res] || 'cup', cupName = z => z.n ? `${S.places[z.res]}, ${word(z)} ${z.n}` : `${S.places[z.res]}, every plant`;
const title = z => { const p = z.n && plantIn(z.res, z.n); return p ? p.name : z.n ? 'Empty ' + word(z) : 'Every plant'; };
const zone = () => cam && cam.zones.find(z => z.id === sel);

async function load(id) {
  [S, docs] = await Promise.all([req('/api/setup'), req('/api/docs')]);
  const [hash, sub] = location.hash.slice(1).split('/'), want = id || hash; cam = want === 'new' ? null : S.cams.find(c => c.id === want) || S.cams[0] || null;
  mode = null; sel = cam && cam.zones.some(z => z.id === sel) ? sel : null;
  view = !cam || !cam.ready || !id && sub === 'settings' ? 'settings' : 'main'; history.replaceState(null, '', '#' + (cam ? cam.id + (view === 'settings' ? '/settings' : '') : 'new'));
  photos = cam ? await req(`/api/cameras/${cam.id}/photos?n=48`) : []; at = null; img = null;
  forms(); await face(); paint(); playing = null; lapseLoad(); seenPhoto = null; rangeSet = false; driveBox(); status(); if (cam) colorLoad(); if (photos.length) await openPhoto(photos[photos.length - 1]);
}
function forms() {
  const pl = $('camForm').elements.place, keep = pl.value; pl.innerHTML = '<option value="">Work it out from its boxes or name</option>' + Object.entries(S.places).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); pl.value = keep;
  setup = (docs['settings/guide'] || {}).on;
  $('camErr').innerHTML = '';
  const a = $('appForm').elements; a.interval.value = S.interval; a.keepDays.value = S.keepDays; a.lan.checked = S.lan; a.passcode.value = ''; a.passcode.placeholder = S.hasPass ? 'Saved. Leave blank to keep it.' : ''; $('wifi').hidden = !S.onPhone; $('codeRow').hidden = !S.lan;
  $('links').innerHTML = S.lan ? `<p>On another device, open ${S.links.map(l => `<b>${esc(l)}</b>`).join(' or ')}. Type anything as the user name.</p>` : '';
}
/* the camera page, or its Settings page. The address and login are fetched only for Settings, and cleared on the way out. */
async function face() {
  const set = view === 'settings', f = $('camForm').elements, none = {name: '', url: '', user: '', on: '00:00', off: '00:00', auto: false, place: ''}, c = set && cam ? await req('/api/cameras/' + cam.id) : none;
  for (const k of ['name', 'url', 'user', 'on', 'off', 'place']) f[k].value = c[k]; f.auto.checked = c.auto; f.pass.value = ''; f.pass.placeholder = c.hasPass ? 'Saved. Leave blank to keep it.' : '';
  $('delCam').hidden = !cam; $('delCam').textContent = 'Remove camera';
  $('mainView').hidden = set; $('setView').hidden = !set; $('tabs').hidden = set && !!cam;
  $('head').textContent = !set ? 'Cameras' : cam ? cam.name + ' settings' : 'Add a camera'; $('back').textContent = set && cam ? '← Back to ' + cam.name : setup ? '← Back to setup' : '← Back to the garden'; $('back').href = setup ? '/#setup' : '/';
}
const go = guard(async v => { view = v; mode = null; draft = null; await face(); paint(); scrollTo(0, 0); if (v === 'main') { await status(); await colorLoad(); } });
const armed = b => { const t = $(b); if (t.dataset.sure) { delete t.dataset.sure; t.textContent = 'Delete photo'; } };
async function openPhoto(p) {
  armed('delPhoto');
  at = p; const i = new Image(); i.src = `/api/photo/${cam.id}/${p.file}`; try { await i.decode(); } catch { toast('That photo could not be opened.'); return; }
  if (at !== p) return; img = i; paint();
}

/* ── photo with boxes ── */
const cv = $('cv');
function draw() {
  const W = img ? img.naturalWidth : 1280, H = img ? img.naturalHeight : 720, g = cv.getContext('2d'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } $('shot').style.aspectRatio = W + '/' + H; g.clearRect(0, 0, W, H); $('none').hidden = !!img; if (!img) return;
  const u = W / Math.max(1, cv.clientWidth); g.drawImage(img, 0, 0);
  const l = cam.zones.map(z => mode && mode.box && z.id === mode.box.id ? mode.box : z); if (mode && mode.box && !l.includes(mode.box) && mode.box.w) l.push(mode.box);
  if (map) for (const z of l.length ? l : [{x: 0, y: 0, w: 1, h: 1}]) tint(g, z, W, H);
  g.font = `700 ${13 * u}px Archivo, sans-serif`; g.textBaseline = 'top';
  for (const z of l) {
    if (!z.w) continue; const on = z.id === sel || mode && mode.box === z, x = z.x * W, y = z.y * H, w = z.w * W, h = z.h * H;
    g.lineWidth = 5 * u; g.strokeStyle = '#0009'; g.strokeRect(x, y, w, h); g.lineWidth = (on ? 3 : 2) * u; g.strokeStyle = on ? '#ff2fa0' : '#fff'; g.strokeRect(x, y, w, h);
    const t = z.n ? (plantIn(z.res, z.n) || {name: cap(word(z)) + ' ' + z.n}).name : 'All', tw = g.measureText(t).width + 8 * u; g.fillStyle = on ? '#ff2fa0' : '#fff'; g.fillRect(x, y, tw, 18 * u); g.fillStyle = '#151a0d'; g.fillText(t, x + 4 * u, y + 2.5 * u);
    if (on) for (const k of z.marks || []) { const ky = k.y * H; g.strokeStyle = '#ffe14d'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(x, ky); g.lineTo(x + w, ky); g.stroke(); g.fillStyle = '#ffe14d'; const s = num(k.in) + ' in', sw = g.measureText(s).width + 8 * u; g.fillRect(x + w - sw, ky - 9 * u, sw, 18 * u); g.fillStyle = '#151a0d'; g.fillText(s, x + w - sw + 4 * u, ky - 7 * u); }
    const r = on && !mode && at && (at.zones || []).find(q => q.id === z.id); if (r && r.top != null) { g.setLineDash([8 * u, 5 * u]); g.strokeStyle = '#4de1ff'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(x, r.top * H); g.lineTo(x + w, r.top * H); g.stroke(); g.setLineDash([]); }
  }
}
function tint(g, z, W, H) {
  const k = Math.min(1, 480 / (Math.max(z.w * W, z.h * H) || 1)), c = document.createElement('canvas'); c.width = Math.max(8, z.w * W * k); c.height = Math.max(8, z.h * H * k);
  const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(img, z.x * W, z.y * H, z.w * W, z.h * H, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = z.n && plantIn(z.res, z.n) || {}, a = Analyze.analyze(d, {purple: /sweet\s*potato|ipomoea|batata|purple/i.test((p.variety || '') + ' ' + (p.name || ''))});
  for (let i = 0; i < a.mask.length; i++) { const q = Analyze.PAINT[a.cls[i]]; for (let j = 0; j < 3; j++) d.data[i * 4 + j] = a.mask[i] && q ? q[j] : d.data[i * 4 + j] * .3; }
  x.putImageData(d, 0, 0); g.drawImage(c, z.x * W, z.y * H, z.w * W, z.h * H);
}
const pos = e => { const r = cv.getBoundingClientRect(); return {x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))}; };
let from = null;
cv.addEventListener('pointerdown', e => {
  if (!img) return; const p = pos(e);
  if (mode && mode.k === 'draw') { from = p; cv.setPointerCapture(e.pointerId); return; }
  if (mode && mode.k === 'marks') { const v = parseFloat($('inch').value); if (!(v >= 0)) return toast('Type the mark’s height first.'); const b = mode.box; b.marks = [...b.marks.filter(k => k.in !== v), {y: p.y, in: v}].sort((a, c) => a.in - c.in); const bad = b.marks.some((k, i) => i && k.y >= b.marks[i - 1].y); if (bad) { b.marks = b.marks.filter(k => k.in !== v); toast('A taller mark has to be higher in the photo. Try that one again.'); } tip(v + (bad ? 0 : 6)); draw(); return; }
  const hit = cam.zones.filter(z => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0]; sel = hit ? hit.id : null; paint(); colorLoad();
});
cv.addEventListener('pointermove', e => { if (!from || !mode) return; const p = pos(e); Object.assign(mode.box, {x: Math.min(p.x, from.x), y: Math.min(p.y, from.y), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y)}); draw(); });
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { if (!from) return; from = null; if (mode && (mode.box.w < .03 || mode.box.h < .03)) { mode.box.w = 0; toast('Drag from one corner of the plant to the other.'); } tip(); draw(); });

/* ── the yellow-green bar that guides each job ── */
function tip(nextMark) {
  const t = $('tip'); t.hidden = !mode; $('shot').classList.toggle('draw', !!mode); if (!mode) return;
  if (mode.k === 'draw') t.innerHTML = `<p><b>Drag a box around ${esc(/^Empty /.test(title(mode.box)) ? cupName(mode.box) : title(mode.box))}.</b> Leave room above for growth, and keep other plants out.</p><div class="row"><button class="go" data-a="saveBox" ${mode.box.w ? '' : 'disabled'}>Save box</button><button data-a="stop">Cancel</button></div>`;
  else t.innerHTML = `<p><b>Stand a ruler or marked stick beside the stem</b>, take a new photo, then tap each mark. Zero is the rim of the ${word(mode.box)}.</p><div class="row"><label style="margin:0;flex:0 1 130px">Mark, inches<input id="inch" type="number" min="0" max="200" step="0.25" inputmode="decimal" value="${nextMark ?? (mode.box.marks.length ? mode.box.marks[mode.box.marks.length - 1].in + 6 : 0)}"></label><button class="go" data-a="saveBox" ${mode.box.marks.length > 1 ? '' : 'disabled'}>Save marks</button><button data-a="clear">Clear</button><button data-a="stop">Cancel</button></div>`;
}
const metaLine = () => { $('meta').innerHTML = at ? `Showing ${nice(at.ts)}${at.status === 'skipped' ? ' · not used for readings (dark or black-and-white)' : ''}${at.up === null || at.up === undefined ? '' : at.up ? ' · on Google Drive' : ' · not on Google Drive yet'}` : cam.ready ? 'No photo yet.' : 'Open Settings to add this camera’s login.'; };
function paint() {
  $('tabs').innerHTML = S.cams.map(c => `<button data-cam="${c.id}" aria-pressed="${cam === c}">${esc(c.name)}</button>`).join('') + `<button data-cam="new" aria-pressed="${!cam}">Add camera</button>`;
  $('photoPart').hidden = $('boxPart').hidden = $('colorPart').hidden = !cam; if (!cam) return;
  draw(); tip(); $('map').setAttribute('aria-pressed', map); $('map').disabled = !img; $('delPhoto').disabled = !at || !!mode;
  metaLine(); colorPick();
  $('strip').innerHTML = [...photos].reverse().map(p => `<button data-p="${p.file}" aria-pressed="${p === at}"><img loading="lazy" alt="" src="/api/photo/${cam.id}/${p.file.replace('.jpg', '_t.jpg')}">${esc(nice(p.ts))}</button>`).join('');
  $('boxes').innerHTML = cam.zones.map(z => { const r = at && (at.zones || []).find(q => q.id === z.id), m = r && r.m; return `<button class="line" data-z="${z.id}" aria-pressed="${z.id === sel}"><b>${esc(title(z))}</b><span>${esc(cupName(z))}${z.n ? (z.marks || []).length > 1 ? r && r.ht != null ? ` · ${r.ht} in tall` : r && r.cut ? ' · height out of range' : ' · height marks set' : ' · no height marks' : ''}${m ? m.no_plant ? ' · no leaves found' : ` · ${Math.round(m.green_pct)}% green, ${Math.round(m.yellow_pct)}% yellow` : ''}</span></button>`; }).join('');
  $('addBox').disabled = !img || !!mode; boxPanel();
}
function boxPanel() {
  const z = zone(), b = $('box');
  if (draft) {
    const used = new Set(cam.zones.map(q => q.res + q.n)), n = S.sites[draft.res];
    b.innerHTML = `<div class="two"><label>Space<select id="dRes">${Object.entries(S.places).map(([k, v]) => `<option value="${k}" ${k === draft.res ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><label>${cap(word(draft))}<select id="dN">${[...Array(n)].map((_, i) => i + 1).concat(0).filter(i => !used.has(draft.res + i)).map(i => { const p = i && plantIn(draft.res, i); return `<option value="${i}" ${i === draft.n ? 'selected' : ''}>${i ? `${cap(word(draft))} ${i}${p ? ': ' + esc(p.name) : ' (empty)'}` : 'All of them together (color only)'}</option>`; }).join('')}</select></label></div><p class="s">Use one box for all of them when plants have grown into each other.</p><div class="row"><button class="go" data-a="begin">Draw the box</button><button data-a="nodraft">Cancel</button></div>`; return;
  }
  if (!z || mode) { b.innerHTML = ''; return; }
  b.innerHTML = `<h2 style="margin-top:16px">${esc(title(z))}</h2><div class="row"><button data-a="redraw">Redraw box</button>${z.n ? '<button data-a="marks">Set height marks</button>' : ''}<button class="del" data-a="rm">Delete box</button></div>`;
}

/* ── colour over time: one chart per question, all on the same dates ── */
const FIGS = [
  {h: 'Yellow, brown and purple', u: '%', min: 10, s: [['yellow', 'Yellow'], ['brown', 'Brown'], ['purple', 'Purple']], H: 170},
  {h: 'Where the yellow is', u: '%', min: 10, s: [['low', 'Lower third'], ['mid', 'Middle third'], ['top', 'Upper third']], H: 150},
  {h: 'Green', u: '%', min: 100, s: [['green', 'Green']], H: 110},
  {h: 'Height', u: ' in', min: 6, s: [['ht', 'Height']], H: 110, only: 'ht'}
];
let T = null, pickAt = -1, rangeSet = false;
/* the climate where this box is, from a hygrometer, drawn under the colour on the same dates */
let AIR = null, airKey = '', airOn = (() => { try { return localStorage.getItem('gd-air') !== '0'; } catch { return true; } })();
const tempU = (() => { try { return localStorage.getItem('gd-temp'); } catch { return null; } })() || (/^en-(US|LR)|^my/.test(navigator.language || '') ? 'F' : 'C'), toU = c => tempU === 'F' ? c * 9 / 5 + 32 : c;
function airFor(z) {
  const zz = cam.zones.find(q => q.id === z) || cam.zones[0]; if (!zz || !S.homes) return null; const key = S.homes[zz.res], area = (key || '').split('/')[0];
  const l = Object.keys(docs).filter(k => k.startsWith('sensor/')).map(k => docs[k]);
  for (const want of [key, area]) for (const s of l) { if (s.main === want) return {s, k: '', key: want}; if (s.ext === want && s.last && s.last.t2 != null) return {s, k: '2', key: want}; }
  return null;
}
async function airLoad() {
  const a = airOn && cam ? airFor(chartFor()) : null, want = a ? a.s.id + a.k + ':' + days : ''; if (want === airKey) return; airKey = want; AIR = a ? {a, pts: null} : null;
  if (!a) return colorDraw(); try { const p = await req(`/api/sensors/${a.s.id}/history?days=${days}`); if (airKey === want) { AIR.pts = p.filter(x => x['t' + a.k] != null); if (T) colorDraw(); } } catch { /* no climate today */ }
}
const chartFor = () => $('cFor').value || 'all';
const fmt = (v, u) => v == null ? '–' : (u === '%' ? (v < 10 ? v.toFixed(1) : Math.round(v)) + '%' : num(v) + u);
function colorPick() {
  const keep = $('cFor').value, want = sel || (keep && (keep === 'all' || cam.zones.some(z => z.id === keep)) ? keep : cam.zones[0] ? cam.zones[0].id : 'all');
  $('cFor').innerHTML = cam.zones.map(z => `<option value="${z.id}">${esc(title(z) + (z.n ? '' : ', ' + S.places[z.res]))}</option>`).join('') + '<option value="all">Whole photo</option>'; $('cFor').value = want;
}
async function colorLoad() {
  if (!cam || view !== 'main') return; const id = cam.id, z = chartFor(); let r;
  try { r = await req(`/api/cameras/${id}/trend?zone=${z}&days=${days}`); } catch { return; }
  if (!cam || cam.id !== id || chartFor() !== z) return;
  /* start on the shortest range that shows everything there is, up to a week */
  if (!rangeSet) { rangeSet = true; const d = r.first ? (Date.now() - new Date(r.first)) / 864e5 : 0, fit = d <= 1 ? 1 : d <= 3 ? 3 : 7; if (fit !== days) { days = fit; return colorLoad(); } }
  T = r; pickAt = -1; colorDraw(); airLoad();
}
function colorDraw() {
  airBtn(); $('cDays').innerHTML = [1, 3, 7, 30].map(d => `<button data-d="${d}" aria-pressed="${d === days}">${d === 1 ? '1 day' : d + ' days'}</button>`).join('');
  const rows = T.rows, W = $('charts').clientWidth || 340, L = 38, R = 10, t1 = Date.now(), t0 = t1 - days * 864e5, X = t => L + (t - t0) / (t1 - t0) * (W - L - R), at = t => +new Date(t);
  const k = pickAt >= 0 && pickAt < rows.length ? pickAt : rows.length - 1, now = rows[k];
  $('cAt').textContent = !rows.length ? (T.first ? 'No color readings in this range yet. A new box starts with the next photo.' : 'Readings appear after the first photo.') : `${pickAt >= 0 ? '' : 'Latest reading: '}${nice(now.ts)}. Drag across a chart to see other times.`;
  const AF = AIR && AIR.pts && AIR.pts.length > 1 ? [{h: 'Temperature', u: '°' + tempU, k: 't', cv: toU, d: 1}, {h: 'Humidity', u: '%', k: 'h', d: 0}, {h: 'VPD', u: ' kPa', k: 'vpd', d: 2}] : [];
  const pickT = rows.length ? at(now.ts) : 0, airAt = k => { let b = null; for (const p of AIR.pts) if (!b || Math.abs(p.at - pickT) < Math.abs(b.at - pickT)) b = p; return b && Math.abs(b.at - pickT) < 2 * 36e5 ? b['' + k + AIR.a.k] : null; };
  $('charts').innerHTML = !rows.length ? '' : FIGS.filter(f => !f.only || rows.some(r => r[f.only] != null)).map((f, n) => {
    const H = f.H, B = 20, peak = Math.max(...rows.flatMap(r => f.s.map(([q]) => r[q] || 0))), step = f.u === '%' ? [10, 20, 40, 60, 80, 100].find(v => v >= Math.max(f.min, peak)) || 100 : Math.ceil(Math.max(f.min, peak) / 6) * 6, Y = v => 8 + (H - B - 8) * (1 - v / step);
    const txt = (x, y, v, a) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" font-size="12" fill="var(--soft)">${v}</text>`; let o = '';
    for (const q of [0, .5, 1]) o += `<line x1="${L}" x2="${W - R}" y1="${Y(q * step)}" y2="${Y(q * step)}" stroke="var(--line)"/>` + txt(L - 6, Y(q * step) + 4, Math.round(q * step) + (f.u === '%' ? '%' : ''), 'end');
    for (const q of [0, .5, 1]) { const d = new Date(t0 + q * (t1 - t0)); o += txt(L + q * (W - L - R), H - 4, days === 1 ? d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}) : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'}), q ? q === 1 ? 'end' : 'middle' : 'start'); }
    for (const m of T.marks) { const x = X(at(m.d + 'T12:00')); if (x > L && x < W - R) o += `<line x1="${x}" x2="${x}" y1="8" y2="${H - B}" stroke="var(--soft)" stroke-dasharray="3 4"/>`; }
    for (const [q] of f.s) {
      const p = rows.filter(r => r[q] != null).map(r => [X(at(r.ts)), Y(r[q])]), c = `var(--c-${q})`;
      if (p.length > 1) o += `<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${p.map(a => a.map(v => v.toFixed(1)).join()).join(' ')}"/>`;
      if (p.length && p.length < 13) o += p.map(a => `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="3" fill="${c}"/>`).join('');
      if (now[q] != null) o += `<circle cx="${X(at(now.ts)).toFixed(1)}" cy="${Y(now[q]).toFixed(1)}" r="4.5" fill="${c}" stroke="var(--panel)" stroke-width="2"/>`;
    }
    if (pickAt >= 0) o += `<line x1="${X(at(now.ts))}" x2="${X(at(now.ts))}" y1="8" y2="${H - B}" stroke="var(--ink)" stroke-width="1"/>`;
    return `<div class="fig"><h3>${f.h}</h3><svg data-f="${n}" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${f.h} over ${days === 1 ? '1 day' : days + ' days'}">${o}</svg><div class="key">${f.s.map(([q, t]) => `<span><i style="background:var(--c-${q})"></i>${t} <b>${fmt(now[q], f.u)}</b></span>`).join('')}</div></div>`;
  }).join('') + AF.map(f => {
    const H = 100, B = 20, P = AIR.pts.map(p => [p.at, (f.cv || (v => v))(p[f.k + AIR.a.k])]).filter(p => p[0] >= t0), v = P.map(p => p[1]); if (P.length < 2) return '';
    let lo = Math.min(...v), hi = Math.max(...v); if (hi - lo < .2) { lo -= .5; hi += .5; } const pd = (hi - lo) * .12; lo -= pd; hi += pd; const Y = y => 8 + (H - B - 8) * (hi - y) / (hi - lo), r = y => y.toFixed(f.d) + f.u;
    let o = ''; for (const q of [lo + pd, hi - pd]) o += `<line x1="${L}" x2="${W - R}" y1="${Y(q)}" y2="${Y(q)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(q) + 4}" text-anchor="end" font-size="12" fill="var(--soft)">${q.toFixed(f.d === 2 ? 1 : 0)}</text>`;
    o += `<path fill="none" stroke="var(--c-air)" stroke-width="2" stroke-linejoin="round" d="${P.map((p, i) => (i && p[0] - P[i - 1][0] < 2 * 36e5 ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}"/>`;
    if (pickAt >= 0) o += `<line x1="${X(pickT)}" x2="${X(pickT)}" y1="8" y2="${H - B}" stroke="var(--ink)" stroke-width="1"/>`;
    const val = airAt(f.k); return `<div class="fig"><h3>${f.h}</h3><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${f.h} over the same dates">${o}</svg><div class="key"><span><i style="background:var(--c-air)"></i>${esc(AIR.a.s.name)} <b>${val == null ? '–' : r((f.cv || (v => v))(val))}</b></span></div></div>`;
  }).join('') + (AF.length ? '<p class="s">Temperature, humidity and VPD from the hygrometer in this space, on the same dates as the color. Drag across any chart to compare one moment.</p>' : '') + (T.marks.length ? '<p class="s">Dashed lines mark days with a water change or reading in Care.</p>' : '') + '<p class="s">Share of the leaves the camera can see. Changing light can shift these numbers.</p>';
  $('cTable').hidden = !rows.length; $('cTable').lastElementChild.innerHTML = `<table><thead><tr><th>When</th><th>Green</th><th>Yellow</th><th>Brown</th><th>Purple</th><th>Height</th></tr></thead><tbody>${[...rows].reverse().slice(0, 200).map(r => `<tr><td>${esc(nice(r.ts))}</td>${['green', 'yellow', 'brown', 'purple'].map(q => `<td>${fmt(r[q], '%')}</td>`).join('')}<td>${fmt(r.ht, ' in')}</td></tr>`).join('')}</tbody></table>`;
}
for (const t of ['pointerdown', 'pointermove']) $('charts').addEventListener(t, e => {
  const g = e.target.closest('svg') || $('charts').querySelector('svg'); if (!g || !T || !T.rows.length || (t === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons)) return;
  if (t === 'pointerdown') $('charts').setPointerCapture(e.pointerId); /* keeps following a finger while the chart redraws */
  const r = g.getBoundingClientRect(), W = r.width, t1 = Date.now(), x = t1 - days * 864e5 + (e.clientX - r.left - 38) / (W - 48) * days * 864e5;
  let best = 0; T.rows.forEach((q, i) => { if (Math.abs(new Date(q.ts) - x) < Math.abs(new Date(T.rows[best].ts) - x)) best = i; }); if (best !== pickAt) { pickAt = best; colorDraw(); }
});
$('cAir').onclick = () => { airOn = !airOn; try { localStorage.setItem('gd-air', airOn ? '1' : '0'); } catch { /* fine */ } airKey = '-'; airLoad(); airBtn(); };
const airBtn = () => { const a = cam && airFor(chartFor()); $('cAir').hidden = !a; $('cAir').textContent = airOn ? 'Hide climate' : 'Add climate'; $('cAir').setAttribute('aria-pressed', airOn); };
$('cFor').onchange = () => { const z = $('cFor').value; sel = z === 'all' ? null : z; if (!mode) { draft = null; paint(); } colorLoad(); };

/* ── last photo, next photo and Google Drive ── */
let live = 0, seenPhoto = null;
const driveLine = d => { const p = n => n + (n === 1 ? ' photo' : ' photos'), t = d.at ? `, last one ${nice(d.at)}` : '';
  return d.state === 'off' ? 'Not uploading. Photos are only on the phone that runs this app. ' + (GH.host === 'apk' ? '' : '<a href="#" id="toDrive">Set up</a>') : d.state === 'busy' ? `Uploading. ${p(d.n)} to go` : d.state === 'ok' ? `<span class="okay">✓ All ${p(d.done)} uploaded</span>${t}` : d.state === 'none' ? 'On. Nothing to upload yet.'
    : d.state === 'wait' ? `${p(d.n)} waiting to upload${d.done ? `. ${d.done} uploaded${t}` : ''}` : `<span class="bad">Not uploaded: ${p(d.n)}.</span> ${esc(d.note)}${d.done ? ` ${d.done} uploaded${t}.` : ''}`; };
async function status() {
  clearTimeout(live); if (!cam || view !== 'main' || document.hidden) { live = setTimeout(status, 15000); return; }
  const id = cam.id; let s = null; try { s = await req(`/api/cameras/${id}/status`); } catch { /* shown below */ }
  if (cam && cam.id === id) {
    $('stat').innerHTML = !s ? '<dt>Status</dt><dd class="bad">The app isn’t answering. ${RUNS}.</dd>' : `<dt>Last photo</dt><dd>${s.photo ? nice(s.photo) : 'None yet'}${s.last && s.last.status === 'error' ? `. <span class="bad">The try at ${nice(s.last.ts)} failed.</span>` : ''}</dd><dt>Next photo</dt><dd>${s.next ? nice(s.next) : s.ready ? 'None scheduled. Check the light times in Settings.' : 'After you add the login'}</dd><dt>Google Drive</dt><dd>${driveLine(s.drive)}</dd>`;
    /* show a new scheduled photo by itself, unless you're looking back or drawing */
    if (s && seenPhoto !== null && s.photo !== seenPhoto && !mode) { const newest = at === photos[photos.length - 1], p = await req(`/api/cameras/${id}/photos?n=48`).catch(() => null); if (p && cam && cam.id === id && !mode) { const f = at && at.file; photos = p; at = photos.find(q => q.file === f) || null; if (newest && photos.length) await openPhoto(photos[photos.length - 1]); else paint(); colorLoad(); } }
    else if (s && at && at.up === '' && s.drive.state === 'ok') { const p = await req(`/api/cameras/${id}/photos?n=48`).catch(() => null); if (p && cam && cam.id === id) { for (const q of photos) { const n = p.find(x => x.file === q.file); if (n) q.up = n.up; } metaLine(); } }
    if (s) seenPhoto = s.photo;
  }
  live = setTimeout(status, s && s.drive.state === 'busy' ? 3000 : 15000);
}
$('stat').addEventListener('click', e => { if (e.target.id === 'toDrive') { e.preventDefault(); $('drivePart').scrollIntoView({behavior: 'smooth'}); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) status(); });
function driveBox() {
  const d = S.drive, cmd = t => `<pre class="cmd">${esc(t)}</pre>`; let o;
  if (d.on) o = `<p>Photos are copied to the <b>${esc(d.folder)}</b> folder in Google Drive through the rclone connection <b>${esc(d.remote)}</b>.</p><p class="s">Deleting a photo here doesn’t delete its Google Drive copy.</p><div class="row"><button data-a="driveOff">Stop uploading</button></div>`;
  else if (d.remotes.length) o = `<p>Found a Google Drive connection on this phone. Turn this on to copy every photo, including the ones already taken.</p><label>Connection<select id="dRemote">${d.remotes.map(r => `<option>${esc(r)}</option>`).join('')}</select></label><div class="row"><button class="go" data-a="driveOn">Upload photos to Google Drive</button></div>`;
  else if (GH.host === 'apk') o = '<p>Not set up, so nothing is uploaded. Connect Google Drive in the setup guide, step 8: <a href="/">back to the garden</a>, then Setup.</p>';
  else o = `<p>Not set up, so nothing is uploaded. ${d.tool ? 'rclone is installed, but it has no Google Drive connection yet.' : 'It needs a free tool called rclone.'}</p><p>${GH.host === 'termux' ? 'In Termux, on the phone that runs this app:' : 'On the computer that runs this app:'}</p>${d.tool ? '' : cmd(GH.host === 'termux' ? 'pkg install -y rclone' : 'See rclone.org/downloads')}${cmd('rclone config create gdrive drive scope=drive.file client_id=YOUR_ID client_secret=YOUR_SECRET')}<p class="s">You need your own free Google client ID first. The file docs/google-drive.md has the steps. Your browser opens so you can sign in to Google there, not here.</p><div class="row"><button data-a="driveLook">Check again</button></div>`;
  $('driveBox').innerHTML = o;
}

/* ── timelapse ── */
let lapses = [], playing = null, lapseTimer = 0;
const lapseName = t => `${t.secs} s ${t.fmt.toUpperCase()} from ${t.n} photos`, SHOWS = {photo: 'Photo', map: 'Color map', side: 'Photo and color map'};
function lapsePaint(s) {
  const j = s.job, busy = j && (j.state === 'working' || j.state === 'busy'); lapses = s.list; $('lapseGo').disabled = !!busy;
  $('lapseNow').innerHTML = !j || j.state === 'done' ? '' : j.state === 'working' ? `<p class="s">${j.done < j.total ? `Photo ${j.done} of ${j.total}` : 'Finishing the file'}. You can leave this page while it works.</p><progress max="${j.total || 1}" value="${j.done}" aria-label="Timelapse progress"></progress><div class="row"><button data-a="lapseStop">Stop</button></div>`
    : j.state === 'busy' ? '<p class="s">Another camera’s timelapse is being made.</p>' : j.state === 'failed' ? `<p class="bad">${esc(j.note)} GrowDouble’s log has the details.</p>` : '';
  const t = lapses.find(t => t.file === playing); if (!t) playing = null;
  if (($('lapseOut').dataset.file || '') !== (playing || '')) {
    $('lapseOut').dataset.file = playing || ''; const u = t && '/api/timelapse/' + t.file;
    $('lapseOut').innerHTML = t ? `${t.fmt === 'gif' ? `<img src="${u}" alt="Timelapse">` : `<video src="${u}" controls loop muted playsinline autoplay></video>`}<div class="row"><button class="go" data-a="lapseSave">Download</button><button class="del" data-a="lapseDel">Delete</button></div>` : '';
  }
  $('lapses').innerHTML = lapses.map(t => `<button class="line" data-a="lapsePlay" data-f="${t.file}" aria-pressed="${t.file === playing}"><b>${esc(nice(t.ts))}</b><span>${esc(`${lapseName(t)} · ${SHOWS[t.show]} · ${(t.size / 1048576).toFixed(1)} MB`)}</span></button>`).join('');
}
async function lapseLoad(made) {
  clearTimeout(lapseTimer); $('lapsePart').hidden = !cam; if (!cam) return; const id = cam.id;
  let s; try { s = await req(`/api/cameras/${id}/timelapse`); } catch (e) { if (made) lapseTimer = setTimeout(() => lapseLoad(made), 3000); return; }
  if (!cam || cam.id !== id) return; const j = s.job, on = j && (j.state === 'working' || j.state === 'busy');
  if (made && j && j.state === 'done') { playing = j.file; const t = s.list.find(t => t.file === j.file); if (t) toast(`Made a ${lapseName(t)}.`); }
  lapsePaint(s); if (on) lapseTimer = setTimeout(() => lapseLoad(true), 1000);
}
const saveZones = async zones => { const id = cam.id, c = await post('/api/cameras/' + id, {zones}); Object.assign(cam, c); };

const DO = {
  driveOn: async b => { b.disabled = true; try { await post('/api/settings', {drive: {on: true, remote: $('dRemote').value}}); } finally { b.disabled = false; } S = await req('/api/setup'); driveBox(); toast('Uploading has started. The status is under the photo.'); await status(); },
  driveOff: async () => { await post('/api/settings', {drive: {on: false}}); S = await req('/api/setup'); driveBox(); await status(); },
  driveLook: async b => { b.disabled = true; S.drive = await post('/api/drive/look'); driveBox(); toast(S.drive.remotes.length ? 'Found it.' : 'No Google Drive connection yet.'); },
  lapsePlay: b => { playing = playing === b.dataset.f ? null : b.dataset.f; lapseLoad(); if (playing) $('lapseOut').scrollIntoView({block: 'nearest'}); },
  lapseSave: () => { location.href = `/api/timelapse/${playing}?save`; }, lapseStop: async () => { await post('/api/timelapse/stop'); await lapseLoad(); },
  lapseDel: async b => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Yes, delete it'; return; } await req('/api/timelapse/' + playing, {method: 'DELETE'}); playing = null; await lapseLoad(); },
  stop: () => { mode = null; paint(); }, nodraft: () => { draft = null; paint(); }, clear: () => { mode.box.marks = []; tip(0); draw(); },
  begin: () => { draft.n = +$('dN').value; mode = {k: 'draw', box: {id: 'b' + Date.now().toString(36), res: draft.res, n: draft.n, x: 0, y: 0, w: 0, h: 0, marks: []}}; draft = null; paint(); $('shot').scrollIntoView({block: 'center'}); },
  redraw: () => { mode = {k: 'draw', box: {...zone()}}; paint(); $('shot').scrollIntoView({block: 'center'}); },
  marks: () => { mode = {k: 'marks', box: {...zone(), marks: [...zone().marks]}}; paint(); $('shot').scrollIntoView({block: 'center'}); },
  saveBox: async () => { const b = mode.box; await saveZones([...cam.zones.filter(z => z.id !== b.id), b]); sel = b.id; mode = null; toast('Saved. It takes effect with the next photo.'); paint(); },
  rm: async b => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Yes, delete it'; return; } await saveZones(cam.zones.filter(z => z.id !== sel)); sel = null; paint(); }
};
document.addEventListener('click', guard(async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.cam) { draft = null; return load(d.cam); } if (d.p) return openPhoto(photos.find(p => p.file === d.p)); if (d.z) { if (mode) return; draft = null; sel = d.z; paint(); return colorLoad(); } if (d.d) { days = +d.d; return colorLoad(); } if (d.a) return DO[d.a](b);
}));
document.addEventListener('change', e => { if (e.target.id === 'dRes') { draft.res = e.target.value; draft.n = 1; boxPanel(); } if (e.target.name === 'lan') $('codeRow').hidden = !e.target.checked; });
$('map').onclick = () => { map = !map; paint(); };
$('addBox').onclick = () => { if (!Object.keys(S.places).length) return toast('Add a grow area with a growing system first, in Setup.'); const r = cam.zones[0] ? cam.zones[0].res : Object.keys(S.places).find(k => k === cam.place) || Object.keys(S.places)[0], used = new Set(cam.zones.map(z => z.res + z.n)), n = [...Array(S.sites[r])].map((_, i) => i + 1).find(i => !used.has(r + i) && plantIn(r, i)); draft = {res: r, n: n || 1}; sel = null; paint(); $('box').scrollIntoView({block: 'nearest'}); };
const shoot = guard(async () => {
  const b = $('snap'), id = cam.id; b.disabled = true; b.textContent = 'Taking photo…'; $('camErr').innerHTML = '';
  try {
    const r = await post(`/api/cameras/${id}/take`); if (!cam || cam.id !== id) return; const s = sel, m = mode; docs = await req('/api/docs'); photos = await req(`/api/cameras/${id}/photos?n=48`); sel = s; mode = m;
    if (r.status !== 'ok') { $('camErr').innerHTML = `<p class="bad">${esc(r.note)}</p>${r.log ? `<details><summary>Technical details</summary><pre>${esc(r.log)}</pre></details>` : ''}`; toast(r.note); } else toast('Photo taken.');
    if (r.file) await openPhoto(photos[photos.length - 1]); else paint(); seenPhoto = null; await status(); await colorLoad();
  } finally { b.disabled = false; b.textContent = 'Take a photo now'; }
});
$('snap').onclick = shoot;
$('camForm').onsubmit = guard(async e => { e.preventDefault(); const f = e.target.elements, b = {name: f.name.value, url: f.url.value, user: f.user.value, on: f.on.value, off: f.off.value, place: f.place.value, auto: f.auto.checked}; if (f.pass.value) b.pass = f.pass.value; const c = await post('/api/cameras' + (cam ? '/' + cam.id : ''), b); await load(c.id); scrollTo(0, 0); await shoot(); });
$('openSet').onclick = () => { history.pushState(null, '', '#' + cam.id + '/settings'); go('settings'); };
$('back').onclick = e => { if (view !== 'settings' || !cam) return; e.preventDefault(); history.replaceState(null, '', '#' + cam.id); go('main'); };
addEventListener('popstate', guard(() => load()));
$('delPhoto').onclick = guard(async e => {
  const b = e.target; if (!at) return; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Yes, delete it'; return; }
  armed('delPhoto'); const i = photos.indexOf(at), id = cam.id; await req(`/api/photo/${id}/${at.file}`, {method: 'DELETE'}); if (cam.id !== id) return;
  photos.splice(i, 1); docs = await req('/api/docs'); at = null; img = null; const n = photos[Math.min(i, photos.length - 1)]; if (n) await openPhoto(n); paint(); seenPhoto = null; await status(); await colorLoad(); toast('Photo deleted.');
});
$('lapseForm').onsubmit = guard(async e => { e.preventDefault(); const f = e.target.elements, b = {}; for (const k of ['range', 'pick', 'show', 'fmt', 'fps']) b[k] = f[k].value; $('lapseGo').disabled = true; playing = null; try { await post(`/api/cameras/${cam.id}/timelapse`, b); } finally { await lapseLoad(true); } });
$('delCam').onclick = guard(async e => { const b = e.target; if (b.textContent !== 'Yes, remove it') { b.textContent = 'Yes, remove it'; toast('Its photos stay on this phone.'); return; } await req('/api/cameras/' + cam.id, {method: 'DELETE'}); location.hash = ''; await load(); });
$('appForm').onsubmit = guard(async e => { e.preventDefault(); const f = e.target.elements, b = {interval: +f.interval.value, keepDays: +f.keepDays.value}; if (S.onPhone) { b.lan = f.lan.checked; if (f.passcode.value) b.passcode = f.passcode.value; } await post('/api/settings', b); await new Promise(r => setTimeout(r, 800)); S = await req('/api/setup'); cam = cam && S.cams.find(c => c.id === cam.id) || null; forms(); paint(); driveBox(); await status(); toast('Settings saved.'); });
$('backup').onclick = () => { location.href = '/api/backup'; };
new ResizeObserver(() => { if (S && cam) { draw(); if (T && view === 'main') colorDraw(); } }).observe($('shot'));
load().catch(e => { $('none').textContent = e.message; toast(e.message); });
}
