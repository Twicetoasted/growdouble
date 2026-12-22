const test = require('node:test'), assert = require('node:assert'), G = require('../lib/garden.js'), A = require('../lib/alerts.js'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const g = G.normalize(G.example ? G.example() : {areas: [{kind: 'tent', name: 'Tent', w: 48, d: 24, h: 72}]}), sys = G.systems(g)[0];
const day = n => { const d = new Date(Date.now() - n * 864e5); return A.dayOf(d); };
test('alerts: a water change that is due, and one that is not', () => {
  const base = {garden: g, plantsById: {p: {name: 'Basil', status: 'active', res: sys.id, stage: 'veg', log: []}}, sensors: {}, pts: {}, cams: [], seen: {}};
  const due = A.list({...base, care: {[sys.id]: {every: 7, log: [{k: 'water', d: day(9)}]}}});
  assert.ok(due.some(a => a.key === 'water:' + sys.id && /2 days overdue/.test(a.s)), JSON.stringify(due));
  assert.deepStrictEqual(A.list({...base, care: {[sys.id]: {every: 7, log: [{k: 'water', d: day(2)}]}}}).filter(a => a.cat === 'care'), []);
});
test('alerts: a hygrometer gone quiet, and the app not reporting', () => {
  const sensors = {AA: {id: 'AA', name: 'Tent hygrometer', main: g.areas[0].id, last: {at: Date.now() - 50 * 6e4, t: 24, h: 60, vpd: 1.2}}};
  const l = A.list({garden: g, plantsById: {}, sensors, pts: {}, cams: [], care: {}, seen: {}, listen: {at: Date.now() - 20 * 6e4}});
  assert.ok(l.some(a => a.key === 'silent:AA' && a.level === 'bad')); assert.ok(l.some(a => a.key === 'listen'));
});
test('notifications: sends a problem once it lasts, once only, and hides nothing it should not', async () => {
  const got = [], srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { got.push(JSON.parse(b)); r.end('{}'); }); });
  await new Promise(r => srv.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-')), conf = {ntfy: {on: true, topic: 'growdouble-test', server: 'http://127.0.0.1:' + srv.address().port}};
  const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f)); } catch { return d; } };
  const state = () => ({garden: g, plantsById: {p: {name: 'Basil', status: 'active', res: sys.id, log: []}}, care: {[sys.id]: {every: 7, log: [{k: 'water', d: day(9)}]}}, sensors: {}, pts: {}, cams: [], seen: {}});
  const n = require('../lib/notify.js')({conf, saveConf() {}, file: path.join(dir, 'n.json'), readJson: rj, writeJson: (f, v) => fs.writeFileSync(f, JSON.stringify(v)), state, lan: () => false, port: 1, debounce: 0});
  try {
  await n.check(); assert.strictEqual(got.length, 0, 'not on the first sight');
  await n.check(); assert.strictEqual(got.length, 1); assert.match(got[0].title, /water/i); assert.strictEqual(got[0].topic, 'growdouble-test');
  await n.check(); assert.strictEqual(got.length, 1, 'not again within the repeat time');
  } finally { srv.close(); }
});
