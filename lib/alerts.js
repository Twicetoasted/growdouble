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

  /* ───────── live: are the last 30 minutes back in range, and since when ─────────
     The review judges a place on its last 24 hours (lights-on averages, the night's peak humidity, the day's hottest reading), so a
     warning can stay up for most of a day after the air is fine again. This looks only at now: the average of the last half hour,
     tested the way each problem is, and when the current good stretch began. Night problems can only be judged with the lights off,
     and lights-on problems with the lights on; at other times the answer is null (not yet known). */
  const HOLD = 30 * 6e4;
  const PROBLEMS = {wet: 'Too humid with the lights on', dry: 'Too dry with the lights on', hot: 'Too hot with the lights on', cold: 'Too cold at night',
    nightwet: 'Too humid with the lights off', dew: 'Water may condense at night', swing: 'Big swing between day and night', rhswing: 'Humidity swings',
    'fight-heat-hum': 'The heater and humidifier work against each other', 'fight-fan-hum': 'The fan and humidifier work against each other',
    'fight-fan-heat': 'The fan and heater work against each other', 'set-heat': 'The heater setting'};
  function live(pts, T, lights, now) {
    const V = p => p.vpd != null ? p.vpd : GC.vpd(p.t, p.h), P = pts.filter(p => p.t != null && p.h != null && p.at <= now && p.at > now - 864e5);
    if (!P.length || now - P[P.length - 1].at > 20 * 6e4) return null; /* nothing recent to go by */
    const last = P.filter(p => p.at > now - HOLD), m = f => last.reduce((n, p) => n + f(p), 0) / last.length, t = m(p => p.t), h = m(p => p.h), v = m(V), L = GC.lit(now, lights);
    const test = {
      wet: p => GC.lit(p.at, lights) ? V(p) >= T.vpd[0] : null, dry: p => GC.lit(p.at, lights) ? V(p) <= T.vpd[1] : null, hot: p => GC.lit(p.at, lights) ? p.t <= T.day[1] : null,
      cold: p => GC.lit(p.at, lights) ? null : p.t >= T.night[0], nightwet: p => GC.lit(p.at, lights) || !T.nightRh ? null : p.h <= T.nightRh,
      dew: p => GC.lit(p.at, lights) ? null : p.t - GC.dew(p.t, p.h) >= 2};
    const ok = {}, since = {};
    for (const [k, f] of Object.entries(test)) {
      ok[k] = f({at: now, t, h, vpd: v}); since[k] = null; if (ok[k] !== true) continue;
      /* walk back while the readings pass; one stray reading is allowed, two in a row end the stretch, and so does the lights changing */
      let bad = 0; for (let i = P.length - 1; i >= 0; i--) { const r = f(P[i]); if (r === null) break; if (r === false) { if (++bad > 1) break; continue; } bad = 0; since[k] = P[i].at; }
    }
    return {at: P[P.length - 1].at, t: Math.round(t * 10) / 10, h: Math.round(h), v: Math.round(v * 100) / 100, lit: L, ok, since};
  }
  /* whether the readings have been back in range long enough to count as fixed */
  const held = (lv, k, now) => !!(lv && lv.ok[k] === true && lv.since[k] != null && now - lv.since[k] >= HOLD);
  /* a warning's title after a colon: lower-case its first letter, unless it starts with a device's name (CloudForge T3, AeroZesh T4) */
  const lc1 = (t, I) => [I.hum, I.heat, I.fan].some(d => d && d.name && t.startsWith(d.name)) ? t : t[0].toLowerCase() + t.slice(1);
  /* the place a heater, humidifier or fan belongs to, as the climate keys name it */
  function spaceOf(g, a, d) { const l = GD.spaces(g).filter(s => s.area.id === a.id), sp = l.find(s => s.lvl !== null && roomOf(a, d) === s.lvl) || l.find(s => s.lvl === null); return sp ? sp.key : a.id; }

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
    r.live = live(pts, r.target || I.T, I.lights, S.now || Date.now());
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
    const plants = act.map(([, p]) => p), add = (key, cat, level, t, s, x) => out.push({key, pid: key, cat, level, t, s, ...(x || {})});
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
      else if (R.I.pl.length) {
        /* pid: the problem, shared by every warning about it here, so its start date survives changing advice */
        const lv = R.live, lk = x.k && lv && x.k in lv.ok ? x.k : null;
        add('clim:' + k + ':' + x.t, 'climate', x.level, `${R.I.sp.name}: ${lc1(x.t, R.I)}`, x.d, {space: k, kind: x.k || null, pid: x.k ? 'clim:' + k + ':' + x.k : 'clim:' + k + ':' + x.t,
          problem: x.k && PROBLEMS[x.k] ? `${R.I.sp.name}: ${PROBLEMS[x.k].toLowerCase()}` : null, live: lk ? lv.ok[lk] : undefined, since: lk ? lv.since[lk] : undefined, held: lk ? held(lv, lk, S.now || Date.now()) : undefined});
      }
    }
    const L = S.listen; if (L && Object.keys(S.sensors).length && (S.now || Date.now()) - L.at > 10 * 6e4) add('listen', 'app', 'bad', 'The GrowDouble app stopped listening', 'It hasn’t reported for over 10 minutes, so hygrometer readings aren’t arriving. Open the app, and check its battery settings.');
    /* one alert per hygrometer is enough */
    return out.filter((a, i) => out.findIndex(b => b.key === a.key) === i);
  }

  return {roomOf, keyOf, airAt, climKeys, spaceInfo, judge, water, list, dayOf, between, live, held, HOLD, PROBLEMS, spaceOf, lc1};
});
