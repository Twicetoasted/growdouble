'use strict';
const test = require('node:test'), assert = require('node:assert'), G = require('../lib/garden.js'), P = require('../lib/power.js'), Summary = require('../lib/summary.js');
test('ZIP codes find their state and its average price', () => {
  assert.strictEqual(P.stateOf('44221'), 'OH'); assert.strictEqual(P.stateOf('90210'), 'CA'); assert.strictEqual(P.stateOf('10001'), 'NY'); assert.strictEqual(P.stateOf('99501'), 'AK');
  assert.strictEqual(P.stateOf('20001'), 'DC'); assert.strictEqual(P.stateOf('73301'), 'TX'); assert.strictEqual(P.stateOf('abc'), null); assert.strictEqual(P.stateOf('00601'), null);
  assert.strictEqual(P.rate({zip: '44221'}).cents, 19.77); assert.strictEqual(P.rate({zip: '44221', own: 15}).cents, 15); assert.strictEqual(P.rate({}), null);
  assert.strictEqual(Object.keys(P.RATES).length, 51);
});
test('costs add up: watts × hours × price', () => {
  const g = G.example(), C = P.compute(g, {own: 20, light: {tent: {w: 100, hours: 12}}, extra: {tent: {pump: 10}}}, null), t = C.places.find(p => p.key === 'tent');
  assert.ok(Math.abs(t.kwh - (1.2 + 0.24)) < 1e-9); assert.ok(Math.abs(t.cost - 1.44 * 0.2) < 1e-9);
  assert.ok(!C.places.some(p => p.key === 'cabinet'), 'a cabinet with chambers is counted chamber by chamber');
  assert.strictEqual(P.span('06:00', '00:00'), 18); assert.strictEqual(P.money(1234.4), '$1,234'); assert.strictEqual(P.money(2.5), '$2.50');
});
test('a plant gets its share of its place', () => {
  const g = G.example(), C = P.compute(g, {own: 20, light: {tent: {w: 100, hours: 24}}}, null);
  const plants = {a: {status: 'active', res: 'tank', start: '2026-12-01'}, b: {status: 'active', res: 'tank', start: '2026-12-11'}};
  const r = P.plantCost(C, g, plants, 'a', '2026-12-21'); assert.strictEqual(r.share, 2); assert.strictEqual(r.days, 20); assert.ok(Math.abs(r.cost - 2.4 * 0.2 / 2 * 20) < 1e-9);
});
test('a summary reads well with no hygrometers', () => {
  const b = Summary.build({garden: G.example(), plantsById: {}, care: {}, seen: {}, cams: [], sensors: {}, pts: {}, week: {}}, {kind: 'week', now: Date.now(), deg: v => Math.round(v) + '°C'});
  assert.ok(/^Garden this week/.test(b.title)); assert.ok(/0 plants growing/.test(b.message));
});
