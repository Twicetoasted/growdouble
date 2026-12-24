/* The demo's sample garden, and readings worked out from the clock, so the demo always looks live.
   Used by demo/build.js (to give the real server the same data) and by the demo page itself.
   Everything here is made up. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('../lib/garden.js'));
  else root.GDSAMPLE = make(root.Garden);
})(typeof self !== 'undefined' ? self : this, function (Garden) {
  'use strict';
  const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
  const pad = n => String(n).padStart(2, '0');
  const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const dayOf = d => stamp(d).slice(0, 10);
  const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
  const vpd = (t, h) => r2(0.61078 * Math.pow(10, 7.5 * t / (237.3 + t)) * (1 - h / 100));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* the same made-up wobble every time for the same moment, so a chart doesn't change when it is opened again */
  const hash = (n, s) => { let x = Math.imul((n | 0) ^ Math.imul(s, 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967295 * 2 - 1; };
  const wob = (at, s, every) => { const k = at / every, i = Math.floor(k), f = k - i, e = f * f * (3 - 2 * f); return hash(i, s) * (1 - e) + hash(i + 1, s) * e; };
  const hourOf = at => { const d = new Date(at); return d.getHours() + d.getMinutes() / 60; };
  /* lights on 06:00 to midnight. A soft half-hour change at each end. */
  const ON = 6, OFF = 24;
  const light = at => { const h = hourOf(at); if (h >= ON + .5 && h < OFF - .5) return 1; if (h < ON || h >= OFF) return 0; return h < ON + .5 ? (h - ON) / .5 : (OFF - h) / .5; };
  const lit = at => { const h = hourOf(at); return h >= ON && h < OFF; };

  /* ───────── the garden ───────── */
  function garden() {
    const g = Garden.example();
    g.name = 'Sample garden';
    const tent = g.areas.find(a => a.id === 'tent'), cab = g.areas.find(a => a.id === 'cabinet');
    tent.name = 'Veg tent';
    tent.heaters = [{id: 'tent-heat1', name: 'Heater', inside: false, wall: 'right', w: 9.45, d: 4.72, h: 9.45, at: 60, y: 10, gap: 8, vpd: true, set: {mode: 'vpd', v: 0.9}}];
    tent.humidifiers = [{id: 'tent-mist1', name: 'CloudForge T3', inside: false, wall: 'left', w: 8.22, d: 6.65, h: 15.15, model: 'cloudforge', at: 50, y: 20, gap: 6, vpd: true, set: {mode: 'vpd', v: 1, level: 5}}];
    cab.humidifiers = [{id: 'cabinet-mist1', name: 'AeroStream H05', inside: false, wall: 'left', w: 7.4, d: 7.4, h: 13.9, model: 'h05', at: 50, y: 30, gap: 6, chamber: cab.chambers[0].id, vpd: true, set: {mode: 'rh', v: 75, level: 3}}];
    /* inline exhaust fans with carbon filters, high in the tent and in the cabinet's bottom chamber, in Auto with a temperature and a humidity range */
    tent.fans = [{id: 'tent-fan1', name: 'Tent fan', model: 't4', filter: true, wall: 'back', at: 50, set: {mode: 'auto', t: [22, 28], rh: [60, 75], lo: 2, hi: 8}}];
    cab.fans = [{id: 'cabinet-fan1', name: 'AeroZesh T4', model: 't4', filter: true, wall: 'back', at: 50, chamber: cab.chambers[cab.chambers.length - 1].id, set: {mode: 'auto', t: [22, 27], rh: [55, 72], lo: 2, hi: 8}}];
    return Garden.normalize(g);
  }

  /* ───────── plants. Dates count back from today. ───────── */
  const PLANTS = [
    // [id, name, variety, system, site, stage, days old, days in this spot, height now (in)]
    ['basil1', 'Basil 1', 'Genovese', 'tank', 1, 'veg', 34, 18, 9],
    ['basil2', 'Basil 2', 'Genovese', 'tank', 2, 'veg', 34, 18, 8],
    ['lettuce1', 'Lettuce 1', 'Buttercrunch', 'tank', 5, 'veg', 30, 18, 6],
    ['lettuce2', 'Lettuce 2', 'Buttercrunch', 'tank', 6, 'veg', 30, 18, 6],
    ['kale1', 'Kale', 'Lacinato', 'tank', 7, 'veg', 30, 18, 10],
    ['tomato1', 'Tomato 1', 'Sungold', 'pots', 1, 'flower', 70, 45, 38],
    ['tomato2', 'Tomato 2', 'Sungold', 'pots', 2, 'flower', 70, 45, 35],
    ['pepper1', 'Pepper', 'Shishito', 'pots', 4, 'fruit', 84, 50, 26],
    ['straw1', 'Strawberry 1', 'Albion', 'table', 1, 'veg', 40, 30, 7],
    ['straw2', 'Strawberry 2', 'Albion', 'table', 2, 'veg', 40, 30, 7],
    ['straw3', 'Strawberry 3', 'Albion', 'nft', 1, 'veg', 26, 12, 6],
    ['cut1', 'Basil cutting 1', 'Genovese', 'cloner', 1, 'clone', 4, 4, 3],
    ['cut2', 'Basil cutting 2', 'Genovese', 'cloner', 2, 'clone', 4, 4, 3],
    ['cut3', 'Basil cutting 3', 'Genovese', 'cloner', 3, 'clone', 4, 4, 3],
    ['cut4', 'Tomato cutting', 'Sungold', 'cloner', 6, 'clone', 4, 4, 4]
  ];
  let n = 0; const id = () => 'demo' + (++n).toString(36).padStart(4, '0');
  function docs(now) {
    n = 0; const d = k => dayOf(new Date(now - k * DAY)), out = {'settings/garden': garden(), 'settings/guide': {on: false, step: 0}};
    for (const [key, name, variety, res, site, stage, old, here, ht] of PLANTS) {
      const log = [{id: id(), k: 'in', d: d(old), to: res, n: site}];
      if (here < old) log.push({id: id(), k: 'move', d: d(here), to: res, n: site});
      if (stage === 'flower' || stage === 'fruit') log.push({id: id(), k: 'stage', d: d(Math.round(here * .5)), to: stage});
      for (const k of [21, 14, 7, 2]) if (k < old) log.push({id: id(), k: 'grow', d: d(k), ht: r1(ht * (1 - k / (old + 6)))});
      if (key === 'basil2') log.push({id: id(), k: 'grow', d: d(1), text: 'Lower leaves look a little pale'});
      out['plants/' + key] = {name, variety, res, site, stage, status: 'active', start: d(old), log, flag: key === 'basil2'};
    }
    out['plants/old1'] = {name: 'Lettuce', variety: 'Red romaine', res: 'tank', site: 3, stage: 'veg', status: 'done', start: d(58), ended: d(20), result: 'Harvested', yield: '2 heads', log: [{id: id(), k: 'in', d: d(58), to: 'tank', n: 3}, {id: id(), k: 'end', d: d(20), text: 'Harvested, 2 heads'}]};
    out['care/tank'] = {log: [{id: id(), k: 'water', d: d(9)}, {id: id(), k: 'read', d: d(9), ph: 5.9, ec: 1.3, temp: 20}, {id: id(), k: 'read', d: d(4), ph: 6.1, ec: 1.5, temp: 21}, {id: id(), k: 'water', d: d(2)}, {id: id(), k: 'read', d: d(2), ph: 5.8, ec: 1.4, temp: 20, text: 'Topped up with fresh nutrients'}]};
    out['care/cloner'] = {log: [{id: id(), k: 'water', d: d(4)}, {id: id(), k: 'read', d: d(4), ph: 5.8, ec: 0.4, temp: 21}]};
    out['care/pots'] = {log: [{id: id(), k: 'water', d: d(3)}, {id: id(), k: 'water', d: d(1)}]};
    out['care/table'] = {log: [{id: id(), k: 'water', d: d(12)}, {id: id(), k: 'read', d: d(12), ph: 6, ec: 1.2}]};
    out['care/nft'] = {log: [{id: id(), k: 'water', d: d(6)}]};
    /* sample electricity and nutrient settings, so those parts of Setup and Care have something to show */
    out['settings/power'] = {zip: '80202', light: {room: {w: 320, hours: 14}, tent: {w: 150}, 'cabinet/cabinet-c1': {w: 24}, 'cabinet/cabinet-c2': {w: 40}},
      dev: {'tent-heat1': {w: 200, pct: 25}, 'tent-mist1': {w: 38, pct: 50}, 'cabinet-mist1': {w: 30, pct: 40}}, extra: {tent: {pump: 5, fan: 20}, room: {fan: 25}, 'cabinet/cabinet-c1': {pump: 4}}};
    out['settings/nutrients'] = {recipes: [
      {id: 'r1', name: 'Sample veg recipe', stage: 'veg', per: 'gal', parts: [{name: 'Part A', amt: 4, u: 'ml'}, {name: 'Part B', amt: 4, u: 'ml'}, {name: 'Cal-mag', amt: 2, u: 'ml'}], ec: 1.4, ph: 5.8},
      {id: 'r2', name: 'Sample clone recipe', stage: 'clone', per: 'gal', parts: [{name: 'Part A', amt: 1.5, u: 'ml'}, {name: 'Part B', amt: 1.5, u: 'ml'}], ec: 0.5, ph: 5.8}]};
    out['care/tank'].vol = 5; out['care/tank'].volU = 'gal';
    return out;
  }

  /* ───────── hygrometers ───────── */
  const SINCE = 14; /* days of readings */
  const SENSORS = {
    DE300000A001: {name: 'Tent hygrometer', main: 'tent', ext: '', rssi: -71},
    DE300000A002: {name: 'Cabinet hygrometer', main: 'cabinet/cabinet-c1', ext: 'cabinet/cabinet-c2', rssi: -64},
    DE300000A003: {name: 'Room hygrometer', main: 'room', ext: '', rssi: -78}
  };
  /* one reading, from the time alone. The tent has been getting drier with the lights on for three days,
     the clone chamber is a little dry for cuttings, and the cabinet's lower chamber and the room are fine. */
  function reading(sid, at, now) {
    const L = light(at), ago = (now - at) / DAY, w = (s, e) => wob(at, s, e), drift = clamp(1 - ago / 3, 0, 1), sk = parseInt(sid.slice(-2), 16);
    let t, h, t2, h2;
    if (sid === 'DE300000A001') {
      t = 19.2 + 7.3 * L + w(sk * 7 + 1, 50 * MIN) * .5 + w(sk * 7 + 2, 9 * MIN) * .15;
      h = 63 - (16 + 4 * drift) * L + w(sk * 7 + 3, 40 * MIN) * 2.2 + w(sk * 7 + 4, 7 * MIN) * .6;
    } else if (sid === 'DE300000A002') {
      t = 21.3 + 2.8 * L + w(sk * 7 + 1, 60 * MIN) * .3;
      h = 78 - 7 * L + w(sk * 7 + 3, 35 * MIN) * 1.8 + w(sk * 7 + 4, 6 * MIN) * .5;
      t2 = 20.6 + 4.4 * L + w(sk * 7 + 5, 55 * MIN) * .4;
      h2 = 70 - 6 * L + w(sk * 7 + 6, 45 * MIN) * 1.5;
    } else {
      const hr = hourOf(at), sun = Math.max(0, Math.sin((hr - 7) / 14 * Math.PI));
      t = 22.5 + 3.2 * sun + w(sk * 7 + 1, 70 * MIN) * .4;
      h = 66 - 5 * sun + w(sk * 7 + 3, 60 * MIN) * 2;
    }
    const r = {at, t: r1(t), h: r1(clamp(h, 5, 99))}; r.vpd = vpd(r.t, r.h);
    if (t2 != null) { r.t2 = r1(t2); r.h2 = r1(h2); r.vpd2 = vpd(r.t2, r.h2); }
    return r;
  }
  /* readings for a chart, averaged into at most 360 points, like the server's climate() */
  function history(sid, days, now) {
    const end = now, start = Math.max(end - days * DAY, now - SINCE * DAY), step = (end - (end - days * DAY)) / 360, keys = ['t', 'h', 'vpd', 't2', 'h2', 'vpd2'], pts = [];
    const first = Math.ceil(start / MIN) * MIN, each = Math.max(MIN, Math.floor(step / 6 / MIN) * MIN);
    let bin = -1, b = [];
    const flush = () => { if (!b.length) return; const p = {at: Math.round(b.reduce((n, r) => n + r.at, 0) / b.length)}; for (const k of keys) { const v = b.filter(r => r[k] != null); if (v.length) p[k] = r2(v.reduce((n, r) => n + r[k], 0) / v.length); } pts.push(p); b = []; };
    for (let at = first; at <= end; at += each) { const i = Math.floor((at - (end - days * DAY)) / step); if (i !== bin) { flush(); bin = i; } b.push(reading(sid, at, now)); }
    flush(); return pts;
  }
  const last = (sid, now) => ({...reading(sid, Math.floor(now / MIN) * MIN, now), rssi: SENSORS[sid].rssi, mv: 2950});
  const sensorDoc = (sid, now) => { const s = SENSORS[sid]; return {id: sid, mac: sid.match(/../g).join(':'), name: s.name, main: s.main, ext: s.ext, fix: {t: 0, h: 0, t2: 0, h2: 0}, last: last(sid, now)}; };

  /* ───────── cameras ───────── */
  const CAMS = [
    {id: 'demo-tent', name: 'Tent camera', place: 'tank', zones: [
      {id: "z1", res: "tank", n: 1, x: .08, y: .1, w: .26, h: .72, marks: []},
      {id: "z2", res: "tank", n: 2, x: .38, y: .1, w: .26, h: .72, marks: []}]},
    {id: 'demo-clones', name: 'Clone camera', place: 'cloner', zones: [
      {id: "z3", res: "cloner", n: 0, x: .1, y: .48, w: .8, h: .42, marks: []}]}
  ];
  const EVERY = HOUR; /* one photo an hour while the lights are on */
  /* the hours a photo was taken, newest last */
  function slots(now, back) {
    const out = []; let t = Math.floor(now / EVERY) * EVERY;
    while (t > now - back) { if (lit(t)) out.push(t); t -= EVERY; }
    return out.reverse();
  }
  /* which of the four pictures a photo shows: 0 is today's */
  const pic = (at, now) => Math.min(3, Math.floor((now - at) / DAY));
  const file = (at, now) => `p${pic(at, now)}.jpg`;
  /* leaf colour in a box. Basil 2 has been yellowing from its lower leaves up for two days, while the air was dry. */
  function leaf(zid, at, now) {
    const ago = (now - at) / DAY, k = clamp(1 - ago / 2.2, 0, 1), s = zid.charCodeAt(1) * 13, w = e => wob(at, s + e, 3 * HOUR);
    const yel = zid === 'z2' ? 5.5 + 9 * k + w(1) * .8 : zid === 'z1' ? 5 + w(1) * .7 : 4 + w(1) * .6;
    const brn = zid === 'z2' ? .3 + 1.4 * k + w(2) * .15 : .25 + w(2) * .1, pur = .3 + w(3) * .1;
    const grow = clamp(1 - ago / 20, .3, 1);
    return {brightness: 172 + w(4) * 6, saturation: 41 + w(5) * 2, pink: false, plant_area_pct: r1((zid === 'z3' ? 14 : 24) * grow + w(6)), green_pct: r1(100 - yel - brn - pur - 1.2), yellow_pct: r1(yel), brown_pct: r2(Math.max(0, brn)), purple_pct: r2(pur),
      green_saturation: 158 + w(7) * 4, green_value: 150 + w(8) * 5, green_hue: 41 + w(9),
      bottom_yellow_pct: r1(yel * (zid === 'z2' ? 1.5 : 1.1)), middle_yellow_pct: r1(yel), top_yellow_pct: r1(zid === 'z2' ? 3.6 + wob(at, s + 11, 3 * HOUR) * .4 : yel * .9),
      bottom_brown_pct: r2(brn * 1.4), middle_brown_pct: r2(brn), top_brown_pct: r2(brn * .6)};
  }
  const avg = l => { const o = {}; for (const k of Object.keys(l[0])) o[k] = typeof l[0][k] === 'number' ? r2(l.reduce((n, m) => n + m[k], 0) / l.length) : l[0][k]; return o; };
  const plantAt = {z1: 'basil1', z2: 'basil2', z3: null};
  /* one line of a camera's photo log, as the server keeps it */
  function shot(c, at, now) {
    const zones = c.zones.map(z => ({id: z.id, res: z.res, n: z.n, plant: plantAt[z.id], m: leaf(z.id, at, now)}));
    return {ts: stamp(new Date(at)), status: 'ok', file: file(at, now), zones, all: avg(zones.map(z => z.m))};
  }
  const one = m => ({green: m.green_pct, yellow: m.yellow_pct, brown: m.brown_pct, purple: m.purple_pct, low: m.bottom_yellow_pct, mid: m.middle_yellow_pct, top: m.top_yellow_pct, ht: null});
  /* rows for the leaf colour chart, like the server's /trend */
  function trend(cid, zid, days, now) {
    const c = CAMS.find(c => c.id === cid); if (!c) return [];
    return slots(now, Math.min(days, SINCE) * DAY).map(at => { const s = shot(c, at, now); return {ts: s.ts, ...one(zid === 'all' ? s.all : (s.zones.find(z => z.id === zid) || {}).m || s.all)}; });
  }

  return {MIN, HOUR, DAY, SINCE, ON, OFF, stamp, dayOf, vpd, garden, docs, PLANTS, SENSORS, reading, history, last, sensorDoc, CAMS, EVERY, slots, file, pic, leaf, shot, trend, lit};
});
