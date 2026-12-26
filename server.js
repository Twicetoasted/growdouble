'use strict';
/* GrowDouble: plant cameras and a 3D plant tracker in one app. Needs only Node and ffmpeg. It runs in Termux, inside the Android app,
   or on any computer. Everything you record lives in ~/growdouble-data, apart from this folder, so updating the app never touches it. */
const http = require('http'), net = require('net'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const cam = require('./lib/camera'), {analyze, inches} = require('./lib/analyze'), {advice, isPurple} = require('./lib/advice'), lapse = require('./lib/timelapse'), drive = require('./lib/drive'), Garden = require('./lib/garden');

const PORT = +process.env.PORT || 8790, HERE = __dirname, DATA = process.env.GROWDOUBLE_DATA || path.join(os.homedir(), 'growdouble-data');
const HOST = process.env.GROWDOUBLE_HOST || (process.env.TERMUX_VERSION || /com\.termux/.test(process.env.PREFIX || '') ? 'termux' : 'computer'); /* where it is running, so the screens can give the right advice */
const DAY = 864e5, ABOUT = JSON.parse(fs.readFileSync(path.join(__dirname, 'about.json'), 'utf8')), VERSION = ABOUT.version; /* the one place the version number lives */
const move = require('./lib/move');
fs.mkdirSync(DATA, {recursive: true, mode: 0o700});
/* a move from Termux that finished while this copy was stopped is swapped in before anything is read */
const moved = move.applyIfReady(DATA); if (moved) console.log(`Moved in ${moved.files} files from GrowDouble in Termux. What was here before is in a before-move folder.`);
fs.mkdirSync(path.join(DATA, 'photos'), {recursive: true, mode: 0o700});
fs.mkdirSync(path.join(DATA, 'backups'), {recursive: true});

/* ───────── small helpers ───────── */
const pad = n => String(n).padStart(2, '0');
const dayOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stampOf = d => `${dayOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const uid = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
const log = (...a) => console.log(stampOf(new Date()).replace('T', ' '), ...a);
const readJson = (f, fallback) => {
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  return JSON.parse(s);
};
/* write beside the file, then swap it in, so a power cut can't leave half a file */
const writeJson = (f, v) => { const t = f + '.tmp', h = fs.openSync(t, 'w', 0o600); try { fs.writeSync(h, JSON.stringify(v, null, 1)); fs.fsyncSync(h); } finally { fs.closeSync(h); } fs.renameSync(t, f); };

/* ───────── records: plants, care, settings, and what the cameras add ───────── */
const F = {docs: path.join(DATA, 'records.json'), cams: path.join(DATA, 'cameras.json'), conf: path.join(DATA, 'settings.json')};
let docs;
try { docs = readJson(F.docs, null); }
catch (e) { console.error(`\nYour records file could not be read: ${F.docs}\n${e.message}\nNothing was changed. A recent copy is in ${path.join(DATA, 'backups')}.\n`); process.exit(3); }
if (!docs) writeJson(F.docs, docs = {});
const streams = new Set();
const tell = (p, v) => { const s = `data: ${JSON.stringify({p, v: v === undefined ? null : v})}\n\n`; for (const r of streams) r.write(s); };
const saveDocs = () => writeJson(F.docs, docs);
const setDoc = (p, v, quiet) => { if (v == null) delete docs[p]; else { if (JSON.stringify(docs[p]) === JSON.stringify(v)) return; docs[p] = v; } if (!quiet) saveDocs(); tell(p, v); };

const conf = Object.assign({interval: 60, keepDays: 60, lan: false, pass: null, drive: {on: false, remote: ''}, tunnel: {on: false, host: ''}}, readJson(F.conf, {}));
/* away from home: a tunnel app on this phone (Tailscale Funnel, Cloudflare Tunnel and the like) forwards to its own port, open to this
   phone only. Everything that comes in on that port came from the internet, whatever address it shows, so it always needs the passcode
   and is never treated as the phone itself. */
/* the app uses 8791 and 8792; the Termux version (8790) takes 8793, so both can still run on one phone */
const TUNNEL_PORT = +process.env.GROWDOUBLE_TUNNEL_PORT || (PORT === 8790 ? 8793 : PORT + 1);
const tunnelOn = () => !!(conf.tunnel && conf.tunnel.on && conf.pass);
const cleanHost = h => String(h || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
const saveConf = () => writeJson(F.conf, conf);

/* the garden: which grow areas there are, and every growing system in them with its number of sites */
let garden, SITES, PLACES, WORDS, HOMES;
function regarden() {
  garden = Garden.normalize(docs['settings/garden']); const l = Garden.systems(garden), by = f => Object.fromEntries(l.map(s => [s.id, f(s)]));
  SITES = by(s => s.sites.length); PLACES = by(s => s.place); WORDS = by(s => s.word);
  /* where each system's air is measured: its chamber if the cabinet has more than one, otherwise its area */
  const area = Object.fromEntries(garden.areas.map(a => [a.id, a])); HOMES = by(s => { const a = area[s.unit]; return a.kind === 'cabinet' && a.chambers.length > 1 ? a.id + '/' + a.chambers[s.lvl].id : a.id; });
}
regarden();
let cams = readJson(F.cams, []);
const saveCams = () => writeJson(F.cams, cams);
const camDir = c => path.join(DATA, 'photos', c.id);
const histFile = c => path.join(camDir(c), 'log.jsonl');
const hist = {};
function history(c) {
  if (hist[c.id]) return hist[c.id];
  let t = ''; try { t = fs.readFileSync(histFile(c), 'utf8'); } catch { /* no photos yet */ }
  return hist[c.id] = t.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
const addHistory = (c, r) => { const h = history(c); h.push(r); fs.mkdirSync(camDir(c), {recursive: true}); fs.appendFileSync(histFile(c), JSON.stringify(r) + '\n'); };
/* when this camera's next photo is due: the next turn that falls while its lights are on */
function nextFor(c) {
  if (/^rtsp/i.test(c.url) && !c.user) return null;
  const ms = Math.max(5, +conf.interval || 60) * 6e4;
  for (let t = next, k = 0; t && k < 600; t += ms, k++) if (on(c, new Date(t))) return stampOf(new Date(t));
  return null;
}
/* ───────── Google Drive ───────── */
const up = {busy: '', fail: {}, wait: 0};
const photosOf = c => history(c).filter(r => r.file).map(r => r.file);
const waiting = c => { const m = drive.sent(camDir(c)); return photosOf(c).filter(f => !m.has(f) && fs.existsSync(path.join(camDir(c), f))); };
function driveState(c) {
  const m = drive.sent(camDir(c)), all = photosOf(c), done = all.filter(f => m.has(f)), at = done.length ? m.get(done[done.length - 1]) : null;
  if (!conf.drive.on) return {state: 'off', done: done.length};
  const n = waiting(c).length, s = {done: done.length, n, at};
  if (up.busy === c.id) return {state: 'busy', ...s}; if (up.fail[c.id] && n) return {state: 'fail', note: up.fail[c.id], ...s};
  return {state: n ? 'wait' : all.length ? 'ok' : 'none', ...s};
}
let pushing = false;
async function pushAll() {
  if (pushing || !conf.drive.on || !conf.drive.remote) return; pushing = true;
  try {
    for (const c of [...cams]) {
      while (conf.drive.on && cams.includes(c)) {
        const todo = waiting(c); if (!todo.length) break;
        up.busy = c.id; publish(c);
        const r = await drive.send(conf.drive.remote, c.name, camDir(c), todo, () => stampOf(new Date()), conf.drive.folder || drive.FOLDER);
        up.busy = ''; if (!r.ok) { up.fail[c.id] = r.note; log(`${c.name}: Google Drive. ${r.note}${r.log ? '\n' + r.log : ''}`); publish(c); break; }
        delete up.fail[c.id]; if (r.n) log(`${c.name}: ${r.n} photo${r.n === 1 ? '' : 's'} confirmed on Google Drive`); publish(c); if (!r.n) break;
      }
    }
  } catch (e) { log('Google Drive had a problem:', e.message); } finally { up.busy = ''; pushing = false; }
}
/* what the tracker page may know about a camera: never its address or login */
const placeOf = c => { if (SITES[c.place]) return c.place; const n = {}; for (const z of c.zones) n[z.res] = (n[z.res] || 0) + 1; const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (top) return top;
  const t = c.name.toLowerCase(); return Object.keys(PLACES).find(k => t.includes(PLACES[k].toLowerCase())) || ''; };
function publish(c) {
  const h = history(c), ok = h.filter(r => r.status === 'ok').pop() || null, last = h[h.length - 1] || null;
  setDoc('cams/' + c.id, {name: c.name, place: placeOf(c), on: c.on, off: c.off, auto: !!c.auto, ready: !!(c.user || !/^rtsp/i.test(c.url)), boxes: c.zones.length, zones: c.zones.map(z => ({id: z.id, res: z.res, n: z.n, x: z.x, y: z.y, w: z.w, h: z.h, marks: (z.marks || []).length})),
    next: nextFor(c), drive: driveState(c),
    ok: ok && {ts: ok.ts, file: ok.file, zones: ok.zones}, last: last && {ts: last.ts, status: last.status, note: last.note || ''}});
}

/* ───────── photos and readings ───────── */
const plantIn = (res, n) => { const e = Object.entries(docs).find(([k, p]) => k.startsWith('plants/') && p.status === 'active' && p.res === res && p.site === n); return e ? [e[0].slice(7), e[1]] : null; };
const heightOf = p => { const h = (p.log || []).filter(e => e.k === 'grow' && +e.ht > 0).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).pop(); return h ? +h.ht : 0; };
const round = v => Math.round(v * 2) / 2;
const median = a => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const on = (c, d) => { const t = `${pad(d.getHours())}:${pad(d.getMinutes())}`; return c.on === c.off || (c.on < c.off ? t >= c.on && t < c.off : t >= c.on || t < c.off); };

/* the whole photo's leaf colour, for the chart and for cameras with no boxes */
const wholePhoto = (c, img) => analyze(cam.crop(img, {x: 0, y: 0, w: 1, h: 1}), {purple: Object.entries(docs).some(([k, p]) => k.startsWith('plants/') && p.status === 'active' && isPurple(p) && c.zones.some(z => z.res === p.res && (!z.n || z.n === p.site)))}).m;
/* photos taken before version 1.4 have no whole-photo reading, so work it out once, quietly */
async function catchUp() {
  for (const c of [...cams]) {
    let n = 0;
    for (const r of [...history(c)]) { if (r.status !== 'ok' || r.all || !r.file) continue; const f = path.join(camDir(c), r.file); if (!fs.existsSync(f)) continue; try { r.all = wholePhoto(c, await cam.pixels(f)); n++; } catch { r.all = {no_plant: true}; } await new Promise(k => setTimeout(k, 150)); }
    if (n && cams.includes(c)) { const t = histFile(c) + '.tmp'; fs.writeFileSync(t, history(c).map(r => JSON.stringify(r) + '\n').join('')); fs.renameSync(t, histFile(c)); log(`${c.name}: color history worked out for ${n} earlier photos`); }
  }
}
async function readPhoto(c, file) {
  const img = await cam.pixels(file), whole = wholePhoto(c, img), zones = [];
  for (const z of c.zones) {
    const there = z.n ? plantIn(z.res, z.n) : null, kinds = z.n ? (there ? [there[1]] : []) : Object.entries(docs).filter(([k, p]) => k.startsWith('plants/') && p.status === 'active' && p.res === z.res).map(e => e[1]);
    const a = analyze(cam.crop(img, z), {purple: kinds.some(isPurple)}), m = a.m; m.pink = whole.pink;
    const r = {id: z.id, res: z.res, n: z.n, plant: there ? there[0] : null, m};
    if (a.top != null) {
      r.top = +(z.y + a.top * z.h).toFixed(4);
      if (z.n && (z.marks || []).length > 1) { if (a.touches) r.cut = true; else { const v = inches(z.marks, r.top); if (v == null) r.cut = true; else r.ht = v; } }
    }
    zones.push(r);
  }
  return {whole, zones};
}

let queue = Promise.resolve();
const taking = new Set();
function take(c, forced) {
  if (taking.has(c.id)) return queue;
  taking.add(c.id);
  return queue = queue.then(() => takeNow(c, forced)).catch(e => log('Unexpected problem:', e.message)).finally(() => taking.delete(c.id));
}
async function takeNow(c, forced) {
  const now = new Date(), ts = stampOf(now);
  if (!cams.includes(c)) return;
  if (!forced && (!on(c, now) || (/^rtsp/i.test(c.url) && !c.user))) return;
  const rec = {ts, status: 'ok'}, day = path.join(camDir(c), dayOf(now)), stem = ts.slice(11).replace(/:/g, '');
  try {
    fs.mkdirSync(day, {recursive: true});
    try { const s = fs.statfsSync(DATA); if (s.bavail * s.bsize < 300e6) throw Object.assign(new Error('This phone has under 300 MB free, so photos are paused. Free some space or keep hourly photos for fewer days.'), {full: 1}); } catch (e) { if (e.full) throw e; }
    const full = path.join(day, stem + '.jpg');
    const lately = history(c).slice(-4), again = await cam.grab(c, full, path.join(day, stem + '_t.jpg'), lately.length === 4 && lately.every(r => r.damaged)); if (again) { rec.retakes = again; log(`${c.name}: damaged picture, taken again`); }
    rec.file = `${dayOf(now)}/${stem}.jpg`;
    const {whole, zones} = await readPhoto(c, full);
    if (whole.brightness < 40) { rec.status = 'skipped'; rec.note = 'Too dark. The lights were probably off.'; }
    else if (whole.saturation < 12) { rec.status = 'skipped'; rec.note = 'Black-and-white picture. Turn night vision off in the camera’s app for color readings.'; }
    else { rec.zones = zones; rec.all = whole; rec.pink = whole.pink || undefined; }
    if (rec.status === 'skipped' && !forced) { for (const f of [full, path.join(day, stem + '_t.jpg')]) fs.rmSync(f, {force: true}); delete rec.file; }
  } catch (e) { rec.status = 'error'; rec.note = cam.redact(e.message, c); if (e.damaged) rec.damaged = true; if (e.log) rec.log = e.log; delete rec.file; }
  log(`${c.name}: ${rec.status === 'ok' ? 'photo saved' : rec.note}`);
  if (!cams.includes(c)) return;
  addHistory(c, rec);
  if (rec.status === 'ok') learn(c, rec, now);
  publish(c); if (rec.file) pushAll();
}

/* turn a photo's readings into updates for the plants */
const sharedBy = (c, z) => Object.keys(docs).filter(k => k.startsWith('plants/') && docs[k].status === 'active' && docs[k].res === z.res && !c.zones.some(q => q.res === z.res && q.n === docs[k].site)).map(k => k.slice(7));
/* a camera named "top view", "overhead" and so on looks down, so the lower and upper thirds of its photo say nothing about height on the plant */
const fromTop = c => /\b(top|above|overhead|down|bird)/i.test(c.name), THIRDS = /^(Lower leaves|New growth)/;
/* each plant's latest reading from every camera that has a box for it. One camera is the main one: it sets the 3D model's
   colours and the height. A camera with height marks comes first, then one that looks from the side. */
function refresh() {
  const all = {};
  for (const c of cams) {
    const h = history(c).filter(r => r.status === 'ok' && r.zones).slice(-24 * 12), rec = h[h.length - 1]; if (!rec) continue;
    for (const box of c.zones) {
      const z = rec.zones.find(q => q.id === box.id); if (!z) continue;
      const past = h.flatMap(r => r.zones.filter(q => q.id === z.id).map(q => ({t: +new Date(r.ts), ...q}))), ec = ((docs['care/' + z.res] || {}).log || []).filter(e => +e.ec).sort((a, b) => a.d < b.d ? -1 : 1).pop();
      for (const id of box.n ? (z.plant ? [z.plant] : []) : sharedBy(c, box)) {
        const p = docs['plants/' + id]; if (!p || p.status !== 'active' || p.res !== box.res || (box.n && p.site !== box.n)) continue;
        const a = advice(p, past.filter(q => box.n ? q.plant === id : true), +new Date(rec.ts), ec && ec.ec), top = fromTop(c), bad = z.m.no_plant || z.m.pink, m = bad ? null : {...z.m};
        if (m && top) for (const k of ['yellow', 'brown']) for (const t of ['top', 'middle', 'bottom']) m[`${t}_${k}_pct`] = m[k + '_pct'];
        (all[id] = all[id] || []).push({rank: (bad ? 0 : 8) + ((box.marks || []).length > 1 ? 4 : 0) + (top ? 0 : 2) + (box.n ? 1 : 0), cam: c.id, camName: c.name, zone: z.id, shared: !box.n, ts: rec.ts, file: rec.file, m, pink: !!z.m.pink, ht: z.ht ?? null, cut: !!z.cut, top: z.top ?? null, ready: a.ready, have: a.have, warn: top ? a.warn.filter(w => !THIRDS.test(w.t)) : a.warn});
      }
    }
  }
  for (const k of Object.keys(docs)) if (k.startsWith('cam/') && !all[k.slice(4)]) setDoc(k, null, true);
  for (const [id, l] of Object.entries(all)) {
    const best = l.reduce((a, v) => v.rank > a.rank ? v : a), warn = [...best.warn]; for (const v of l) for (const w of v.shared && !best.shared ? [] : v.warn) if (!warn.some(q => q.t === w.t)) warn.push(w);
    setDoc('cam/' + id, {...best, warn, ready: l.some(v => v.ready), views: l.map(({cam, camName, zone, shared, ts, file, m, pink, ht, cut}) => ({cam, camName, zone, shared, ts, file, m, pink, ht, cut}))}, true);
  }
}
function learn(c, rec, now) {
  refresh();
  const today = dayOf(now), h = history(c).filter(r => r.status === 'ok' && r.zones).slice(-24 * 12);
  for (const z of rec.zones) {
    const past = h.flatMap(r => r.zones.filter(q => q.id === z.id).map(q => ({t: +new Date(r.ts), ...q})));
    const last3 = past.slice(-3), key = `${z.res}-${z.n}`;
    /* a box round a whole reservoir gives every plant in it the same colour reading */
    const who = z.n ? (z.plant ? [z.plant] : []) : sharedBy(c, z);
    for (const id of who) {
      const p = docs['plants/' + id]; if (!p) continue;
      const mine = past.filter(q => z.n ? q.plant === id : true), chief = (docs['cam/' + id] || {}).cam === c.id;
      if (!z.n) continue;
      /* height: the middle value of up to 5 readings from the last day */
      const hts = mine.filter(q => q.ht > 0 && q.t > +now - DAY).slice(-5).map(q => q.ht), sid = 'suggest/h-' + id;
      /* with two cameras on one plant, heights come only from its main camera, so they can't disagree */
      if (chief && hts.length >= 2) {
        const v = round(median(hts)), was = heightOf(p), s = docs[sid], step = Math.max(.5, was * .03);
        if (Math.abs(v - was) < step || p.log.some(e => e.k === 'grow' && e.d === today && +e.ht > 0 && e.by !== 'cam')) { /* a height you typed today wins */ if (s) setDoc(sid, null, true); }
        else if (c.auto) {
          const q = JSON.parse(JSON.stringify(p)), old = q.log.find(e => e.k === 'grow' && e.d === today && e.by === 'cam');
          if (old) old.ht = v; else q.log.push({id: uid(), k: 'grow', d: today, ht: v, text: 'Measured by camera', by: 'cam'});
          setDoc('plants/' + id, q, true); if (s) setDoc(sid, null, true);
        } else if (!s || s.status === 'open' || Math.abs(v - s.ht) >= step) setDoc(sid, {kind: 'height', plant: id, ht: v, was, d: today, cam: c.id, file: rec.file, status: 'open'}, true);
      }
      const eid = 'suggest/e-' + id, gone = last3.length === 3 && last3.every(q => q.plant === id && (q.m.no_plant || q.m.plant_area_pct < .4)) && mine.some(q => q.m.plant_area_pct > 2);
      if (chief && gone && !docs[eid]) setDoc(eid, {kind: 'empty', plant: id, d: today, cam: c.id, file: rec.file, status: 'open'}, true);
      if (!gone && docs[eid] && !z.m.no_plant) setDoc(eid, null, true);
    }
    const nid = 'suggest/n-' + key;
    if (z.n && !z.plant) { if (!docs[nid] && last3.length === 3 && last3.every(q => !q.plant && q.m.plant_area_pct > 3 && !q.m.pink)) setDoc(nid, {kind: 'new', res: z.res, n: z.n, d: today, cam: c.id, file: rec.file, status: 'open'}, true); }
    else if (docs[nid]) setDoc(nid, null, true);
  }
  /* tidy up readings and suggestions for plants that have left */
  for (const k of Object.keys(docs)) { const m = /^(?:cam\/|suggest\/[he]-)(.+)$/.exec(k); if (m && (!docs['plants/' + m[1]] || docs['plants/' + m[1]].status !== 'active')) setDoc(k, null, true); }
  saveDocs();
}

/* delete one photo along with its readings, then work from the photo before it */
function dropPhoto(c, file) {
  const h = history(c), i = h.findIndex(r => r.file === file); if (i < 0) throw new Bad('That photo isn’t on this phone any more.', 404);
  const t = histFile(c) + '.tmp', left = h.filter((_, k) => k !== i);
  fs.writeFileSync(t, left.map(r => JSON.stringify(r) + '\n').join('')); fs.renameSync(t, histFile(c)); hist[c.id] = left;
  for (const f of [file, file.replace('.jpg', '_t.jpg')]) fs.rmSync(path.join(camDir(c), f), {force: true});
  let used = false;
  for (const k of Object.keys(docs)) {
    if (k.startsWith('cam/') && (docs[k].views || [docs[k]]).some(v => v.cam === c.id && v.file === file)) used = true;
    if (k.startsWith('suggest/') && docs[k].cam === c.id && docs[k].file === file) { used = true; if (docs[k].status === 'open') setDoc(k, null, true); }
  }
  const last = left.filter(r => r.status === 'ok' && r.zones).pop();
  if (used && last) learn(c, last, new Date(last.ts)); else { refresh(); saveDocs(); }
  publish(c);
}

/* the daily backup also goes to Google Drive, when it's connected, and to the phone's Downloads in the Android app
   (the app copies it there: see ServerService). conf.backup: {drive, downloads, last: {day, drive}} */
function backups() { const b = path.join(DATA, 'backups'); return (fs.existsSync(b) ? fs.readdirSync(b) : []).filter(f => /^records-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().reverse().map(f => ({name: f, day: f.slice(8, 18), size: fs.statSync(path.join(b, f)).size})); }
function backupFlags() { const B = conf.backup = Object.assign({drive: true, downloads: true}, conf.backup || {}); const flag = path.join(DATA, 'backups', '.to-downloads'); try { if (HOST === 'apk' && B.downloads) fs.writeFileSync(flag, '1'); else fs.rmSync(flag, {force: true}); } catch { /* no backups folder yet */ } return B; }
async function backedUp(file, day) {
  const B = backupFlags(); B.last = {day, drive: ''}; 
  if (conf.drive.on && B.drive && conf.drive.remote) { const r = await drive.backup(conf.drive.remote, file, conf.drive.folder || drive.FOLDER); B.last.drive = r.ok ? 'ok' : r.note; if (!r.ok) log('Backup to Google Drive:', r.note); }
  saveConf();
}
/* one tidy a day: back up the records, and thin old photos to one a day (the readings are all kept) */
let tidied = '';
function tidy(now) {
  const today = dayOf(now); if (tidied === today) return; tidied = today;
  try {
    const b = path.join(DATA, 'backups'), file = path.join(b, `records-${today}.json`); writeJson(file, docs);
    for (const f of fs.readdirSync(b).filter(f => /^records-.*\.json$/.test(f)).sort().slice(0, -14)) fs.rmSync(path.join(b, f));
    backedUp(file, today);
    const cut = dayOf(new Date(+now - conf.keepDays * DAY));
    for (const c of cams) for (const d of fs.existsSync(camDir(c)) ? fs.readdirSync(camDir(c)) : []) {
      if (!/^\d{4}-\d\d-\d\d$/.test(d) || d >= cut) continue;
      const dir = path.join(camDir(c), d), s = fs.readdirSync(dir).filter(f => /^\d{6}\.jpg$/.test(f)); if (s.length < 2) continue;
      const mid = s.reduce((a, f) => Math.abs(+f.slice(0, 6) - 120000) < Math.abs(+a.slice(0, 6) - 120000) ? f : a);
      for (const f of s) if (f !== mid) { fs.rmSync(path.join(dir, f), {force: true}); fs.rmSync(path.join(dir, f.replace('.jpg', '_t.jpg')), {force: true}); }
    }
  } catch (e) { log('Daily tidy had a problem:', e.message); }
}
let next = 0;
const plan = () => { const ms = Math.max(5, +conf.interval || 60) * 6e4, shift = new Date().getTimezoneOffset() * 6e4; next = Math.ceil((Date.now() + 1000 - shift) / ms) * ms + shift; };
/* checks the clock every 20 seconds, so a phone that dozed catches up as soon as it wakes */
setInterval(() => { const now = new Date(); tidy(now); if (Date.now() >= next) { plan(); for (const c of [...cams]) take(c, false); cams.forEach(publish); } if (conf.drive.on && ++up.wait >= 15) { up.wait = 0; pushAll(); } /* anything that didn't upload is tried again every 5 minutes */ }, 20000);

/* ───────── timelapses ───────── */
const LAPSES = path.join(DATA, 'timelapses'), LIST = path.join(LAPSES, 'timelapses.json');
const lapses = () => { try { return readJson(LIST, []).filter(t => fs.existsSync(path.join(LAPSES, t.file))); } catch { return []; } };
function startLapse(c, b) {
  if ((lapse.status() || {}).state === 'working') throw new Bad('A timelapse is already being made. Wait for it to finish, or stop it.');
  const days = [1, 3, 7, 30, 0].includes(+b.range) ? +b.range : 7, now = new Date(), from = days ? stampOf(new Date(+now - days * DAY)) : '';
  const rows = history(c).filter(r => r.status === 'ok' && r.file && r.ts >= from && fs.existsSync(path.join(camDir(c), r.file))), pick = b.pick === 'day' ? 'day' : 'all';
  if ((pick === 'day' ? lapse.daily(rows) : rows).length < 2) throw new Bad('There need to be at least 2 photos in that range.');
  try { const s = fs.statfsSync(DATA); if (s.bavail * s.bsize < 300e6) throw new Bad('This phone has under 300 MB free. Free some space first.'); } catch (e) { if (e instanceof Bad) throw e; }
  fs.mkdirSync(LAPSES, {recursive: true}); for (const f of fs.readdirSync(LAPSES)) if (f.endsWith('.part')) fs.rmSync(path.join(LAPSES, f), {force: true});
  const all = Object.entries(docs).filter(([k, p]) => k.startsWith('plants/') && p.status === 'active').map(e => e[1]), purple = z => all.some(p => p.res === z.res && (!z.n || p.site === z.n) && isPurple(p));
  const ts = stampOf(now);
  lapse.make({cam: c.id, dir: camDir(c), rows, zones: c.zones, isPurple: purple, pick, show: ['map', 'side'].includes(b.show) ? b.show : 'photo', fmt: b.fmt === 'gif' ? 'gif' : 'mp4', fps: [4, 8, 15, 24].includes(+b.fps) ? +b.fps : 8, out: LAPSES, ts, stamp: ts.replace(/[-:]/g, '').replace('T', '-')},
    item => { writeJson(LIST, [...lapses(), item]); log(`${c.name}: timelapse made from ${item.n} photos`); });
}
/* phones ask for a video in pieces, so answer with just the piece they want */
function sendLapse(req, res, f, save) {
  let size; try { size = fs.statSync(f).size; } catch { throw new Bad('That timelapse isn’t on this phone any more.', 404); }
  const h = {'content-type': f.endsWith('.gif') ? 'image/gif' : 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400'}; if (save) h['content-disposition'] = `attachment; filename="${save}"`;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); let a = 0, z = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) z = Math.min(z, +m[2]); } else a = Math.max(0, size - +m[2]); if (a > z) { res.writeHead(416, {'content-range': `bytes */${size}`}); return res.end(); } h['content-range'] = `bytes ${a}-${z}/${size}`; }
  h['content-length'] = z - a + 1; res.writeHead(h['content-range'] ? 206 : 200, h); const s = fs.createReadStream(f, {start: a, end: z}); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
}

/* ───────── web server ───────── */
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml'};
const PAGES = {'/': 'index.html', '/cameras': 'cameras.html', '/shim.js': 'shim.js', '/cameras.js': 'cameras.js', '/charts.js': 'charts.js', '/photos.js': 'photos.js', '/flora3d.js': 'flora3d.js', '/manifest.json': 'manifest.json', '/icon.svg': 'icon.svg', '/about.json': '../about.json', '/vendor/three.min.js': 'vendor/three.min.js', '/vendor/OrbitControls.js': 'vendor/OrbitControls.js', '/vendor/archivo.woff2': 'vendor/archivo.woff2', '/vendor/monoton.woff2': 'vendor/monoton.woff2'};
const local = a => /^(::1|127\.|::ffff:127\.)/.test(a || '');
/* the phone itself: its own address, and not through the tunnel */
const onPhone = req => !req.tunnel && local(req.socket.remoteAddress);
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString('hex');
const good = new Set(); let misses = [];
function allowed(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (req.tunnel) { if (!tunnelOn()) return 0; if (conf.tunnel.host && host !== conf.tunnel.host && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) return 0; }
  else {
    if (local(req.socket.remoteAddress)) return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) ? 1 : 0;
    if (!conf.lan || !conf.pass) return 0;
    if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return 0; /* only the phone's own number, so other websites can't reach in */
  }
  const a = req.headers.authorization || ''; if (!a.startsWith('Basic ')) return -1;
  const k = crypto.createHash('sha256').update(a + conf.pass.salt).digest('hex'); if (good.has(k)) return 1;
  misses = misses.filter(t => t > Date.now() - 6e5); if (misses.length >= 20) return -1;
  const p = Buffer.from(a.slice(6), 'base64').toString('utf8').replace(/^[^:]*:/, '');
  if (crypto.timingSafeEqual(Buffer.from(hash(p, conf.pass.salt)), Buffer.from(conf.pass.hash))) { good.add(k); return 1; }
  misses.push(Date.now()); return -1;
}
const body = (req, most = 5e5) => new Promise((ok, no) => { let n = 0; const b = []; req.on('data', d => { n += d.length; if (n > most) { no(new Bad('That is too large to save.')); req.destroy(); } else b.push(d); }); req.on('end', () => { try { ok(b.length ? JSON.parse(Buffer.concat(b).toString('utf8')) : {}); } catch { no(new Bad('That could not be read.')); } }); req.on('error', no); });
class Bad extends Error { constructor(m, code = 400) { super(m); this.code = code; } }
const send = (res, v, code = 200) => { const s = JSON.stringify(v); res.writeHead(code, {'content-type': 'application/json', 'cache-control': 'no-store'}); res.end(s); };
const sendFile = (res, f, cache) => fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, {'content-type': TYPES[path.extname(f)] || (f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream'), 'cache-control': cache}); res.end(d); });
const DOC = /^(plants|care|settings|suggest)\/[\w-]{1,64}$/;
const frac = (v, lo = 0, hi = 1) => { v = +v; if (!Number.isFinite(v)) throw new Bad('A box position is missing.'); return +Math.max(lo, Math.min(hi, v)).toFixed(4); };
const time = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : '00:00';
/* what a camera page needs. The address and login are sent only when Settings is opened, and the password never is. */
const brief = c => ({id: c.id, name: c.name, place: placeOf(c), on: c.on, off: c.off, ready: !!(c.user || !/^rtsp/i.test(c.url)), zones: c.zones});
const show = c => ({id: c.id, name: c.name, url: c.url, user: c.user, hasPass: !!c.pass, place: c.place || '', on: c.on, off: c.off, auto: !!c.auto, zones: c.zones});

function edit(c, b) {
  if ('name' in b) { c.name = String(b.name).trim().slice(0, 40) || 'Camera'; }
  if ('url' in b) {
    let u = String(b.url).trim(); const m = /^([a-z]+:\/\/)([^:@/]*):?([^@/]*)@(.+)$/i.exec(u);
    if (m) { u = m[1] + m[4]; b.user = b.user || decodeURIComponent(m[2]); b.pass = b.pass || decodeURIComponent(m[3]); }
    if (!/^(rtsps?|https?):\/\/[^\s]+$/i.test(u)) throw new Bad('The address should start with rtsp://, rtsps:// or http://');
    c.url = u;
  }
  if ('user' in b) c.user = String(b.user).trim();
  if (b.pass) c.pass = String(b.pass);
  const lit0 = c.on && c.off ? {on: c.on, off: c.off} : null;
  if ('on' in b) c.on = time(b.on); if ('off' in b) c.off = time(b.off);
  if (lit0 && c.id && c.on && c.off) try { track.lights(c, lit0, {on: c.on, off: c.off}, camSpaces(c), Date.now()); } catch (e) { log('Couldn’t note the light change:', e.message); }
  if ('auto' in b) c.auto = !!b.auto;
  if ('place' in b) c.place = SITES[b.place] ? b.place : '';
  if ('zones' in b) {
    if (!Array.isArray(b.zones) || b.zones.length > 64) throw new Bad('Too many boxes.');
    const seen = new Set();
    c.zones = b.zones.map(z => {
      const n = Math.round(+z.n) || 0; if (!SITES[z.res] || n < 0 || n > SITES[z.res]) throw new Bad('Choose a cup or pot for that box.');
      const k = z.res + n; if (seen.has(k)) throw new Bad('That spot already has a box on this camera.'); seen.add(k);
      const x = frac(z.x, 0, .98), y = frac(z.y, 0, .98);
      return {id: /^[\w-]{1,40}$/.test(z.id || '') ? z.id : uid(), res: z.res, n, x, y, w: frac(z.w, .02, 1 - x), h: frac(z.h, .02, 1 - y), marks: (Array.isArray(z.marks) ? z.marks : []).slice(0, 24).map(k => ({y: frac(k.y), in: Math.max(0, Math.min(200, +k.in || 0))}))};
    });
  }
}

/* ───────── hygrometers. The Android app hears them over Bluetooth and sends a reading about once a minute.
   Anything else on this phone or (with the passcode) on the Wi-Fi can send them the same way. ───────── */
const SENS = path.join(DATA, 'sensors'); fs.mkdirSync(SENS, {recursive: true, mode: 0o700});
conf.sensors = conf.sensors && typeof conf.sensors === 'object' ? conf.sensors : {};
const sid = s => String(s || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 12);
const macOf = id => id.match(/../g).join(':');
const vpdOf = (t, h) => Math.round(0.61078 * Math.pow(10, 7.5 * t / (237.3 + t)) * (1 - h / 100) * 100) / 100;
const fin = (v, lo, hi) => { if (v === null || v === undefined || v === '') return null; v = +v; return Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 10) / 10 : null; };
const lastSaved = {};
function sensorDoc(id) {
  const c = conf.sensors[id] || {}, l = (docs['sensor/' + id] || {}).last || null;
  return {id, mac: macOf(id), name: c.name || 'Hygrometer ' + id.slice(-4), main: c.main || '', ext: c.ext || '', fix: c.fix || {t: 0, h: 0, t2: 0, h2: 0}, last: l};
}
function hear(b) {
  const id = sid(b.id), t = fin(b.t, -40, 85), h = fin(b.h, 0, 100); if (id.length !== 12) throw new Bad('That reading has no device address.');
  if (t === null || h === null) throw new Bad('That reading is out of range.');
  /* a correction set in Setup, from checking it next to another hygrometer */
  const fx = (conf.sensors[id] || {}).fix || {}, adj = (v, d, lo, hi) => v === null ? null : Math.round(Math.max(lo, Math.min(hi, v + (+d || 0))) * 10) / 10;
  const T1 = adj(t, fx.t, -40, 85), H1 = adj(h, fx.h, 0, 100), t2 = adj(fin(b.t2, -40, 85), fx.t2, -40, 85), h2 = adj(fin(b.h2, 0, 100), fx.h2, 0, 100), r = {at: Date.now(), t: T1, h: H1, vpd: vpdOf(T1, H1)};
  if (t2 !== null && h2 !== null) Object.assign(r, {t2, h2, vpd2: vpdOf(t2, h2)});
  const rssi = fin(b.rssi, -130, 20), mv = fin(b.mv, 0, 10000); if (rssi !== null) r.rssi = rssi; if (mv !== null) r.mv = mv;
  if (!conf.sensors[id]) { conf.sensors[id] = {}; saveConf(); }
  /* one line a minute is plenty, even if two copies of the app both pass the same reading on */
  if (!(r.at - (lastSaved[id] || 0) < 50e3)) { lastSaved[id] = r.at; const d = path.join(SENS, id); fs.mkdirSync(d, {recursive: true}); fs.appendFileSync(path.join(d, dayOf(new Date(r.at)) + '.jsonl'), JSON.stringify(r) + '\n'); }
  const doc = {...sensorDoc(id), last: r}; docs['sensor/' + id] = doc; tell('sensor/' + id, doc); return {ok: 1};
}
/* after a restart, show each hygrometer with its last saved reading straight away */
for (const id of Object.keys(conf.sensors)) {
  let last = null; try { const f = fs.readdirSync(path.join(SENS, id)).filter(n => n.endsWith('.jsonl')).sort().pop(); if (f) { const l = fs.readFileSync(path.join(SENS, id, f), 'utf8').trim().split('\n').pop(); last = JSON.parse(l); } } catch { /* nothing saved yet */ }
  docs['sensor/' + id] = {...sensorDoc(id), last};
}
/* readings for a chart, averaged into at most 360 points */
function climate(id, days) {
  const end = Date.now(), start = end - days * DAY, out = [];
  for (let t = start - DAY; t <= end + DAY; t += DAY) { let s = ''; try { s = fs.readFileSync(path.join(SENS, id, dayOf(new Date(t)) + '.jsonl'), 'utf8'); } catch { continue; }
    for (const l of s.split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (r.at >= start && r.at <= end) out.push(r); } catch { /* a half-written line */ } } }
  out.sort((a, b) => a.at - b.at); const step = (end - start) / 360, keys = ['t', 'h', 'vpd', 't2', 'h2', 'vpd2'], pts = [];
  for (let i = 0, j = 0; i < 360; i++) { const b = out.filter((r, k) => k >= j && r.at < start + (i + 1) * step); j += b.length; if (!b.length) continue;
    const p = {at: Math.round(b.reduce((n, r) => n + r.at, 0) / b.length)}; for (const k of keys) { const v = b.filter(r => r[k] != null); if (v.length) p[k] = Math.round(v.reduce((n, r) => n + r[k], 0) / v.length * 100) / 100; } pts.push(p); }
  return pts;
}

/* ───────── notifications through ntfy (lib/notify.js) ───────── */
const pick = pre => Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith(pre + '/')).map(([k, v]) => [k.slice(pre.length + 1), v]));
/* light times of a place, from the camera that watches it */
const lightsOf = key => { try { const I = require('./lib/alerts.js').spaceInfo(garden, Object.values(pick('plants')).filter(p => p.status === 'active'), cams.map(c => ({id: c.id, name: c.name, on: c.on, off: c.off, zones: c.zones})), key); return I && I.lights; } catch { return null; } };
const ntfyState = () => { const sensors = pick('sensor'); return {garden, plantsById: pick('plants'), care: pick('care'), seen: pick('cam'), cams: cams.map(c => ({id: c.id, name: c.name, on: c.on, off: c.off, zones: c.zones})),
    sensors, pts: Object.fromEntries(Object.keys(sensors).map(id => [id, climate(id, 1)])), week: Object.fromEntries(Object.keys(sensors).map(id => [id, climate(id, 7)])), listen: docs['listen/app'] || null}; };
/* the Care tab's memory (lib/track.js): when problems started, back-in-range times, pending marks, setting changes */
const Alerts = require('./lib/alerts.js'), track = require('./lib/track.js')({get: p => docs[p], set: (p, v) => setDoc(p, v)});
/* the readings behind the checks, shared for a minute so the tracker and the notifications don't both read a week of files */
let stateMemo = null;
const checkState = () => { const now = Date.now(); if (!stateMemo || now - stateMemo.at > 60e3) stateMemo = {at: now, v: ntfyState()}; return stateMemo.v; };
/* the places a camera watches, as the climate keys name them */
const camSpaces = c => { const ids = new Set((c.zones || []).map(z => z.res)); if (c.place) ids.add(c.place); const sys = Garden.systems(garden);
  return Garden.spaces(garden).filter(sp => sys.some(r => ids.has(r.id) && r.unit === sp.area.id && (sp.lvl === null || r.lvl === sp.lvl))).map(sp => sp.key); };
const ntfy = require('./lib/notify.js')({
  conf, saveConf, file: path.join(DATA, 'notify.json'), readJson, writeJson, port: PORT, power: () => docs['settings/power'] || null, lightsOf, lan: () => !!(conf.lan && conf.pass), away: () => tunnelOn() && conf.tunnel.host ? conf.tunnel.host : '', debounce: process.env.GROWDOUBLE_NTFY_DEBOUNCE ? +process.env.GROWDOUBLE_NTFY_DEBOUNCE : undefined,
  state: checkState, hold: a => track.hold(a), onSent: (keys, at) => track.sent(keys, at)
});
function careCheck() { try { const now = Date.now(); track.tick(Alerts.list({...checkState(), now}), now, k => ntfy.sentOf(k)); } catch (e) { log('Checking the garden for the Care tab failed:', e.message); } }
setInterval(careCheck, 5 * 6e4).unref(); setTimeout(careCheck, +process.env.GROWDOUBLE_CARE_FIRST || 50e3).unref();
const ntfyOut = () => { const c = ntfy.cfg(); return {...c, token: undefined, hasToken: !!c.token, log: ntfy.log(), lan: !!(conf.lan && conf.pass)}; };

/* take in a changed garden. Plants and camera boxes refer to its systems, so nothing with plants in it can disappear. */
function setGarden(raw) {
  const g = Garden.normalize(raw), l = Object.fromEntries(Garden.systems(g).map(s => [s.id, s]));
  for (const [k, p] of Object.entries(docs)) { if (!k.startsWith('plants/') || p.status !== 'active' || !SITES[p.res] || p.site > SITES[p.res]) continue; const s = l[p.res]; if (!s || p.site > s.sites.length) throw new Bad(`${p.name} is growing in ${PLACES[p.res]}, ${WORDS[p.res]} ${p.site}. Move or finish it first.`); }
  const before = garden; setDoc('settings/garden', g); regarden(); let cut = false;
  try { track.garden(before, garden, Date.now()); } catch (e) { log('Couldn’t note the setting change:', e.message); }
  for (const c of cams) { const n = c.zones.filter(z => SITES[z.res] && z.n <= SITES[z.res]); if (n.length !== c.zones.length) { c.zones = n; cut = true; } if (c.place && !SITES[c.place]) { c.place = ''; cut = true; } }
  for (const k of Object.keys(docs)) if (k.startsWith('suggest/') && docs[k].res && !(docs[k].n <= SITES[docs[k].res])) setDoc(k, null, true);
  if (cut) { try { fs.copyFileSync(F.cams, path.join(DATA, 'backups', `cameras-before-${stampOf(new Date()).replace(/:/g, '')}.json`)); } catch { /* no cameras saved yet */ } saveCams(); } refresh(); cams.forEach(publish); saveDocs(); return g;
}
/* bring in a backup, or a garden file on its own. Records with the same id are replaced, and the old ones are backed up first. */
function restore(b) {
  const d = b && typeof b.docs === 'object' && b.docs; if (!d) throw new Bad('That isn’t a GrowDouble backup file.');
  const keep = Object.entries(d).filter(([k, v]) => DOC.test(k) && !k.startsWith('suggest/') && v && typeof v === 'object' && !Array.isArray(v)), g = d['settings/garden']; if (!keep.length && !g) throw new Bad('There is nothing to bring in from that file.');
  for (const [k, v] of keep) if (k.startsWith('plants/') && (typeof v.name !== 'string' || !Array.isArray(v.log))) throw new Bad('That backup has a plant record that can’t be read.');
  writeJson(path.join(DATA, 'backups', `before-restore-${stampOf(new Date()).replace(/:/g, '')}.json`), {docs});
  for (const [k, v] of keep) setDoc(k, v, true); if (g) { setDoc('settings/garden', Garden.normalize(g), true); regarden(); }
  saveDocs(); refresh(); cams.forEach(publish); saveDocs(); const left = Object.entries(docs).filter(([k, p]) => k.startsWith('plants/') && p.status === 'active' && !(p.site <= SITES[p.res])).length;
  return {plants: keep.filter(([k]) => k.startsWith('plants/')).length, garden: !!g, left};
}

async function api(req, res, u, me) {
  const p = u.pathname, write = req.method !== 'GET';
  if (write && req.headers['x-growdouble'] !== '1') throw new Bad('Not allowed.', 403);
  let m;
  if (p === '/api/docs' && !write) return send(res, docs);
  if (p === '/api/events' && !write) {
    res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no'}); res.write('retry: 3000\n\n');
    streams.add(res); const t = setInterval(() => res.write('event: beat\ndata: ' + Date.now() + '\n\n'), 15000); req.on('close', () => { clearInterval(t); streams.delete(res); }); return;
  }
  if (p === '/api/doc' && write) {
    const k = u.searchParams.get('path') || ''; if (!DOC.test(k) || k === 'settings/garden') throw new Bad('That record can’t be changed here.');
    const moved = k.startsWith('plants/'); /* a plant that changes cups is seen by a different box */
    if (req.method === 'DELETE') { setDoc(k, null); if (moved) { refresh(); saveDocs(); } return send(res, {ok: 1}); }
    const v = await body(req); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Bad('That record is not valid.');
    const was = docs[k]; setDoc(k, v); if (moved && (!was || was.res !== v.res || was.site !== v.site || was.status !== v.status)) { refresh(); saveDocs(); } return send(res, {ok: 1});
  }
  if (p === '/api/garden' && req.method === 'POST') return send(res, setGarden(await body(req)));
  if (p === '/api/track' && req.method === 'POST') {
    const b = await body(req, 4e3); if (!b || typeof b.pid !== 'string') throw new Bad('Which problem?');
    /* just noticed on the page but not yet by a check: check now */
    if (!track.pending(b.pid, !!b.pending, b.note, Date.now()) && !(b.pending && (careCheck(), track.pending(b.pid, true, b.note, Date.now())))) throw new Bad('That problem has already been fixed.');
    return send(res, {ok: 1});
  }
  if (p === '/api/sensor' && req.method === 'POST') return send(res, hear(await body(req, 4e3)));
  if (p === '/api/ntfy' && !write) return send(res, {...ntfyOut(), preview: ntfy.preview()});
  if (p === '/api/ntfy' && req.method === 'POST') {
    const b = await body(req, 4e3), c = ntfy.cfg(), D = ntfy.DEFAULTS;
    if ('server' in b) { const v = String(b.server || '').trim() || D.server; if (!/^https?:\/\/[^\s/]+/i.test(v)) throw new Bad('The server address should start with https://'); c.server = v.replace(/\/+$/, ''); }
    if ('topic' in b) { const v = String(b.topic || '').trim(); if (v && !/^[\w-]{1,64}$/.test(v)) throw new Bad('A topic can only have letters, numbers, - and _, up to 64 of them.'); c.topic = v; }
    if (typeof b.token === 'string' && b.token.trim()) c.token = b.token.trim().slice(0, 200);
    if (b.clearToken) c.token = '';
    if ('on' in b) c.on = !!b.on && !!c.topic;
    if (b.cats && typeof b.cats === 'object') for (const k of Object.keys(D.cats)) if (k in b.cats) c.cats[k] = !!b.cats[k];
    if (b.quiet && typeof b.quiet === 'object') { c.quiet.on = !!b.quiet.on; for (const k of ['from', 'to']) if (/^\d\d:\d\d$/.test(b.quiet[k] || '')) c.quiet[k] = b.quiet[k]; }
    for (const k of ['urgent', 'fixed', 'click']) if (k in b) c[k] = !!b[k];
    if ('repeat' in b) { const v = Math.round(+b.repeat); if (v >= 1 && v <= 168) c.repeat = v; }
    if (b.unit === 'C' || b.unit === 'F') c.unit = b.unit;
    if (b.clickTo === 'gdview' || b.clickTo === 'browser') c.clickTo = b.clickTo;
    if (b.summary && typeof b.summary === 'object') for (const k of ['day', 'week']) { const v = b.summary[k]; if (!v || typeof v !== 'object') continue;
      if ('on' in v) c.summary[k].on = !!v.on; if (/^\d\d:\d\d$/.test(v.at || '')) c.summary[k].at = v.at; if (k === 'week' && /^[0-6]$/.test(String(v.day))) c.summary.week.day = +v.day; }
    conf.ntfy = c; saveConf(); if (b.resend) ntfy.reset(); if (c.on) setTimeout(ntfy.check, 1000);
    return send(res, ntfyOut());
  }
  /* a short summary for GD View's Home Screen widget */
  if (p === '/api/glance' && !write) {
    const A = require('./lib/alerts.js'), S = ntfyState(), act = Object.values(S.plantsById).filter(q => q.status === 'active'), now = Date.now(), F = (conf.ntfy && conf.ntfy.unit) !== 'C';
    const places = A.climKeys(garden, S.sensors).map(key => { const q = A.airAt(S.sensors, key), I = A.spaceInfo(garden, act, S.cams, key); if (!q || !I) return null; const [lo, hi] = I.T.vpd;
      const st = now - q.at > 30 * 6e4 ? 'old' : q.v >= lo && q.v <= hi ? 'good' : q.v < lo - 0.3 || q.v > hi + 0.3 ? 'bad' : 'warn';
      return {name: I.sp.name, t: Math.round(F ? q.t * 9 / 5 + 32 : q.t), h: Math.round(q.h), vpd: Math.round(q.v * 100) / 100, lo, hi, st, at: q.at}; }).filter(Boolean);
    let alerts = 0; try { alerts = A.list({...S, deg: v => String(Math.round(v)), diff: v => String(v), now}).length; } catch { /* leave it at 0 */ }
    return send(res, {at: now, unit: F ? 'F' : 'C', places, alerts});
  }
  if (p === '/api/backups' && !write) return send(res, {list: backups(), ...backupFlags(), driveOn: conf.drive.on, apk: HOST === 'apk'});
  if (p === '/api/backups' && req.method === 'POST') { const b = await body(req), B = backupFlags(); for (const k of ['drive', 'downloads']) if (k in b) B[k] = !!b[k]; backupFlags(); saveConf();
    if (b.now) { const day = dayOf(new Date()), file = path.join(DATA, 'backups', `records-${day}.json`); writeJson(file, docs); await backedUp(file, day); }
    return send(res, {list: backups(), ...backupFlags(), driveOn: conf.drive.on, apk: HOST === 'apk'}); }
  { const m = /^\/api\/backups\/(records-\d{4}-\d\d-\d\d\.json)$/.exec(p); if (m && !write) { const f = path.join(DATA, 'backups', m[1]); if (!fs.existsSync(f)) throw new Bad('That backup isn’t here any more.', 404);
    res.writeHead(200, {'content-type': 'application/json', 'content-disposition': `attachment; filename="growdouble-${m[1]}"`}); return fs.createReadStream(f).pipe(res); } }
  if (p === '/api/ntfy/summary' && req.method === 'POST') { const b = await body(req); return send(res, {...(await ntfy.sendSummary(b.kind)), ...ntfyOut()}); }
  if (p === '/api/ntfy/summary' && !write) return send(res, ntfy.summary(u.searchParams.get('kind') === 'week' ? 'week' : 'day'));
  if (p === '/api/ntfy/test' && req.method === 'POST') return send(res, {...(await ntfy.test()), ...ntfyOut()});
  /* the Android app says every 30 seconds whether it is listening for hygrometers. Kept in memory only. */
  if (p === '/api/listen' && req.method === 'POST') {
    const b = await body(req, 2e3), n = (v, hi) => { v = Math.round(+v); return Number.isFinite(v) && v >= 0 && v <= hi ? v : 0; };
    const d = {at: Date.now(), state: ['ok', 'ask', 'off', 'loc', 'none'].includes(b.state) ? b.state : 'none', scanning: b.scanning === true, fast: b.fast === true, since: n(b.since, 4e12), heard: n(b.heard, 4e12), restarts: n(b.restarts, 1e6), error: n(b.error, 100)};
    docs['listen/app'] = d; tell('listen/app', d); return send(res, {ok: 1});
  }
  if ((m = /^\/api\/sensors\/([0-9A-F]{12})(?:\/(history|csv))?$/.exec(p))) {
    const id = m[1]; if (!conf.sensors[id]) throw new Bad('No hygrometer with that address.', 404);
    if (m[2] === 'history' && !write) return send(res, climate(id, Math.max(1, Math.min(90, +u.searchParams.get('days') || 1))));
    if (m[2] === 'csv' && !write) { const days = Math.max(1, Math.min(365, +u.searchParams.get('days') || 30)), end = Date.now(), from = end - days * DAY, l = ['Time,Temperature (°C),Humidity (%),VPD (kPa),Probe temperature (°C),Probe humidity (%),Probe VPD (kPa)'];
      for (let t = from - DAY; t <= end + DAY; t += DAY) { let s = ''; try { s = fs.readFileSync(path.join(SENS, id, dayOf(new Date(t)) + '.jsonl'), 'utf8'); } catch { continue; }
        for (const x of s.split('\n')) { try { const r = JSON.parse(x); if (r.at >= from) l.push([stampOf(new Date(r.at)).replace('T', ' '), r.t, r.h, r.vpd, r.t2 ?? '', r.h2 ?? '', r.vpd2 ?? ''].join(',')); } catch { /* blank or half-written */ } } }
      res.writeHead(200, {'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${(conf.sensors[id].name || 'hygrometer').replace(/[^\w -]/g, '')} climate.csv"`, 'cache-control': 'no-store'}); return res.end('\ufeff' + l.join('\r\n')); }
    if (!m[2] && req.method === 'DELETE') { delete conf.sensors[id]; saveConf(); setDoc('sensor/' + id, null); fs.rmSync(path.join(SENS, id), {recursive: true, force: true}); return send(res, {ok: 1}); }
    if (!m[2] && req.method === 'POST') {
      const b = await body(req), c = conf.sensors[id], ids = new Set(Garden.spaces(garden).map(s => s.key));
      if ('name' in b) c.name = String(b.name).replace(/\s+/g, ' ').trim().slice(0, 40);
      for (const k of ['main', 'ext']) if (k in b) c[k] = ids.has(b[k]) ? b[k] : '';
      if (b.fix && typeof b.fix === 'object') { const f = c.fix || {}; for (const [k, lim] of [['t', 5], ['h', 15], ['t2', 5], ['h2', 15]]) if (k in b.fix) { const v = +b.fix[k]; f[k] = Number.isFinite(v) ? Math.round(Math.max(-lim, Math.min(lim, v)) * 10) / 10 : 0; } c.fix = f; }
      saveConf(); setDoc('sensor/' + id, sensorDoc(id)); return send(res, {ok: 1});
    }
  }
  if (p === '/api/restore' && req.method === 'POST') { if (!onPhone(req)) throw new Bad('Bring in a backup on the phone that runs GrowDouble.', 403); return send(res, restore(await body(req, 2e7))); }
  if (p === '/api/setup' && !write) {
    let nets = {}; try { nets = os.networkInterfaces(); } catch { /* some phones don't allow it */ }
    const ips = Object.values(nets).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
    return send(res, {cams: cams.map(brief), interval: conf.interval, keepDays: conf.keepDays, lan: conf.lan, hasPass: !!conf.pass, tunnel: {on: !!conf.tunnel.on, host: conf.tunnel.host, port: TUNNEL_PORT, open: tunnelOn()}, drive: {...drive.found, on: conf.drive.on, remote: conf.drive.remote, folder: conf.drive.folder || drive.FOLDER}, onPhone: onPhone(req), links: ips.map(i => `http://${i}:${PORT}`), next, version: VERSION, host: HOST, sites: SITES, places: PLACES, words: WORDS, homes: HOMES});
  }
  if (p === '/api/settings' && req.method === 'POST') {
    const b = await body(req);
    if ('interval' in b) conf.interval = Math.max(5, Math.min(1440, Math.round(+b.interval) || 60));
    if ('keepDays' in b) conf.keepDays = Math.max(7, Math.min(3650, Math.round(+b.keepDays) || 60));
    if (b.drive) {
      if (b.drive.on) { await drive.look(); if (!drive.found.remotes.includes(b.drive.remote)) throw new Bad('That Google Drive connection isn’t set up in rclone yet.'); conf.drive = {...conf.drive, on: true, remote: b.drive.remote}; up.fail = {}; }
      else conf.drive = {...conf.drive, on: false};
      saveConf(); cams.forEach(publish); pushAll();
    }
    if (b.tunnel) {
      if (!onPhone(req)) throw new Bad('Change access from away on the phone that runs GrowDouble.', 403);
      const on = !!b.tunnel.on, h = 'host' in b.tunnel ? cleanHost(b.tunnel.host) : conf.tunnel.host;
      if (h && !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h)) throw new Bad('That address doesn’t look right. Use the name only, like growdouble.tail1234.ts.net.');
      if (on && !conf.pass) throw new Bad('Choose a passcode first.');
      const was = tunnelOn(); conf.tunnel = {on, host: h}; saveConf(); send(res, {ok: 1}); if (was !== tunnelOn()) setTimeout(relisten, 300); return;
    }
    if ('lan' in b || b.passcode) {
      if (!onPhone(req)) throw new Bad('Change Wi-Fi access on the phone that runs GrowDouble.', 403);
      if (b.passcode) { if (String(b.passcode).length < 8) throw new Bad('Use a passcode of at least 8 characters.'); const salt = crypto.randomBytes(16).toString('hex'); conf.pass = {salt, hash: hash(String(b.passcode), salt)}; good.clear(); }
      if (b.lan && !conf.pass) throw new Bad('Choose a passcode first.');
      const was = conf.lan; conf.lan = !!b.lan; saveConf(); plan(); send(res, {ok: 1}); if (was !== conf.lan) setTimeout(relisten, 300); return;
    }
    saveConf(); plan(); cams.forEach(publish); return send(res, {ok: 1});
  }
  /* moving to the Android app: see lib/move.js. Only from this phone itself. */
  if (p.startsWith('/api/move/')) {
    if (!onPhone(req)) throw new Bad('Moving only works on the phone itself.', 403);
    const APPS = 'http://127.0.0.1:8791';
    if (p === '/api/move/offer' && req.method === 'POST') {
      if (HOST === 'apk') throw new Bad('This is already the Android app’s own copy.');
      const code = move.newOffer(); let ok = false;
      for (let i = 0; i < 40 && !ok; i++) { try { ok = (await fetchLocal(APPS + '/about.json')).status === 200; } catch { /* not up yet */ } if (!ok) await new Promise(r => setTimeout(r, 1500)); }
      if (!ok) throw new Bad('The Android app’s own copy didn’t start. Close the app, open it again, and try once more.');
      const r = await fetchLocal(APPS + '/api/move/pull', {from: `http://127.0.0.1:${PORT}`, code});
      if (r.status !== 200) throw new Bad((r.json && r.json.error) || 'The Android app turned the move down. Update it to the same version as this one.');
      return send(res, r.json);
    }
    if (p === '/api/move/status' && req.method === 'GET') {
      if (HOST === 'apk') return send(res, move.job);
      /* the app's copy stops by itself once everything is copied, so remember its last answer */
      try { const r = await fetchLocal(APPS + '/api/move/status'); if (r.json) lastMove = r.json; return send(res, r.json || {state: 'idle'}); }
      catch { return send(res, lastMove && lastMove.state === 'done' ? lastMove : {state: 'gone', note: 'The Android app’s own copy stopped answering before the copy finished. Try again.'}); }
    }
    if (p === '/api/move/list' && req.method === 'GET') { if (HOST === 'apk' || !move.allowed(u.searchParams.get('code'))) throw new Bad('Not allowed.', 403); return send(res, {files: move.list(DATA)}); }
    if (p === '/api/move/file' && req.method === 'GET') {
      if (HOST === 'apk' || !move.allowed(u.searchParams.get('code'))) throw new Bad('Not allowed.', 403);
      const f = move.fileOf(DATA, u.searchParams.get('p')); if (!f) throw new Bad('Not found.', 404);
      const size = fs.statSync(f).size; res.writeHead(200, {'content-type': 'application/octet-stream', 'content-length': size});
      return fs.createReadStream(f, {start: 0, end: Math.max(0, size - 1)}).on('error', () => res.destroy()).pipe(res);
    }
    if (p === '/api/move/pull' && req.method === 'POST') {
      if (HOST !== 'apk') throw new Bad('Only the Android app takes in a move.');
      const b = await body(req); if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(b.from || '') || typeof b.code !== 'string') throw new Bad('That move request isn’t right.');
      /* once it's all copied, this copy stops, so it starts again with everything moved in once Termux is stopped */
      return send(res, await move.pull(DATA, b.from, b.code, () => { log('Move from Termux copied; it takes effect when this copy starts again'); setTimeout(() => process.exit(0), 1500); }));
    }
    throw new Bad('Not found.', 404);
  }
  if (p === '/api/drive/connect' && req.method === 'POST') { const b = await body(req); return send(res, await drive.connect(String(b.id || '').trim(), String(b.secret || '').trim()).then(drive.connecting)); }
  if (p === '/api/drive/connect' && req.method === 'GET') return send(res, drive.connecting());
  if (p === '/api/drive/look' && req.method === 'POST') return send(res, {...await drive.look(), on: conf.drive.on, remote: conf.drive.remote, folder: conf.drive.folder || drive.FOLDER});
  if (p === '/api/backup' && !write) { res.writeHead(200, {'content-type': 'application/json', 'content-disposition': `attachment; filename="growdouble-records-${dayOf(new Date())}.json"`}); return res.end(JSON.stringify({copied: dayOf(new Date()), docs}, null, 1)); }
  if (p === '/api/cameras' && req.method === 'POST') { const c = {id: uid(), name: 'Camera', url: '', user: '', pass: '', on: '00:00', off: '00:00', auto: false, zones: []}; edit(c, await body(req)); if (!c.url) throw new Bad('Enter the camera’s address.'); cams.push(c); saveCams(); publish(c); return send(res, brief(c)); }
  if ((m = /^\/api\/cameras\/([\w-]+)(?:\/(\w+))?$/.exec(p))) {
    const c = cams.find(c => c.id === m[1]); if (!c) throw new Bad('That camera isn’t set up any more.', 404);
    if (!m[2] && req.method === 'POST') { const copy = JSON.parse(JSON.stringify(c)); edit(copy, await body(req)); Object.assign(c, copy); saveCams(); publish(c); refresh(); saveDocs(); return send(res, brief(c)); }
    if (!m[2] && !write) return send(res, show(c));
    if (!m[2] && req.method === 'DELETE') { cams.splice(cams.indexOf(c), 1); saveCams(); setDoc('cams/' + c.id, null); for (const k of Object.keys(docs)) if (k.startsWith('suggest/') && docs[k].cam === c.id) setDoc(k, null, true); refresh(); saveDocs(); return send(res, {ok: 1}); }
    if (m[2] === 'take' && write) { await take(c, true); return send(res, history(c).slice(-1)[0] || {}); }
    if (m[2] === 'timelapse') {
      if (write) startLapse(c, await body(req));
      const s = lapse.status(); return send(res, {job: s && s.cam === c.id ? s : s && s.state === 'working' ? {state: 'busy'} : null, list: lapses().filter(t => t.cam === c.id).reverse()});
    }
    if (m[2] === 'status') { const h = history(c), l = h[h.length - 1]; return send(res, {photo: (h.filter(r => r.file).pop() || {}).ts || null, last: l ? {ts: l.ts, status: l.status, note: l.note || ''} : null, next: nextFor(c), ready: brief(c).ready, drive: driveState(c)}); }
    if (m[2] === 'photos') { const h = history(c).filter(r => r.file && fs.existsSync(path.join(camDir(c), r.file))); return send(res, h.slice(-Math.min(2000, +u.searchParams.get('n') || 48)).map(r => ({ts: r.ts, file: r.file, status: r.status, up: conf.drive.on ? drive.sent(camDir(c)).get(r.file) || '' : null, zones: r.zones || []}))); }
    if (m[2] === 'trend') {
      const z = u.searchParams.get('zone'), days = Math.min(120, +u.searchParams.get('days') || 7), from = stampOf(new Date(Date.now() - DAY * days)), one = (m, ht) => ({green: m.green_pct, yellow: m.yellow_pct, brown: m.brown_pct, purple: m.purple_pct, low: m.bottom_yellow_pct, mid: m.middle_yellow_pct, top: m.top_yellow_pct, ht: ht ?? null});
      const all = history(c).filter(r => r.status === 'ok'), rows = all.filter(r => r.ts >= from).flatMap(r => z === 'all' ? (r.all && !r.all.no_plant && !r.all.pink ? [{ts: r.ts, ...one(r.all)}] : []) : (r.zones || []).filter(q => q.id === z && !q.m.no_plant && !q.m.pink).map(q => ({ts: r.ts, ...one(q.m, q.ht)})));
      const res2 = new Set(c.zones.filter(q => z === 'all' || q.id === z).map(q => q.res)), marks = [...res2].flatMap(k => ((docs['care/' + k] || {}).log || []).filter(e => e.d >= from.slice(0, 10)).map(e => ({d: e.d, t: e.k === 'water' ? 'Water changed' : 'Reading or nutrients'})));
      return send(res, {rows, marks, first: all.length ? all[0].ts : null});
    }
  }
  if (p === '/api/timelapse/stop' && req.method === 'POST') { lapse.stop(); return send(res, {ok: 1}); }
  if ((m = /^\/api\/timelapse\/([\w-]+\.(?:mp4|gif))$/.exec(p))) {
    const t = lapses().find(t => t.file === m[1]); if (!t) throw new Bad('That timelapse isn’t on this phone any more.', 404);
    if (req.method === 'DELETE') { fs.rmSync(path.join(LAPSES, t.file), {force: true}); writeJson(LIST, lapses()); return send(res, {ok: 1}); }
    if (!write) { const c = cams.find(c => c.id === t.cam); return sendLapse(req, res, path.join(LAPSES, t.file), u.searchParams.has('save') ? `${(c ? c.name : 'timelapse').replace(/[^\w-]+/g, '-')}-timelapse-${t.ts.slice(0, 10)}.${t.fmt}` : ''); }
  }
  if ((m = /^\/api\/photo\/([\w-]+)\/(\d{4}-\d\d-\d\d\/\d{6}\.jpg)$/.exec(p)) && req.method === 'DELETE') { const c = cams.find(c => c.id === m[1]); if (!c) throw new Bad('That camera isn’t set up any more.', 404); dropPhoto(c, m[2]); return send(res, {ok: 1}); }
  if ((m = /^\/api\/photo\/([\w-]+)\/(\d{4}-\d\d-\d\d)\/(\d{6}(?:_t)?\.jpg)$/.exec(p)) && !write) return sendFile(res, path.join(DATA, 'photos', m[1], m[2], m[3]), 'private, max-age=31536000, immutable');
  throw new Bad('Not found.', 404);
}

