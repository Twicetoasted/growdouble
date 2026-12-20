'use strict';
/* Compares the last day of readings for one plant with the three days before it.
   These are hints from simple limits, not a diagnosis. */
const DAY = 864e5;
const isCan = p => p.look === 'fan' || !p.look && /cannabis|marijuana|hemp|\bweed\b|kush|runtz|sativa|indica/i.test((p.variety || '') + ' ' + (p.name || ''));
const isPurple = p => /sweet\s*potato|ipomoea|batata|purple/i.test((p.variety || '') + ' ' + (p.name || ''));
const PH = 'Check pH (hydro 5.5–6.5) and EC first, because lockout looks the same.';

/* rows: [{t: milliseconds, m: readings}] oldest first */
function advice(plant, rows, now, lastEc) {
  const ok = rows.filter(r => r.m && !r.m.no_plant && !r.m.pink);
  const recent = ok.filter(r => r.t >= now - DAY), base = ok.filter(r => r.t >= now - 4 * DAY && r.t < now - DAY);
  if (recent.length < 4 || base.length < 4) return {ready: false, have: ok.length, warn: []};
  const can = isCan(plant), purple = isPurple(plant), f = v => v.toFixed(1), warn = [];
  const avg = (l, k) => { const v = l.map(r => r.m[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const dl = k => { const a = avg(recent, k), b = avg(base, k); return {a, b, d: a == null || b == null ? null : a - b}; };
  const stage = (plant.log || []).filter(e => e.k === 'stage' && e.to === 'flower').map(e => e.d).sort().pop();
  const late = can && plant.stage === 'flower' && stage && (now - new Date(stage + 'T00:00')) / (7 * DAY) >= 5;
  let x = dl('bottom_yellow_pct');
  if (x.d >= 3 && !late) warn.push({t: 'Lower leaves are yellowing', d: `Lower third ${f(x.b)}% → ${f(x.a)}% yellow. ${can ? 'Possible nitrogen shortage. ' : 'Often age, shade or low nitrogen. '}${PH}`});
  x = dl('top_yellow_pct');
  if (x.d >= 3) warn.push({t: 'New growth is yellowing', d: `Upper third ${f(x.b)}% → ${f(x.a)}% yellow. Possible iron or sulfur lockout, or the light is too close. ${PH}`});
  x = dl('brown_pct');
  if (x.d >= 2) warn.push({t: 'More brown on the leaves', d: `${f(x.b)}% → ${f(x.a)}%. Crispy tips often mean the feed is too strong. Rusty spots can mean low calcium or magnesium. ${lastEc ? `The last logged EC was ${lastEc}. ` : ''}${PH}`});
  x = dl('purple_pct');
  if (x.d >= 2 && !late && !purple) warn.push({t: 'More purple on the leaves', d: `${f(x.b)}% → ${f(x.a)}%. Cold nights (below about 60 °F), low phosphorus or genetics can cause it.`});
  x = dl('green_saturation');
  if (!purple && x.d != null && x.d <= -0.08 * x.b) warn.push({t: 'Leaves are getting paler', d: `Green strength ${x.b.toFixed(0)} → ${x.a.toFixed(0)}. The feed may be too weak. ${PH}`});
  x = dl('plant_area_pct');
  if (x.d != null && x.d <= -0.15 * x.b) warn.push({t: 'The plant fills less of the photo', d: `${f(x.b)}% → ${f(x.a)}% of its box. It may be drooping. Ignore this after pruning, or if the camera moved.`});
  return {ready: true, have: ok.length, warn};
}
module.exports = {advice, isCan, isPurple};
