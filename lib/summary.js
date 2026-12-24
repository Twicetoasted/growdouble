/* The daily and weekly summaries sent through ntfy: how the air was in each place, what needs attention,
   what happened with the plants and care, and what the electricity cost. Built from the same data as the screens. */
'use strict';
const GD = require('./garden.js'), GA = require('./alerts.js'), GP = require('./power.js');

const DAY = 864e5, pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const upper = t => t.charAt(0).toUpperCase() + t.slice(1);
const range = (l, f) => { const v = l.filter(x => x != null && Number.isFinite(x)); return v.length ? [f(Math.min(...v)), f(Math.max(...v))] : null; };

/* S: what the alerts get (garden, plantsById, care, seen, cams, sensors, pts, week). o: {kind: 'day'|'week', now, deg (°C → text), power (settings/power), lightsOf} */
function build(S, o) {
  const week = o.kind === 'week', now = o.now || Date.now(), from = now - (week ? 7 : 1) * DAY, g = S.garden, today = GA.dayOf(new Date(now));
  const plants = Object.values(S.plantsById || {}), active = plants.filter(p => p.status === 'active'), lines = [];
  /* the air in each place with a hygrometer */
  for (const key of GA.climKeys(g, S.sensors || {})) {
    const q = GA.airAt(S.sensors, key), I = GA.spaceInfo(g, active, S.cams || [], key); if (!q || !I) continue;
    const pts = ((week ? S.week : S.pts) || {})[q.s.id] || [], k = q.k, P = pts.filter(p => p.at >= from && p['t' + k] != null);
    if (!P.length) { lines.push(`${I.sp.name}: no readings ${week ? 'this week' : 'today'}.`); continue; }
    const t = range(P.map(p => p['t' + k]), o.deg), h = range(P.map(p => p['h' + k]), v => Math.round(v) + '%'), v = P.map(p => p['vpd' + k]).filter(Number.isFinite);
    const [lo, hi] = I.T.vpd, inT = v.filter(x => x >= lo && x <= hi).length, avg = v.reduce((s, x) => s + x, 0) / (v.length || 1);
    const dry = v.filter(x => x > hi).length, wet = v.filter(x => x < lo).length;
    lines.push(`${I.sp.name}: ${t[0]} to ${t[1]}, ${h[0]} to ${h[1]} humidity. VPD averaged ${avg.toFixed(2)} kPa and was in the ${lo}–${hi} target ${pct(inT, v.length)}% of the time${dry > wet && dry ? `, too dry ${pct(dry, v.length)}%` : wet ? `, too humid ${pct(wet, v.length)}%` : ''}.`);
  }
  /* what needs attention now */
  const all = GA.list({...S, deg: o.deg, diff: o.diff || (v => v.toFixed(1)), now});
  const att = all.length ? [`Needs attention (${all.length}):`, ...all.slice(0, 6).map(a => '• ' + upper(a.t)), ...(all.length > 6 ? [`• and ${all.length - 6} more`] : [])] : ['Nothing needs attention.'];
  /* plants and care over the period */
  const d0 = GA.dayOf(new Date(from + 1)), inside = d => d && d >= d0 && d <= today;
  const started = plants.filter(p => inside(p.start)).length, ended = plants.filter(p => p.status !== 'active' && inside(p.ended));
  const care = Object.values(S.care || {}).flatMap(c => c.log || []).filter(e => inside(e.d)), changes = care.filter(e => e.k === 'water').length, reads = care.filter(e => e.k === 'read').length;
  const grow = [`${active.length} plant${active.length === 1 ? '' : 's'} growing${started ? `, ${started} new` : ''}${ended.length ? `, ${ended.length} finished (${ended.map(p => p.name).slice(0, 3).join(', ')}${ended.length > 3 ? '…' : ''})` : ''}.`];
  if (week || changes || reads) grow.push(`${changes} water change${changes === 1 ? '' : 's'} and ${reads} reading${reads === 1 ? '' : 's'} logged${week ? ' this week' : ' today'}.`);
  /* electricity */
  const C = o.power ? GP.compute(g, o.power, o.lightsOf) : null, el = [];
  if (C && C.rate && C.cost) el.push(`Electricity: about ${GP.money(C.cost * (week ? 7 : 1))} ${week ? 'this week' : 'a day'} (${C.kwh.toFixed(1)} kWh a day, about ${GP.money(C.cost * 30)} a month).`);
  const bad = all.filter(a => a.level === 'bad').length;
  const title = `${week ? 'Garden this week' : 'Garden today'}: ${all.length ? `${all.length} thing${all.length === 1 ? '' : 's'} to look at` : 'all good'}`;
  return {title, message: [...lines, '', ...att, '', ...grow, ...el].join('\n').replace(/\n{3,}/g, '\n\n').trim(), priority: bad ? 3 : 2, tags: [week ? 'calendar' : 'sunrise']};
}
module.exports = {build};