const handler = (req, res) => {
  const me = allowed(req);
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('x-frame-options', 'DENY');
  if (me < 1) { if (me) { res.writeHead(401, {'www-authenticate': 'Basic realm="GrowDouble", charset="UTF-8"'}); return res.end('Passcode needed. Any user name works.'); } res.writeHead(403); return res.end('Not allowed'); }
  let u; try { u = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  if (u.pathname.startsWith('/api/')) return void api(req, res, u).catch(e => { if (!(e instanceof Bad)) log('Problem:', e.stack); if (!res.headersSent) send(res, {error: e instanceof Bad ? e.message : 'Something went wrong. ' + (HOST === 'apk' ? 'Open the app’s log for details.' : 'The window GrowDouble runs in has the details.')}, e.code > 99 && e.code < 600 ? e.code : 500); });
  if (u.pathname === '/analyze.js' || u.pathname === '/garden.js' || u.pathname === '/climate.js' || u.pathname === '/alerts.js' || u.pathname === '/power.js') return sendFile(res, path.join(HERE, 'lib', u.pathname.slice(1)), 'no-cache');
  const f = PAGES[u.pathname]; if (!f) { res.writeHead(404); return res.end('Not found'); }
  const boot = () => JSON.stringify({garden, layout: docs['settings/layout'] || {}, fresh: !docs['settings/garden'], host: HOST, onPhone: onPhone(req), away: !!req.tunnel}).replace(/</g, '\\u003c');
  if (f.endsWith('.html')) return fs.readFile(path.join(HERE, 'public', f), 'utf8', (e, s) => { if (e) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, {'content-type': TYPES['.html'], 'cache-control': 'no-cache'}); res.end(s.replaceAll('{{version}}', VERSION).replace('{{boot}}', boot)); });
  sendFile(res, path.join(HERE, 'public', f), f.startsWith('vendor/') ? 'max-age=86400' : 'no-cache');
};
let lastMove = null;
/* a request to the other GrowDouble on this phone, always over plain http on 127.0.0.1 */
function fetchLocal(u, json) {
  return new Promise((ok, no) => {
    const b = json === undefined ? null : Buffer.from(JSON.stringify(json));
    const r = http.request(u, {method: b ? 'POST' : 'GET', agent: false, timeout: 20000, headers: b ? {'x-growdouble': '1', 'content-type': 'application/json', 'content-length': b.length} : {}}, res => {
      const c = []; res.on('data', d => c.push(d)); res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(c)); } catch { /* not JSON */ } ok({status: res.statusCode, json: j}); });
    });
    r.on('error', no); r.on('timeout', () => r.destroy(new Error('timed out'))); r.end(b || undefined);
  });
}
/* Only for rclone in the Android app (lib/drive.js): it can't look up names there, so it asks this server to reach Google.
   Only from this phone itself, and only to Google's own addresses on the HTTPS port. */
