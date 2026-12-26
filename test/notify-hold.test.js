'use strict';
/* Notifications and the Care tab's memory: nothing is sent for a problem marked pending, a problem the readings show fixed counts
   as fixed, and each send is reported back so the Care tab can show the latest notification. */
const test = require('node:test'), assert = require('node:assert'), http = require('http'), os = require('os'), path = require('path'), fs = require('fs');
const Alerts = require('../lib/alerts.js'), notifier = require('../lib/notify.js');

test('pending holds a problem back, back in range sends "Fixed", and sends are reported', async () => {
  const got = []; const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { got.push(JSON.parse(b)); r.end('{}'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-ntfy-')), file = path.join(dir, 'n.json');
  let items = [{key: 'k-wet', pid: 'p-wet', cat: 'climate', level: 'warn', t: 'tent: the air is too humid', s: 'VPD is low.'}], hold = null; const sent = [];
  const real = Alerts.list; Alerts.list = () => items;
  try {
    const conf = {ntfy: {on: true, topic: 'test-topic', server: `http://127.0.0.1:${srv.address().port}`, fixed: true}};
    const n = notifier({conf, saveConf() {}, file, readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }, writeJson: (f, v) => fs.writeFileSync(f, JSON.stringify(v)),
      state: () => ({}), lan: () => false, debounce: 0, hold: () => hold, onSent: (keys, at) => sent.push([keys, at])});
    hold = 'pending'; await n.check(); await n.check(); assert.strictEqual(got.length, 0, 'pending: nothing sent');
    hold = null; await n.check(); await n.check(); assert.strictEqual(got.length, 1); assert.match(got[0].title, /too humid/);
    assert.deepStrictEqual(sent.map(s => s[0]), [['k-wet']]); assert.ok(n.sentOf('k-wet').last > 0);
    hold = 'ok'; await n.check(); assert.strictEqual(got.length, 2); assert.match(got[1].title, /^Fixed: /, 'back in range counts as fixed');
    assert.strictEqual(n.sentOf('k-wet'), null);
  } finally { Alerts.list = real; srv.close(); fs.rmSync(dir, {recursive: true, force: true}); }
});
