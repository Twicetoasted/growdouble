/* What needs attention in the garden, worked out the same way on the screens and on the server (for notifications).
   Climate advice uses lib/climate.js; places and systems use lib/garden.js. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./garden.js'), require('./climate.js'));
  else root.GA = make(root.Garden, root.GC);
})(this, function (GD, GC) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const dayOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s || '');
  const dnum = s => Math.round(new Date(s + 'T12:00').getTime() / 864e5);
  const between = (a, b) => isDay(a) && isDay(b) ? Math.max(0, dnum(b) - dnum(a)) : 0;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* which chamber of a cabinet a heater or humidifier serves: the one chosen for it, or else the one at its port's height, or the bottom one if it stands inside */
  function roomOf(a, q) {
    if (a.kind !== 'cabinet') return 0; const c = a.chambers, n = c.length - 1, set = c.findIndex(x => x.id === q.chamber); if (set >= 0) return set; if (q.inside) return n;
    let top = a.h; for (let i = 0; i <= n; i++) { if (q.y >= top - c[i].h) return i; top -= c[i].h; } return n;
  }
  /* where a system's air is measured: its chamber in a cabinet with more than one, otherwise its area */
  function keyOf(g, r) { const a = g.areas.find(a => a.id === r.unit); return a && a.kind === 'cabinet' && a.chambers.length > 1 && a.chambers[r.lvl] ? a.id + '/' + a.chambers[r.lvl].id : r.unit; }

  /* the reading for a place: a hygrometer's own sensor, or its probe on the cable */
  function airAt(sensors, key) {
    for (const s of Object.values(sensors)) { const l = s.last; if (!l) continue;
      if (s.main === key) return {s, t: l.t, h: l.h, v: l.vpd, at: l.at, k: '', key};
      if (s.ext === key && l.t2 != null) return {s, t: l.t2, h: l.h2, v: l.vpd2, at: l.at, k: '2', key}; }
    return null;
  }
  /* the places that have a hygrometer */
  function climKeys(g, sensors) { const ok = new Set(GD.spaces(g).map(s => s.key)); return [...new Set(Object.values(sensors).flatMap(s => [s.main, s.last && s.last.t2 != null ? s.ext : '']))].filter(k => k && ok.has(k)); }

  /* everything the advice needs about a place: its plants and their stage, light times, heater and humidifier.
     plants: active plants; cams: [{id, name, on, off, zones}] */
  function spaceInfo(g, plants, cams, key) {
    const sp = GD.spaces(g).find(s => s.key === key); if (!sp) return null;
    const a = sp.area, sys = GD.systems(g).filter(r => r.unit === a.id && (sp.lvl === null || r.lvl === sp.lvl)), ids = new Set(sys.map(r => r.id));
    const pl = plants.filter(p => ids.has(p.res)), st = GC.stageOf(pl, Date.now()), cam = cams.find(c => (c.zones || []).some(z => ids.has(z.res)));
    const pick = l => (l || []).find(q => sp.lvl === null || roomOf(a, q) === sp.lvl);
    /* clones: how long the ones here have been in, which sets how humid to keep them */
    const cd = st.key === 'clone' ? pl.filter(p => p.stage === 'clone').map(p => daysHere(p, dayOf(new Date()))).filter(d => d != null).sort((x, y) => x - y) : [], cloneDays = cd.length ? cd[Math.floor(cd.length / 2)] : null;
    return {sp, a, ids, pl, st, cloneDays, T: cloneDays != null ? GC.cloneTargets(cloneDays) : GC.TARGETS[st.key || 'veg'], lights: cam && cam.on && cam.off ? {on: cam.on, off: cam.off} : null, lightsFrom: cam && cam.name, lightsCam: cam ? cam.id : '', hum: pick(a.humidifiers), heat: pick(a.heaters), fan: pick(a.fans)};
  }

  /* the climate review of a place. S: {garden, plants, cams, sensors, pts: {sensorId: readings of the last day}, deg, diff, now} */
  function judge(S, key) {
    const q = airAt(S.sensors, key); if (!q) return null; const I = spaceInfo(S.garden, S.plants, S.cams, key); if (!I) return null;
    const pts = (S.pts[q.s.id] || []).filter(p => p['t' + q.k] != null).map(p => ({at: p.at, t: p['t' + q.k], h: p['h' + q.k], vpd: p['vpd' + q.k]}));
    const wk = (S.week && S.week[q.s.id] || []).filter(p => p['t' + q.k] != null).map(p => ({at: p.at, t: p['t' + q.k], h: p['h' + q.k], vpd: p['vpd' + q.k]}));
    /* the cameras' colour warnings on the plants here */
    const leaf = {n: I.pl.length, warn: Object.entries(S.plantsById || {}).filter(([, p]) => p.status === 'active' && I.ids.has(p.res)).flatMap(([id, p]) => (((S.seen || {})[id] || {}).shared ? [] : (((S.seen || {})[id] || {}).warn || [])).map(w => ({name: p.name, t: w.t})))};
    const r = GC.review(pts, {target: I.T, week: wk, leaf, cloneDays: I.cloneDays, stage: I.st.key || 'veg', lights: I.lights, humidifier: I.hum && I.hum.name, vpdMode: I.hum && I.hum.vpd, humSet: I.hum && I.hum.set, heater: I.heat && I.heat.name, heatSet: I.heat && I.heat.set, fan: I.fan && I.fan.name, fanSet: I.fan && I.fan.set, fanFilter: !!(I.fan && I.fan.filter), deg: S.deg, diff: S.diff, now: S.now});
    const ago = ms => { const m = Math.round(((S.now || Date.now()) - ms) / 6e4); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
    if ((S.now || Date.now()) - q.at > 30 * 6e4) r.notes.unshift({level: 'bad', t: 'No new readings', d: `Nothing from ${q.s.name} since ${ago(q.at)}. Check that the GrowDouble app is running near it, with Bluetooth on.`, app: true});
    return Object.assign(r, {q, I});
  }

  /* when water was last changed, and whether it is due */
  function water(r, care, plants, today) {
    const c = care[r.id] || {log: []}, every = +c.every || 7, w = (c.log || []).filter(e => e.k === 'water').map(e => e.d).sort().pop(), used = plants.some(p => p.res === r.id);
    if (!w) return {every, due: false}; const n = between(w, today), left = every - n;
    return {every, due: used && left <= 0, text: `${r.soil ? 'Watered' : 'Water changed'} ${n ? plural(n, 'day') + ' ago' : 'today'}${left > 0 ? `, next in ${plural(left, 'day')}` : left === 0 ? ', due today' : `, ${plural(-left, 'day')} overdue`}`};
  }
  /* days a plant has spent in its current system */
  function daysHere(p, today) {
    const m = (p.log || []).filter(e => e.k === 'in' || e.k === 'move').map((e, i) => [e, i]).sort((a, b) => a[0].d < b[0].d ? -1 : a[0].d > b[0].d ? 1 : a[1] - b[1]).map(x => x[0]);
    let from = null, res = null; for (const e of m) { if (e.to === res) continue; res = e.to; from = e.d; }
    return from ? between(from, today) : isDay(p.start) ? between(p.start, today) : null;
  }

  /* every alert, each with a key that stays the same while the problem lasts.
     S also has: plantsById {id: plant}, care {resId: doc}, seen {plantId: camera findings}, listen (the app's last report) */
  function list(S) {
    const out = [], g = S.garden, today = dayOf(new Date(S.now || Date.now())), RES = GD.systems(g), act = Object.entries(S.plantsById || {}).filter(([, p]) => p.status === 'active');
    const plants = act.map(([, p]) => p), add = (key, cat, level, t, s) => out.push({key, cat, level, t, s});
    for (const r of RES) { const w = water(r, S.care || {}, plants, today); if (w.due) add('water:' + r.id, 'care', 'warn', `${r.place}: ${r.soil ? 'water the plants' : 'change the water'}`, w.text); }
    const climOf = {}, SP = {...S, plants}; for (const k of climKeys(g, S.sensors)) climOf[k] = judge(SP, k);
    const resClim = res => { const r = RES.find(x => x.id === res); return r && (climOf[keyOf(g, r)] || climOf[r.unit]); };
    for (const [id, p] of act) {
      const c = (S.seen || {})[id];
      if (c && !c.shared) for (const w of c.warn || []) { const R = resClim(p.res); add('plant:' + id + ':' + w.t, 'plant', 'warn', `${p.name}: ${w.t.toLowerCase()}`, w.d + (R ? GC.withColor(w.t, R, S.deg) : '')); }
      if (p.flag) add('flag:' + id, 'plant', 'warn', p.name, 'Marked for attention.');
    }
    for (const r of RES.filter(r => r.type === 'cloner')) {
      const l = plants.filter(p => p.res === r.id && p.stage === 'clone').map(p => daysHere(p, today) || 0).filter(d => d >= 14);
      if (l.length) add('clones:' + r.id, 'care', 'warn', `${r.place}: ${plural(l.length, 'clone')} at 14 days or more`, `Longest ${plural(Math.max(...l), 'day')}. Check for roots.`);
    }
    for (const [k, R] of Object.entries(climOf)) if (R) for (const x of R.notes.filter(x => x.level !== 'info')) {
      if (x.app) add('silent:' + R.q.s.id, 'app', 'bad', `${R.q.s.name}: no new readings`, x.d);
      else if (R.I.pl.length) add('clim:' + k + ':' + x.t, 'climate', x.level, `${R.I.sp.name}: ${x.t.toLowerCase()}`, x.d);
    }
    const L = S.listen; if (L && Object.keys(S.sensors).length && (S.now || Date.now()) - L.at > 10 * 6e4) add('listen', 'app', 'bad', 'The GrowDouble app stopped listening', 'It hasn’t reported for over 10 minutes, so hygrometer readings aren’t arriving. Open the app, and check its battery settings.');
    /* one alert per hygrometer is enough */
    return out.filter((a, i) => out.findIndex(b => b.key === a.key) === i);
  }

  return {roomOf, keyOf, airAt, climKeys, spaceInfo, judge, water, list, dayOf, between};
});
