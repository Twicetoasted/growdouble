/* Builds the demo: GrowDouble's own screens with a made-up garden, running in any browser with no server.
   node demo/build.js [folder]     (default: docs/demo, which GitHub Pages can serve)
   It runs the real server once on sample data, keeps its answers, and copies the screens next to them. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), {spawn} = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs', 'demo'));
const S = require('./sample.js'), Garden = require('../lib/garden.js');
const ABOUT = JSON.parse(fs.readFileSync(path.join(ROOT, 'about.json'), 'utf8'));

function sampleData(dir, now) {
  fs.rmSync(dir, {recursive: true, force: true}); fs.mkdirSync(dir, {recursive: true});
  const w = (f, v) => { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), typeof v === 'string' ? v : JSON.stringify(v)); };
  w('records.json', S.docs(now));
  w('settings.json', {interval: 60, keepDays: 60, sensors: Object.fromEntries(Object.entries(S.SENSORS).map(([id, s]) => [id, {name: s.name, main: s.main, ext: s.ext}]))});
  w('cameras.json', S.CAMS.map(c => ({id: c.id, name: c.name, url: 'rtsp://192.0.2.10:554/stream1', user: 'demo', pass: '', on: '06:00', off: '00:00', auto: false, place: c.place, zones: c.zones})));
  for (const c of S.CAMS) {
    w(`photos/${c.id}/log.jsonl`, S.slots(now, S.SINCE * S.DAY).map(at => JSON.stringify(S.shot(c, at, now)) + '\n').join(''));
    for (const f of fs.readdirSync(path.join(__dirname, 'photos', c.id))) fs.copyFileSync(path.join(__dirname, 'photos', c.id, f), path.join(dir, 'photos', c.id, f));
  }
  /* readings every five minutes are enough for the server's notification preview */
  for (const id of Object.keys(S.SENSORS)) {
    const days = {};
    for (let at = Math.ceil((now - S.SINCE * S.DAY) / 3e5) * 3e5; at <= now; at += 3e5) { const k = S.dayOf(new Date(at)); (days[k] = days[k] || []).push(JSON.stringify(S.reading(id, at, now))); }
    for (const [k, l] of Object.entries(days)) w(`sensors/${id}/${k}.jsonl`, l.join('\n') + '\n');
  }
}

async function record(dir) {
  const port = 18000 + Math.floor(Math.random() * 1000), home = path.join(dir, 'home'); fs.mkdirSync(home, {recursive: true});
  const sv = spawn(process.execPath, [path.join(ROOT, 'server.js')], {env: {...process.env, GROWDOUBLE_DATA: dir, PORT: port, HOME: home, PATH: '/nonexistent'}, stdio: ['ignore', 'pipe', 'pipe']});
  let log = ''; sv.stdout.on('data', d => log += d); sv.stderr.on('data', d => log += d);
  const base = `http://127.0.0.1:${port}`, get = async (p, o) => { const r = await fetch(base + p, o); if (!r.ok) throw new Error(`${p}: ${r.status} ${await r.text()}`); return p.startsWith('/api/') ? r.json() : r.text(); };
  const post = p => get(p, {method: 'POST', headers: {'x-growdouble': '1', 'content-type': 'application/json'}, body: '{}'});
  try {
    for (let i = 0; ; i++) { try { await fetch(base + '/about.json'); break; } catch (e) { if (i > 100) throw new Error('The server didn’t start:\n' + log); await new Promise(r => setTimeout(r, 100)); } }
    const out = {docs: await get('/api/docs'), setup: await get('/api/setup'), ntfy: await get('/api/ntfy'), drive: await post('/api/drive/look'), cams: {}};
    for (const c of S.CAMS) out.cams[c.id] = await get('/api/cameras/' + c.id);
    const page = await get('/'), m = /window\.GH=(.*?)<\/script>/.exec(page); out.boot = JSON.parse(m[1]);
    return out;
  } finally { sv.kill('SIGKILL'); }
}