function proxy(req, sock, head) {
  const m = /^([a-z0-9.-]+):(\d+)$/i.exec(req.url || ''), here = local(sock.remoteAddress);
  if (!here || !m || +m[2] !== 443 || !drive.GOOGLE.test(m[1])) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const up = net.connect(443, m[1], () => { sock.write('HTTP/1.1 200 Connection established\r\n\r\n'); if (head && head.length) up.write(head); up.pipe(sock); sock.pipe(up); });
  const stop = () => { up.destroy(); sock.destroy(); };
  up.on('error', e => { log('Couldn’t reach', m[1] + ':', e.code || e.message); stop(); }); sock.on('error', stop); up.setTimeout(120000, stop);
}
let server, tunnel = null;
function listen(first) {
  /* the tunnel's own port, open to this phone only; every request on it is marked as coming from away */
  if (tunnelOn()) {
    tunnel = http.createServer((req, res) => { req.tunnel = true; handler(req, res); });
    tunnel.on('error', e => { log('The port for access from away (' + TUNNEL_PORT + ') couldn’t open:', e.code || e.message); tunnel = null; });
    tunnel.listen(TUNNEL_PORT, '127.0.0.1');
  }
  server = http.createServer(handler);
  server.on('connect', proxy);
  server.on('error', e => { if (e.code === 'EADDRINUSE') { console.error(`\nSomething is already using number ${PORT}. If GrowDouble is already running, just open http://localhost:${PORT}\nOtherwise start it with another number:  PORT=8791 bash start.sh\n`); process.exit(3); } throw e; });
  server.listen(PORT, conf.lan && conf.pass ? '0.0.0.0' : '127.0.0.1', () => { if (first) console.log(`\n  GrowDouble is running.\n  On this phone, open  http://localhost:${PORT}\n  Leave this window running. Press Ctrl+C to stop.\n`); });
}
function relisten() { for (const r of streams) r.end(); streams.clear(); if (tunnel) { tunnel.close(); tunnel.closeAllConnections(); tunnel = null; } server.close(() => listen(false)); server.closeAllConnections(); }

for (const k of Object.keys(docs)) if (k.startsWith('cams/')) delete docs[k];
/* a garden written by hand or by another tool is tidied once, so every screen gets the same one */
if (docs['settings/garden'] && JSON.stringify(docs['settings/garden']) !== JSON.stringify(garden)) { docs['settings/garden'] = garden; saveDocs(); }
refresh(); cams.forEach(publish); backupFlags(); saveConf(); plan(); tidy(new Date()); listen(true);
cam.version().catch(e => log(e.message));
drive.look().then(pushAll); setTimeout(() => catchUp().catch(e => log('Color history:', e.message)), 5000);
process.on('SIGINT', () => process.exit(0)); process.on('SIGTERM', () => process.exit(0));
