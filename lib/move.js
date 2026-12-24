'use strict';
/* Moves everything from GrowDouble in Termux to the Android app's own copy, on the same phone: records, cameras and their logins,
   every photo, leaf color history, hygrometer readings, timelapses and settings. Nothing leaves the phone.
   The Termux copy (the giver) hands out its files only to a code it made for this move, and only to this phone itself.
   The app's copy (the taker) puts them in a folder of their own and swaps them in the next time it starts, so a half-finished
   copy can never mix with what's there. The Termux copy is left as it was. */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const STAGE = 'move-in', DONE = '.complete', SKIP = new Set([STAGE, 'uploading.txt']);
const skip = n => SKIP.has(n) || n.startsWith('before-move-') || n.endsWith('.part');

/* ───── the giver ───── */
const offer = {code: '', until: 0};
function newOffer() { offer.code = crypto.randomBytes(24).toString('hex'); offer.until = Date.now() + 2 * 36e5; return offer.code; }
const allowed = c => !!offer.code && typeof c === 'string' && c.length === offer.code.length && crypto.timingSafeEqual(Buffer.from(c), Buffer.from(offer.code)) && Date.now() < offer.until;
function list(DATA) {
  const out = [];
  const walk = rel => {
    for (const e of fs.readdirSync(path.join(DATA, rel), {withFileTypes: true})) {
      if (skip(e.name)) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(r); else if (e.isFile()) out.push({p: r, n: fs.statSync(path.join(DATA, r)).size});
    }
  };
  walk(''); return out;
}
/* the full path of one file of the list, or null for anything outside the data folder */
function fileOf(DATA, rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel)) return null;
  const root = path.resolve(DATA), f = path.resolve(root, rel);
  if (!f.startsWith(root + path.sep) || rel.split('/').some(skip)) return null;
  try { const s = fs.lstatSync(f); return s.isFile() ? f : null; } catch { return null; }
}

/* ───── the taker ───── */
const job = {state: 'idle', files: 0, done: 0, bytes: 0, all: 0, note: ''};
const getJson = u => new Promise((ok, no) => http.get(u, {agent: false, timeout: 30000}, r => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => { try { const j = JSON.parse(Buffer.concat(b)); r.statusCode < 300 ? ok(j) : no(new Error(j.error || 'HTTP ' + r.statusCode)); } catch (e) { no(e); } }); }).on('error', no).on('timeout', function () { this.destroy(new Error('timed out')); }));
function getFile(u, to) {
  return new Promise((ok, no) => {
    const req = http.get(u, {agent: false, timeout: 60000}, r => {
      if (r.statusCode !== 200) { r.resume(); return no(new Error('HTTP ' + r.statusCode)); }
      const want = +r.headers['content-length']; let got = 0;
      fs.mkdirSync(path.dirname(to), {recursive: true});
      const w = fs.createWriteStream(to + '.part');
      r.on('data', d => { got += d.length; job.bytes += d.length; });
      r.pipe(w); w.on('error', no); r.on('error', no);
      w.on('finish', () => { if (want >= 0 && got !== want) return no(new Error('a file arrived short')); fs.renameSync(to + '.part', to); ok(); });
    });
    req.on('error', no); req.on('timeout', () => req.destroy(new Error('timed out')));
  });
}
const gb = n => (n / 1e9).toFixed(n < 1e10 ? 2 : 1) + ' GB';
async function pull(DATA, from, code, finished) {
  if (job.state === 'listing' || job.state === 'copying') return job;
  Object.assign(job, {state: 'listing', files: 0, done: 0, bytes: 0, all: 0, note: ''});
  const stage = path.join(DATA, STAGE);
  (async () => {
    const q = `?code=${encodeURIComponent(code)}`, l = await getJson(from + '/api/move/list' + q);
    const files = (l.files || []).filter(f => f && typeof f.p === 'string' && f.p && !path.isAbsolute(f.p) && !f.p.includes('\\') && !f.p.split('/').some(s => s === '..' || s === '.' || s === '' || skip(s)) && Number.isFinite(f.n));
    Object.assign(job, {files: files.length, all: files.reduce((n, f) => n + f.n, 0)});
    try { const s = fs.statfsSync(DATA), free = s.bavail * s.bsize; if (free < job.all * 1.05 + 200e6) throw new Error(`There isn’t enough space on this phone. The move needs about ${gb(job.all + 200e6)} free and there is ${gb(free)}. Free some space, or lower how long every photo is kept in Termux first.`); }
    catch (e) { if (/enough space/.test(e.message)) throw e; }
    fs.rmSync(stage, {recursive: true, force: true}); fs.mkdirSync(stage, {recursive: true});
    job.state = 'copying';
    let i = 0; const next = async () => { while (i < files.length) { const f = files[i++]; await getFile(from + '/api/move/file' + q + '&p=' + encodeURIComponent(f.p), path.join(stage, ...f.p.split('/'))); job.done++; } };
    await Promise.all([next(), next(), next()]);
    /* Google Drive's sign-in stays with Termux's rclone, so uploads start again only after connecting Drive in the app */
    const conf = path.join(stage, 'settings.json');
    try { const c = JSON.parse(fs.readFileSync(conf, 'utf8')); if (c.drive && c.drive.on) { c.drive = {...c.drive, on: false, moved: true}; fs.writeFileSync(conf, JSON.stringify(c, null, 1)); } } catch { /* no settings */ }
    fs.writeFileSync(path.join(stage, DONE), JSON.stringify({from, files: job.files, bytes: job.all, at: new Date().toISOString()}));
    Object.assign(job, {state: 'done', note: ''});
    if (finished) finished();
  })().catch(e => { Object.assign(job, {state: 'failed', note: e.message}); fs.rmSync(stage, {recursive: true, force: true}); });
  return job;
}
/* at start, before anything is read: swap a finished move in, keeping what was there before in a folder of its own */
function applyIfReady(DATA) {
  const stage = path.join(DATA, STAGE);
  if (!fs.existsSync(path.join(stage, DONE))) { if (fs.existsSync(stage)) fs.rmSync(stage, {recursive: true, force: true}); return null; }
  const info = JSON.parse(fs.readFileSync(path.join(stage, DONE), 'utf8')), old = path.join(DATA, 'before-move-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
  fs.mkdirSync(old, {recursive: true});
  for (const n of fs.readdirSync(DATA)) if (n !== STAGE && !n.startsWith('before-move-')) fs.renameSync(path.join(DATA, n), path.join(old, n));
  for (const n of fs.readdirSync(stage)) if (n !== DONE) fs.renameSync(path.join(stage, n), path.join(DATA, n));
  fs.rmSync(stage, {recursive: true, force: true});
  return info;
}
module.exports = {newOffer, allowed, list, fileOf, pull, job, applyIfReady};
