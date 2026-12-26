'use strict';
const test = require('node:test'), assert = require('assert'), {spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const PORT = 18790, URL0 = `http://127.0.0.1:${PORT}`, DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'growdouble-')), H = {'x-growdouble': '1', 'content-type': 'application/json'};
const call = async (p, method = 'GET', body, headers = H) => { const r = await fetch(URL0 + p, {method, headers, body: body && JSON.stringify(body)}); return {status: r.status, body: await r.json().catch(() => null)}; };
const garden = {areas: [{id: 'a', kind: 'room', w: 120, d: 120, h: 96, systems: [{id: 's', type: 'pots', cols: 2, rows: 2}]}]};
let server;
test.before(async () => { server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {env: {...process.env, PORT, GROWDOUBLE_DATA: DATA, HOME: DATA, FFMPEG: 'false'}, stdio: 'ignore'}); for (let i = 0; i < 60; i++) { try { await fetch(URL0 + '/about.json'); return; } catch { await new Promise(r => setTimeout(r, 100)); } } });
test.after(() => { server.kill(); fs.rmSync(DATA, {recursive: true, force: true}); });

test('a garden is saved, and occupied spots are protected', async () => {
  const g = await call('/api/garden', 'POST', garden); assert.strictEqual(g.status, 200); assert.strictEqual(g.body.areas[0].systems[0].id, 's');
  assert.strictEqual((await call('/api/doc?path=plants/p1', 'PUT', {name: 'Basil', status: 'active', res: 's', site: 4, start: '2026-01-01', log: []})).status, 200);
  assert.strictEqual((await call('/api/garden', 'POST', {areas: []})).status, 400);
  assert.strictEqual((await call('/api/doc?path=settings/garden', 'PUT', {})).status, 400);
});
test('camera logins never leave the settings page', async () => {
  const c = await call('/api/cameras', 'POST', {name: 'Cam', url: 'rtsp://192.0.2.1/live', user: 'grower', pass: 'secret-pass'}); assert.strictEqual(c.status, 200);
  const all = JSON.stringify([(await call('/api/docs')).body, (await call('/api/setup')).body, (await call('/api/backup')).body]); assert(!/secret-pass|grower|192\.0\.2\.1/.test(all));
  assert(!JSON.stringify((await call('/api/cameras/' + c.body.id)).body).includes('secret-pass'));
});
test('other sites and unmarked requests are refused', async () => {
  assert.strictEqual((await call('/api/garden', 'POST', garden, {})).status, 403);
  const s = await new Promise(ok => http.get({host: '127.0.0.1', port: PORT, path: '/api/docs', headers: {host: 'example.com'}}, r => { r.resume(); ok(r.statusCode); })); assert.strictEqual(s, 403);
});
test('a backup can be brought back', async () => {
  const b = (await call('/api/backup')).body, r = await call('/api/restore', 'POST', b); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.plants, 1); assert.strictEqual(r.body.left, 0);
  assert.strictEqual((await call('/api/restore', 'POST', {nonsense: 1})).status, 400);
});
test('access from away: the tunnel port always needs the passcode and never counts as the phone itself', async () => {
  const T = PORT + 1, code = 'long-garden-passcode', A = 'Basic ' + Buffer.from('any:' + code).toString('base64');
  const via = (p, {method = 'GET', auth, host, body} = {}) => new Promise((ok, no) => {
    const r = http.request({host: '127.0.0.1', port: T, path: p, method, headers: {...(auth ? {authorization: auth} : {}), ...(host ? {host} : {}), ...(body ? H : {})}}, s => { const c = []; s.on('data', d => c.push(d)); s.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(c)); } catch { /* not JSON */ } ok({status: s.statusCode, body: j}); }); });
    r.on('error', no); r.end(body ? JSON.stringify(body) : undefined); });
  const wait = () => new Promise(r => setTimeout(r, 900));
  assert.strictEqual((await call('/api/settings', 'POST', {tunnel: {on: true}})).status, 400, 'needs a passcode first');
  assert.strictEqual((await call('/api/settings', 'POST', {passcode: code, lan: false})).status, 200);
  assert.strictEqual((await call('/api/settings', 'POST', {tunnel: {on: true, host: 'https://GrowDouble.tail1234.ts.net/'}})).status, 200); await wait();
  const set = (await call('/api/setup')).body.tunnel; assert.deepStrictEqual([set.on, set.host, set.open, set.port], [true, 'growdouble.tail1234.ts.net', true, T]);
  const name = 'growdouble.tail1234.ts.net';
  assert.strictEqual((await via('/api/docs', {host: name})).status, 401, 'no passcode');
  assert.strictEqual((await via('/api/docs', {host: name, auth: 'Basic ' + Buffer.from('any:wrong-passcode').toString('base64')})).status, 401, 'wrong passcode');
  assert.strictEqual((await via('/api/docs', {host: name, auth: A})).status, 200);
  assert.strictEqual((await via('/api/docs', {host: '127.0.0.1:' + T, auth: A})).status, 200, 'a proxy that rewrites the name');
  assert.strictEqual((await via('/api/docs', {host: 'example.com', auth: A})).status, 403, 'another name');
  assert.strictEqual((await via('/api/setup', {host: name, auth: A})).body.onPhone, false);
  assert.strictEqual((await via('/api/settings', {method: 'POST', host: name, auth: A, body: {lan: true}})).status, 403);
  assert.strictEqual((await via('/api/settings', {method: 'POST', host: name, auth: A, body: {tunnel: {on: false}}})).status, 403);
  assert.strictEqual((await via('/api/restore', {method: 'POST', host: name, auth: A, body: {}})).status, 403);
  assert.strictEqual((await call('/api/settings', 'POST', {tunnel: {on: false}})).status, 200); await wait();
  await assert.rejects(via('/api/docs', {host: name, auth: A}), 'the port closes when it is turned off');
});
test('the Care tab’s memory: a fan setting change is logged, and pending needs an open problem', async () => {
  const g = (rh) => ({areas: [{...garden.areas[0], fans: [{id: 'f1', name: 'T4', model: 't4', set: {mode: 'auto', rh, lo: 2, hi: 10}}]}]});
  assert.strictEqual((await call('/api/garden', 'POST', g([70, 85]))).status, 200);
  assert.strictEqual((await call('/api/garden', 'POST', g([64, 76]))).status, 200);
  /* added, then changed within ten minutes: one change, from nothing to the last settings */
  const l = (await call('/api/docs')).body['track/changes'].list; assert.strictEqual(l.length, 1); assert.strictEqual(l[0].name, 'T4'); assert.deepStrictEqual([l[0].from, l[0].to.rh, l[0].space], [null, [64, 76], 'a']);
  assert.strictEqual((await call('/api/track', 'POST', {pid: 'clim:a:wet', pending: true})).status, 400);
  assert.strictEqual((await call('/api/track', 'POST', {pending: true})).status, 400);
  assert.strictEqual((await call('/api/doc?path=track/open', 'PUT', {})).status, 400, 'the page can’t write the tracker’s records');
});
