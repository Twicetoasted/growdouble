const test = require('node:test'), assert = require('node:assert'), C = require('../lib/climate.js');
const H = 36e5, now = new Date('2026-12-21T23:00:00').getTime();
const day = (fn) => { const o = []; for (let m = 24 * 60 - 1; m >= 0; m -= 10) { const at = now - m * 6e4, hr = new Date(at).getHours(), on = hr >= 6; const [t, h] = fn(on); o.push({at, t, h, vpd: C.vpd(t, h)}); } return o; };
test('VPD math matches the hygrometer formula', () => {
  assert.strictEqual(Math.round(C.vpd(22.5, 55) * 100) / 100, 1.23);
  assert.ok(Math.abs(C.vpd(25, C.rhFor(25, 1.0)) - 1.0) < 1e-9);
  assert.ok(Math.abs(C.dew(20, 50) - 9.3) < 0.2);
});
test('stage: most common, delicate wins ties, late flower from week 6', () => {
  assert.strictEqual(C.stageOf([{stage: 'veg'}, {stage: 'clone'}], now).key, 'clone');
  assert.strictEqual(C.stageOf([{stage: 'veg'}, {stage: 'veg'}, {stage: 'clone'}], now).key, 'veg');
  assert.deepStrictEqual(C.stageOf([{stage: 'veg'}, {stage: 'clone'}], now).mixed.sort(), ['clone', 'veg']);
  assert.strictEqual(C.stageOf([{stage: 'flower', log: [{k: 'stage', to: 'flower', d: '2026-11-01'}]}], now).key, 'late');
  assert.strictEqual(C.stageOf([{stage: 'flower', log: [{k: 'stage', to: 'flower', d: '2026-12-10'}]}], now).key, 'flower');
  assert.strictEqual(C.stageOf([], now).key, null);
});
test('lights: overnight schedules and always on', () => {
  const at = h => new Date(`2026-12-21T${String(h).padStart(2, '0')}:30:00`).getTime();
  assert.ok(C.lit(at(7), {on: '06:00', off: '00:00'})); assert.ok(!C.lit(at(3), {on: '06:00', off: '00:00'}));
  assert.ok(C.lit(at(23), {on: '18:00', off: '12:00'})); assert.ok(!C.lit(at(14), {on: '18:00', off: '12:00'}));
  assert.ok(C.lit(at(3), {on: '00:00', off: '00:00'})); assert.ok(C.lit(at(3), null));
});
test('dry veg tent with a humidifier gets a setting', () => {
  const r = C.review(day(on => on ? [26, 40] : [21, 50]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, humidifier: 'CloudForge T3', now});
  assert.ok(r.day.v > 1.5); const n = r.notes.find(x => x.t === 'The air is too dry'); assert.ok(n, JSON.stringify(r.notes));
  assert.strictEqual(r.set.rh, 70); assert.match(n.d, /Set CloudForge T3 to 70% humidity/);
  assert.ok(Math.abs(C.vpd(26, r.set.rh) - 1.0) < 0.1);
  assert.strictEqual(r.inRange, 0);
});
test('cold humid flower nights warn about heat and mold', () => {
  const r = C.review(day(on => on ? [24, 50] : [14, 68]), {stage: 'flower', lights: {on: '06:00', off: '00:00'}, heater: 'the heater', now, deg: c => Math.round(c * 9 / 5 + 32) + '°F', diff: c => (c * 9 / 5).toFixed(1) + ' °F'});
  const t = r.notes.map(n => n.t); assert.ok(t.includes('Mold risk at night'), t); assert.ok(t.includes('Too cold at night'), t);
  assert.match(r.notes.find(n => n.t === 'Too cold at night').d, /Set the heater to hold 64°F/);
  assert.ok(t.includes('Big swing between day and night'));
});
test('a good day has nothing to say', () => {
  const r = C.review(day(on => on ? [25, 65] : [21, 62]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now});
  assert.deepStrictEqual(r.notes, []); assert.strictEqual(r.inRange, 100);
});
test('too few readings give no advice', () => { assert.strictEqual(C.review([], {stage: 'veg', now}).notes.length, 0); });
test('colour warnings pick up the climate', () => {
  const r = C.review(day(on => on ? [27, 35] : [14, 50]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now}), deg = c => Math.round(c) + '°C';
  assert.match(C.withColor('More brown on the leaves', r, deg), /dry/); assert.match(C.withColor('More purple on the leaves', r, deg), /14°C/);
  assert.strictEqual(C.withColor('Lower leaves are yellowing', r, deg), '');
});
