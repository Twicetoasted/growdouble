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
test('settings: heater and humidifier in VPD mode fighting, and a humidifier not keeping up', () => {
  const r = C.review(day(on => on ? [27, 38] : [21, 55]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, humidifier: 'CLOUDFORGE T3', vpdMode: true, heater: 'AeroFlux W70', humSet: {mode: 'vpd', v: 0.8, level: 4}, heatSet: {mode: 'vpd', v: 1.0}});
  const t = r.notes.map(n => n.t);
  assert.ok(t.includes('The heater and humidifier work against each other'), t);
  assert.match(r.notes.find(n => /against/.test(n.t)).d, /AeroFlux W70 to 0\.9 kPa and CLOUDFORGE T3 to 1\.1 kPa/);
  assert.ok(t.includes('CLOUDFORGE T3 isn’t keeping up'), t); assert.match(r.notes.find(n => /keeping up/.test(n.t)).d, /now 4/);
  assert.ok(!t.includes('The air is too dry')); assert.deepStrictEqual(r.rec, {hum: {mode: 'vpd', v: 1.1}, heat: {mode: 'vpd', v: 0.9}});
});
test('settings: heater VPD target too high pushes the air dry', () => {
  const r = C.review(day(on => on ? [27, 45] : [21, 55]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, heater: 'the heater', heatSet: {mode: 'vpd', v: 1.4}});
  assert.ok(r.notes.some(n => n.t === 'Lower the heater’s VPD target' && /0\.9 kPa/.test(n.d)), JSON.stringify(r.notes));
});
test('settings: humidity setting too low, reached', () => {
  const r = C.review(day(on => on ? [26, 50] : [21, 60]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, humidifier: 'H', humSet: {mode: 'rh', v: 50}});
  const n = r.notes.find(n => n.t === 'Raise the humidifier setting'); assert.ok(n, JSON.stringify(r.notes)); assert.match(n.d, /Set it to 70%/);
});
test('settings: humidity setting too high makes it wet', () => {
  const r = C.review(day(on => on ? [24, 82] : [21, 85]), {stage: 'flower', lights: {on: '06:00', off: '00:00'}, now, humidifier: 'H', humSet: {mode: 'rh', v: 85}});
  assert.ok(r.notes.some(n => n.t === 'Lower the humidifier setting'), JSON.stringify(r.notes.map(n => n.t)));
});
test('settings: heater set too low, and one that is not keeping up', () => {
  const a = C.review(day(on => on ? [25, 65] : [16, 70]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, heater: 'W70', heatSet: {mode: 'temp', v: 16}});
  assert.ok(a.notes.some(n => n.t === 'Raise the heater setting' && /19°C/.test(n.d)), JSON.stringify(a.notes));
  const b = C.review(day(on => on ? [25, 65] : [15, 70]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, heater: 'W70', heatSet: {mode: 'temp', v: 19}});
  assert.ok(b.notes.some(n => n.t === 'W70 isn’t keeping up'), JSON.stringify(b.notes));
});
test('H05 settings: its own probe offset, manual and cycle modes', () => {
  const base = {stage: 'veg', lights: {on: '06:00', off: '00:00'}, now, humidifier: 'H05', vpdMode: true};
  const a = C.review(day(on => on ? [26, 50] : [21, 60]), {...base, humSet: {mode: 'rh', v: 50, off: 4}});
  const n = a.notes.find(x => x.t === 'Raise the humidifier setting'); assert.ok(n, JSON.stringify(a.notes)); assert.match(n.d, /Set it to 74%/); assert.match(n.d, /4% higher/);
  assert.deepStrictEqual(a.rec.hum, {mode: 'rh', v: 74});
  const m = C.review(day(on => on ? [26, 50] : [21, 60]), {...base, humSet: {mode: 'manual', level: 4}});
  assert.ok(m.notes.some(x => x.t === 'Raise the mist level' && /to 6/.test(x.d) && /Auto at 70%/.test(x.d)), JSON.stringify(m.notes));
  const c = C.review(day(on => on ? [24, 85] : [21, 88]), {...base, humSet: {mode: 'cycle', run: 15, pause: 15}});
  assert.ok(c.notes.some(x => x.t === 'Run the humidifier less' && /30 min/.test(x.d)), JSON.stringify(c.notes));
});
test('clones: targets by age, a plan, swings, a drying trend and leaves', () => {
  assert.deepStrictEqual(C.cloneTargets(3).vpd, [0.4, 0.6]); assert.deepStrictEqual(C.cloneTargets(8).vpd, [0.6, 0.8]); assert.deepStrictEqual(C.cloneTargets(14).vpd, [0.8, 1.0]);
  let k = 0; const swing = day(on => { k++; return on ? [24, k % 2 ? 62 : 82] : [22, 80]; });
  const week = []; for (let d = 4; d >= 0; d--) for (let h = 8; h < 20; h++) { const at = new Date(now - d * 864e5); at.setHours(h, 0, 0, 0); const t = 24, H = 80 - (4 - d) * 3; week.push({at: +at, t, h: H, vpd: C.vpd(t, H)}); }
  const r = C.review(swing, {target: C.cloneTargets(3), cloneDays: 3, week, lights: {on: '06:00', off: '00:00'}, now, humidifier: 'H05', leaf: {n: 6, warn: [{name: 'Clone A', t: 'Drooping'}, {name: 'Clone B', t: 'Drooping'}]}});
  const t = r.notes.map(x => x.t);
  for (const want of ['Humidity swings', 'Getting drier each day', 'Clone plan', 'Leaves and dry air']) assert.ok(t.includes(want), want + ' missing: ' + t);
  assert.match(r.notes.find(x => x.t === 'Leaves and dry air').d, /2 of 6 clones: drooping/);
});
const F = c => Math.round(c * 9 / 5 + 32) + '°F';
test('exhaust fan in Auto: a humid flower room gets a lower humidity range, in the fan advice', () => {
  const r = C.review(day(on => on ? [25, 78] : [20, 70]), {stage: 'flower', lights: {on: '06:00', off: '18:00'}, fan: 'the T4', fanSet: {mode: 'auto', t: [21, 26], rh: [70, 85], lo: 2, hi: 10}, now, deg: F});
  const t = r.notes.map(n => n.t + ': ' + n.d).join('\n');
  assert.ok(!/A humidifier can't remove/.test(t), t);
  const n = r.notes.find(x => x.t === 'Lower the top of the T4’s humidity range'); assert.ok(n, t);
  const [h0, h1] = r.rec.fan.rh; assert.ok(h1 < 85 && h0 < h1, JSON.stringify(r.rec));
  assert.ok(Math.abs(C.vpd(25, h1) - 1.0) < 0.1, 'the top of the range sits at the bottom of the VPD range');
  assert.match(n.d, new RegExp(`from 70–85% to ${h0}–${h1}%`));
  assert.strictEqual(r.rec.fanSpeeds.hi, 10);
});
test('exhaust fan in Auto: hot veg tent gets a lower temperature range, not the generic heat note', () => {
  const r = C.review(day(on => on ? [31, 50] : [22, 55]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, fan: 'the T4', fanSet: {mode: 'auto', t: [27, 33], rh: [60, 75], lo: 2, hi: 10}, now, deg: F, diff: c => (c * 1.8).toFixed(1) + ' °F'});
  const ts = r.notes.map(n => n.t); assert.ok(!ts.includes('Too hot with the lights on'), ts);
  const n = r.notes.find(x => x.t === 'Lower the top of the T4’s temperature range'); assert.ok(n, JSON.stringify(r.notes));
  assert.match(n.d, /from 81–91°F to 72–81°F/);
});
test('exhaust fan in Auto: a humidity range below the humidifier target is a conflict', () => {
  const r = C.review(day(on => on ? [26, 66] : [22, 66]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, humidifier: 'the T3', humSet: {mode: 'rh', v: 70}, fan: 'the T4', fanSet: {mode: 'auto', rh: [55, 65], lo: 2, hi: 10}, now});
  const n = r.notes.find(x => /work against each other/.test(x.t)); assert.ok(n, JSON.stringify(r.notes));
  assert.ok(r.rec.fan.rh[1] >= 75, JSON.stringify(r.rec.fan));
});
test('exhaust fan in Auto with no ranges entered asks for them', () => {
  const r = C.review(day(on => on ? [25, 65] : [21, 62]), {stage: 'veg', lights: {on: '06:00', off: '00:00'}, fan: 'the T4', fanSet: {mode: 'auto', t: null, rh: null, lo: 2, hi: 10}, now});
  assert.ok(r.notes.some(n => n.t === 'the T4’s ranges'), JSON.stringify(r.notes));
});