/* the screens ask for /something; in the demo every file sits next to the page */
const swaps = [
  ['/api/photo/', 'photos/'], ['src="/', 'src="'], ['href="/manifest.json"', 'href="manifest.json"'], ['href="/icon.svg"', 'href="icon.svg"'], ['url(/vendor/', 'url(vendor/'],
  ["'/about.json'", "'about.json'"], ['href="/cameras#', 'href="cameras.html#'], ["'/cameras#", "'cameras.html#"], ['"/cameras#', '"cameras.html#'],
  ['<a href="/" id="back">', '<a href="index.html" id="back">'], ['href="/api/sensors/', 'href="#csv:'],
  ["location.href='/api/backup'", 'GDDEMO.backup()'], ["location.href = '/api/backup'", 'GDDEMO.backup()'], ["history.replaceState(null,'','/')", "history.replaceState(null,'',location.pathname)"]
];
function page(name, boot, inject, before, end) {
  let s = fs.readFileSync(path.join(ROOT, 'public', name), 'utf8');
  for (const [a, b] of swaps) s = s.split(a).join(b);
  s = s.split('{{version}}').join(ABOUT.version).replace('{{boot}}', JSON.stringify(boot).replace(/</g, '\\u003c'));
  if (!s.includes(before)) throw new Error(`${name}: can't find ${before}`);
  s = s.replace(before, inject + before);
  if (end) s = s.replace('</body>', end + '</body>');
  s = s.replace('<head>', '<head>\n<meta name="robots" content="noindex">');
  return s;
}

async function main() {
  const now = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-demo-'));
  try {
    sampleData(tmp, now);
    const R = await record(tmp);
    /* nothing about the computer that built it */
    R.setup.links = []; R.boot.host = 'demo'; R.boot.onPhone = true;
    fs.rmSync(OUT, {recursive: true, force: true}); fs.mkdirSync(path.join(OUT, 'vendor'), {recursive: true});
    const fix = {builtAt: now, tz: new Date(now).getTimezoneOffset(), version: ABOUT.version, docs: R.docs, setup: R.setup, ntfy: R.ntfy, drive: R.drive, cams: R.cams};
    fs.writeFileSync(path.join(OUT, 'fixture.js'), '/* made by demo/build.js */\nwindow.GDFIX=' + JSON.stringify(fix) + ';\n');
    const demo = '<script src="sample.js"></script><script src="fixture.js"></script><script src="demo.js"></script>';
    fs.writeFileSync(path.join(OUT, 'index.html'), page('index.html', R.boot, demo, '<script src="shim.js">', '<script src="tour.js"></script>\n'));
    fs.writeFileSync(path.join(OUT, 'cameras.html'), page('cameras.html', {...R.boot}, demo, '<script src="analyze.js">', '<script src="tour.js"></script>\n'));
    for (const f of ['cameras.js', 'photos.js']) { let cj = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8'); for (const [a, b] of swaps) cj = cj.split(a).join(b); fs.writeFileSync(path.join(OUT, f), cj); }
    for (const f of ['shim.js', 'charts.js', 'flora3d.js', 'icon.svg']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(OUT, f));
    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({...JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'manifest.json'), 'utf8')), name: 'GrowDouble demo', start_url: './', icons: [{src: 'icon.svg', sizes: 'any', type: 'image/svg+xml'}]}, null, 2));
    for (const f of fs.readdirSync(path.join(ROOT, 'public', 'vendor'))) fs.copyFileSync(path.join(ROOT, 'public', 'vendor', f), path.join(OUT, 'vendor', f));
    for (const f of ['garden.js', 'climate.js', 'alerts.js', 'analyze.js', 'power.js']) fs.copyFileSync(path.join(ROOT, 'lib', f), path.join(OUT, f));
    for (const f of ['sample.js', 'demo.js', 'tour.js']) fs.copyFileSync(path.join(__dirname, f), path.join(OUT, f));
    fs.writeFileSync(path.join(OUT, 'about.json'), JSON.stringify(ABOUT, null, 1));
    for (const c of S.CAMS) { fs.mkdirSync(path.join(OUT, 'photos', c.id), {recursive: true}); for (const f of fs.readdirSync(path.join(__dirname, 'photos', c.id))) fs.copyFileSync(path.join(__dirname, 'photos', c.id, f), path.join(OUT, 'photos', c.id, f)); }
    console.log(`Demo ${ABOUT.version} built in ${path.relative(process.cwd(), OUT) || '.'}`);
  } finally { fs.rmSync(tmp, {recursive: true, force: true}); }
}
main().catch(e => { console.error(e.message); process.exit(1); });
