'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), {execFileSync} = require('child_process');
const S = require('../demo/sample.js'), G = require('../lib/garden.js');

test('every sample plant has a real place, and the hygrometers point at real areas', () => {
  const d = S.docs(Date.now()), g = d['settings/garden'], sites = Object.fromEntries(G.systems(g).map(s => [s.id, s.sites.length])), keys = new Set(G.spaces(g).map(s => s.key));
  for (const [k, p] of Object.entries(d)) if (k.startsWith('plants/') && p.status === 'active') assert.ok(p.site >= 1 && p.site <= sites[p.res], k);
  for (const s of Object.values(S.SENSORS)) { assert.ok(keys.has(s.main), s.main); if (s.ext) assert.ok(keys.has(s.ext), s.ext); }
});

test('readings end now and stay in range', () => {
  const now = Date.now();
  for (const id of Object.keys(S.SENSORS)) { const h = S.history(id, 7, now); assert.ok(h.length > 300); assert.ok(now - h[h.length - 1].at < 30 * 6e4); for (const r of h) assert.ok(r.h > 20 && r.h < 95 && r.t > 10 && r.t < 35); }
  const t = S.trend('demo-tent', 'z2', 3, now); assert.ok(t.length > 20 && t[t.length - 1].yellow > t[0].yellow);
});

test('the demo builds, with every file it asks for and no server addresses', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-demo-test-'));
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'demo', 'build.js'), out], {stdio: 'pipe'});
    for (const f of ['index.html', 'cameras.html', 'cameras.js', 'fixture.js', 'demo.js', 'tour.js', 'sample.js', 'garden.js', 'vendor/three.min.js', 'photos/demo-tent/p0.jpg']) assert.ok(fs.existsSync(path.join(out, f)), f);
    for (const f of ['index.html', 'cameras.html', 'cameras.js']) { const s = fs.readFileSync(path.join(out, f), 'utf8'); assert.ok(!/src="\/|url\(\/|\/api\/photo\/|\{\{boot\}\}/.test(s), f); }
    const fix = fs.readFileSync(path.join(out, 'fixture.js'), 'utf8'); assert.ok(!/"links":\["http/.test(fix)); assert.ok(!/\b(10|172|192\.168)\.\d+\.\d+\.\d+:\d+/.test(fix));
  } finally { fs.rmSync(out, {recursive: true, force: true}); }
});
