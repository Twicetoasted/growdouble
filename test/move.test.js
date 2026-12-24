'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const move = require('../lib/move.js');
test('the giver lists only data files and refuses anything outside', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-move-'));
  fs.mkdirSync(path.join(d, 'photos/cam1/2026-12-20'), {recursive: true}); fs.writeFileSync(path.join(d, 'photos/cam1/2026-12-20/120000.jpg'), 'x');
  fs.writeFileSync(path.join(d, 'records.json'), '{}'); fs.writeFileSync(path.join(d, 'photos/cam1/uploading.txt'), 'x'); fs.mkdirSync(path.join(d, 'move-in'));
  fs.writeFileSync(path.join(os.tmpdir(), 'gd-outside.txt'), 'secret');
  assert.deepStrictEqual(move.list(d).map(f => f.p).sort(), ['photos/cam1/2026-12-20/120000.jpg', 'records.json']);
  assert.ok(move.fileOf(d, 'records.json'));
  for (const bad of ['../gd-outside.txt', '/etc/passwd', 'photos/../../gd-outside.txt', 'photos/cam1/uploading.txt', '', 'photos']) assert.strictEqual(move.fileOf(d, bad), null, bad);
  fs.rmSync(d, {recursive: true, force: true});
});
test('a code is needed, and only the one just made', () => {
  assert.strictEqual(move.allowed(''), false); const c = move.newOffer(); assert.strictEqual(move.allowed(c), true); assert.strictEqual(move.allowed(c.slice(0, -1) + (c.endsWith('a') ? 'b' : 'a')), false);
});
test('a finished move swaps in at start, keeping the old files', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-move-'));
  fs.writeFileSync(path.join(d, 'records.json'), '{"old":1}');
  fs.mkdirSync(path.join(d, 'move-in/photos'), {recursive: true}); fs.writeFileSync(path.join(d, 'move-in/records.json'), '{"new":1}');
  assert.strictEqual(move.applyIfReady(d), null, 'not finished, so nothing changes'); assert.ok(!fs.existsSync(path.join(d, 'move-in')));
  fs.mkdirSync(path.join(d, 'move-in/photos'), {recursive: true}); fs.writeFileSync(path.join(d, 'move-in/records.json'), '{"new":1}'); fs.writeFileSync(path.join(d, 'move-in/.complete'), '{"files":1}');
  assert.ok(move.applyIfReady(d));
  assert.strictEqual(fs.readFileSync(path.join(d, 'records.json'), 'utf8'), '{"new":1}');
  const old = fs.readdirSync(d).find(n => n.startsWith('before-move-')); assert.strictEqual(fs.readFileSync(path.join(d, old, 'records.json'), 'utf8'), '{"old":1}');
  fs.rmSync(d, {recursive: true, force: true});
});
