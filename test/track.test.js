'use strict';
const test = require('node:test'), assert = require('node:assert'), Tracker = require('../lib/track.js'), G = require('../lib/garden.js');
const store = () => { const d = {}; return {d, get: p => d[p], set: (p, v) => { d[p] = v; }}; };
const M = 6e4, t0 = Date.parse('2026-12-20T09:00:00');
const wet = (x = {}) => ({key: 'clim:tent:The air is too humid', pid: 'clim:tent:wet', cat: 'climate', level: 'warn', t: 'Tent: the air is too humid', space: 'tent', kind: 'wet', problem: 'Tent: too humid with the lights on', live: false, since: null, held: false, ...x});

test('a problem opens once, keeps its start through new advice, and closes when the readings hold in range', () => {
  const S = store(), T = Tracker(S);
  T.tick([wet()], t0); const e = S.d['track/open']['clim:tent:wet'];
  assert.strictEqual(e.first, t0); assert.strictEqual(e.name, 'Tent: too humid with the lights on');
  /* different advice for the same problem: same start */
  T.tick([wet({key: 'clim:tent:Lower the top of the T4’s humidity range', t: 'Tent: lower the top of the T4’s humidity range'})], t0 + 5 * M);
  assert.strictEqual(S.d['track/open']['clim:tent:wet'].first, t0);
  /* back in range at 10:00, held for half an hour by 10:30 */
  T.tick([wet({live: true, since: t0 + 60 * M, held: false})], t0 + 75 * M); assert.strictEqual(S.d['track/open']['clim:tent:wet'].ok, null);
  T.tick([wet({live: true, since: t0 + 60 * M, held: true})], t0 + 95 * M); assert.strictEqual(S.d['track/open']['clim:tent:wet'].ok, t0 + 60 * M);
  assert.strictEqual(T.hold(wet()), 'ok', 'no reminders once the readings are fine');
  T.tick([wet({live: true, since: t0 + 64 * M, held: true})], t0 + 100 * M); assert.strictEqual(S.d['track/open']['clim:tent:wet'].ok, t0 + 60 * M, 'small shifts in the readings don’t move it');
  /* the 24-hour warning clears later; the fix time stays the moment the readings came back */
  T.tick([], t0 + 20 * 60 * M); assert.ok(S.d['track/open']['clim:tent:wet'].gone);
  T.tick([], t0 + 20 * 60 * M + 5 * M);
  assert.deepStrictEqual(S.d['track/open'], {}); const p = S.d['track/past'].list[0];
  assert.deepStrictEqual([p.first, p.fixed, p.how], [t0, t0 + 60 * M, 'readings']);
});
test('falling out of range again counts as a relapse', () => {
  const S = store(), T = Tracker(S);
  T.tick([wet({live: true, since: t0, held: true})], t0 + 40 * M);
  T.tick([wet({live: false})], t0 + 45 * M); const e = S.d['track/open']['clim:tent:wet'];
  assert.strictEqual(e.ok, null); assert.strictEqual(e.relapses, 1); assert.strictEqual(T.hold(wet()), null);
});
test('a problem that comes back before two checks pass is the same problem', () => {
  const S = store(), T = Tracker(S);
  T.tick([wet()], t0); T.tick([], t0 + 5 * M); T.tick([wet()], t0 + 6 * M);
  assert.strictEqual(S.d['track/open']['clim:tent:wet'].first, t0); assert.ok(!S.d['track/past']);
});
test('pending holds reminders until it gets worse, and keeps its start time when the note is edited', () => {
  const S = store(), T = Tracker(S);
  T.tick([wet()], t0); assert.ok(T.pending('clim:tent:wet', true, 'Lowered the fan range', t0 + 10 * M));
  assert.strictEqual(T.hold(wet()), 'pending');
  T.pending('clim:tent:wet', true, 'Lowered the fan range to 64–76%', t0 + 20 * M);
  assert.deepStrictEqual(S.d['track/open']['clim:tent:wet'].pending, {at: t0 + 10 * M, note: 'Lowered the fan range to 64–76%', level: 'warn'});
  T.tick([wet({level: 'bad'})], t0 + 30 * M); assert.strictEqual(T.hold(wet()), null, 'worse: reminders resume');
  assert.strictEqual(T.pending('nothing', true, '', t0), false);
});
test('the latest notification is kept with the problem', () => {
  const S = store(), T = Tracker(S);
  T.tick([wet()], t0, () => null); T.sent(['clim:tent:The air is too humid'], t0 + 7 * M);
  const e = S.d['track/open']['clim:tent:wet']; assert.deepStrictEqual([e.notified, e.sends], [t0 + 7 * M, 1]);
  T.tick([wet()], t0 + 9 * M, k => k === 'clim:tent:The air is too humid' ? {last: t0 + 8 * M, n: 2} : null); assert.strictEqual(S.d['track/open']['clim:tent:wet'].notified, t0 + 8 * M);
});
test('setting changes are logged per device, merged within ten minutes, and dropped when undone', () => {
  const S = store(), T = Tracker(S);
  const g = set => G.normalize({areas: [{id: 'tent', kind: 'tent', w: 48, d: 24, h: 72, fans: [{id: 'f1', name: 'T4', model: 't4', set}]}]});
  const a = g({mode: 'auto', rh: [70, 85], lo: 2, hi: 10}), b = g({mode: 'auto', rh: [64, 85], lo: 2, hi: 10}), c = g({mode: 'auto', rh: [64, 76], lo: 2, hi: 10});
  T.garden(a, b, t0); T.garden(b, c, t0 + 2 * M);
  let l = S.d['track/changes'].list; assert.strictEqual(l.length, 1);
  assert.deepStrictEqual([l[0].dev, l[0].name, l[0].space, l[0].from.rh, l[0].to.rh, l[0].at], ['fans', 'T4', 'tent', [70, 85], [64, 76], t0 + 2 * M]);
  T.garden(c, a, t0 + 4 * M); assert.strictEqual(S.d['track/changes'].list.length, 0, 'put back as it was');
  T.garden(a, c, t0 + 60 * M); T.garden(c, a, t0 + 90 * M); assert.strictEqual(S.d['track/changes'].list.length, 2, 'apart: two changes');
  const added = G.normalize({areas: [{id: 'tent', kind: 'tent', w: 48, d: 24, h: 72, fans: [{id: 'f1', name: 'T4', model: 't4', set: {mode: 'auto', rh: [70, 85], lo: 2, hi: 10}}], heaters: [{id: 'h1', name: 'Heater'}]}]});
  T.garden(a, added, t0 + 200 * M); l = S.d['track/changes'].list; assert.deepStrictEqual([l[0].dev, l[0].from, !!l[0].to], ['heaters', null, true]);
});
test('light changes are logged with the places the camera watches', () => {
  const S = store(), T = Tracker(S);
  T.lights({id: 'c1', name: 'Tent cam'}, {on: '06:00', off: '00:00'}, {on: '06:00', off: '18:00'}, ['tent'], t0);
  const l = S.d['track/changes'].list[0]; assert.deepStrictEqual([l.dev, l.name, l.space, l.to.off], ['lights', 'Tent cam lights', 'tent', '18:00']);
  T.lights({id: 'c1'}, {on: '06:00', off: '18:00'}, {on: '06:00', off: '18:00'}, ['tent'], t0 + M); assert.strictEqual(S.d['track/changes'].list.length, 1);
});
test('a problem the readings can’t show closes when its warning has gone, at the time it went', () => {
  const S = store(), T = Tracker(S), w = {key: 'water:r1', pid: 'water:r1', cat: 'care', level: 'warn', t: 'Tote: change the water'};
  T.tick([w], t0); T.tick([], t0 + 60 * M); T.tick([], t0 + 65 * M);
  const p = S.d['track/past'].list[0]; assert.deepStrictEqual([p.name, p.fixed, p.how, p.ok], ['Tote: change the water', t0 + 60 * M, 'gone', null]);
});
test('a fan in a cabinet’s bottom chamber is logged against that chamber, as its hygrometer is', () => {
  const S = store(), T = Tracker(S), mk = hi => G.normalize({areas: [{id: 'cab', kind: 'cabinet', w: 24, d: 24, h: 66, chambers: [{h: 16}, {h: 46}], fans: [{id: 'f', name: 'T4', model: 't4', set: {mode: 'auto', rh: [60, 75], lo: 2, hi}}]}]});
  const a = mk(8), b = mk(10), key = G.spaces(a).find(s => s.area.id === 'cab' && s.lvl === 1).key;
  T.garden(a, b, t0); assert.strictEqual(S.d['track/changes'].list[0].space, key);
});
