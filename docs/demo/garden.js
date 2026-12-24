/* The garden as plain data: grow areas (tent, cabinet or room), the lights and growing systems in them, and where every
   plant site is. The server, the setup screens and the 3D model all read it from here. Lengths are inches. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Garden = make(); })(this, function () {
'use strict';
const KINDS = {
  tent: {name: 'Tent', w: [12, 240], d: [12, 240], h: [12, 120], def: [48, 24, 72]},
  cabinet: {name: 'Cabinet', w: [10, 96], d: [10, 60], h: [20, 108], def: [24, 24, 66]},
  room: {name: 'Room', w: [36, 1200], d: [36, 1200], h: [60, 240], def: [120, 144, 96]}
};
/* cup: net cup or pot width. leaf: typical leaf length for plants with no shape of their own. begin: the stage new plants start in. */
const SYSTEMS = {
  tank: {name: 'Reservoir with net cups', hint: 'DWC tote, recirculating or drip reservoir', cols: 3, rows: 2, w: 18, d: 12, h: 11, cup: 3, leaf: 4.6, begin: 'veg', look: 'black', word: 'cup'},
  cloner: {name: 'Cloner', hint: 'Aeroponic or bubble cloner with small collars', cols: 5, rows: 4, w: 16, d: 13, h: 10, cup: 1.9, leaf: 1.8, begin: 'clone', look: 'black', word: 'cup'},
  pots: {name: 'Pots or buckets', hint: 'Soil or coco pots, fabric pots, 5 gallon buckets', cols: 2, rows: 2, w: 28, d: 28, h: 11, cup: 11, leaf: 5, begin: 'veg', look: 'black', word: 'pot', soil: true},
  rails: {name: 'Rails or pipes', hint: 'NFT channels, PVC pipe systems', cols: 6, rows: 3, w: 48, d: 24, h: 4, cup: 2.4, leaf: 3.4, begin: 'veg', look: 'white', word: 'cup', stand: 30},
  tray: {name: 'Flood table or tray', hint: 'Ebb and flow table, tray of pots or blocks', cols: 4, rows: 2, w: 48, d: 24, h: 7, cup: 6, leaf: 4.6, begin: 'veg', look: 'black', word: 'pot', stand: 24}
};
const LIGHTS = {panel: 'LED panel', bars: 'LED bars', none: 'No light'};
const LOOKS = ['black', 'white', 'red'];
const r2 = v => Math.round(v * 100) / 100 + 0, dn = v => Math.floor(v * 100 + 1e-6) / 100;
const num = (v, lo, hi, d) => { v = v === null || v === '' ? NaN : +v; return r2(Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : d))); };
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const text = (v, d, n = 40) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n) || d;
const id = (v, d) => /^[\w-]{1,32}$/.test(v || '') ? v : d;

/* sizes pasted from a product page: 48" x 24" x 72", 4x2x6 ft, 120 × 60 × 180 cm, 31.5*15.7*63 inches */
function parseSize(s) {
  const t = String(s).toLowerCase().replace(/[×*]/g, 'x').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2').replace(/[”″]|''/g, '"').replace(/[’′]/g, "'");
  const unit = u => !u ? null : /^(cm|centim)/.test(u) ? 1 / 2.54 : /^mm/.test(u) ? 1 / 25.4 : /^m/.test(u) ? 39.3701 : /^('|f)/.test(u) ? 12 : 1;
  const U = `\\s*("|'|inches|inch|in\\b|feet|foot|ft\\.?|cm|mm|meters|metres|m\\b)?\\s*(?:\\(?\\s*[lwdh](?:ength|idth|epth|eight)?\\s*\\)?)?\\s*`, m = new RegExp('(\\d+(?:\\.\\d+)?)' + U + 'x\\s*(\\d+(?:\\.\\d+)?)' + U + '(?:x\\s*(\\d+(?:\\.\\d+)?)' + U + ')?').exec(t);
  if (!m) return null;
  const last = unit(m[6]) || unit(m[4]) || unit(m[2]) || 1, v = [[m[1], m[2]], [m[3], m[4]], [m[5], m[6]]].filter(a => a[0]).map(([n, u]) => Math.round(n * (unit(u) || last) * 10) / 10);
  /* "4x2 tent" with no unit means feet */
  if (!unit(m[6]) && !unit(m[4]) && !unit(m[2]) && v.every(n => n <= 12)) return v.map(n => n * 12);
  return v;
}

/* poles and fabric take a little of a tent's floor */
const inset = a => a.kind === 'tent' ? a.h < 40 ? 2 : 3 : 0;

const WALLS = ['right', 'left', 'back', 'front'];
const DEVICES = {
  heaters: {word: 'Heater', tag: 'heat', wall: 'right', w: 9.45, d: 4.72, h: 9.45, y: 8, gap: 8},
  humidifiers: {word: 'Humidifier', tag: 'mist', wall: 'left', w: 8.22, d: 6.65, h: 15.15, y: 20, gap: 6}
};
/* humidifier models, for their size and look in 3D */
const MISTERS = {
  cloudforge: {name: 'AC Infinity CLOUDFORGE T3 (6 L)', w: 8.22, d: 6.65, h: 15.15},
  h05: {name: 'VIVOSUN AeroStream H05 (5 L)', w: 7.4, d: 7.4, h: 13.9},
  other: {name: 'Another humidifier', w: 8, d: 8, h: 14}
};

/* inline exhaust fans, for their size, airflow and power. The fan hangs near the top of its space, usually pulling air
   through a carbon filter and pushing it out of a port by a duct. Sizes in inches: the fan body's length and width, and the filter's. */
const FANS = {
  t4: {name: 'VIVOSUN AeroZesh T4 (4", 210 CFM)', cfm: 210, watts: 20, duct: 4, len: 11.6, dia: 6.7, filter: {dia: 6.9, len: 11.8}},
  t6: {name: 'VIVOSUN AeroZesh T6 (6", about 400 CFM)', cfm: 400, watts: 40, duct: 6, len: 13, dia: 8.6, filter: {dia: 8.7, len: 16}},
  other: {name: 'Another inline fan', cfm: 200, watts: 30, duct: 4, len: 11, dia: 6.5, filter: {dia: 6.9, len: 12}}
};
const FAN_MODES = ['off', 'speed', 'auto'];

/* the missing corner, as a block on the floor */
const gone = a => { const c = a.notch; if (!c) return null; return {id: '', x: (c.corner[1] === 'l' ? -1 : 1) * (a.w - c.w) / 2, z: (c.corner[0] === 'b' ? -1 : 1) * (a.d - c.d) / 2, w: c.w, d: c.d}; };

/* tidy whatever was sent into a garden the rest of the app can rely on */
function normalize(g) {
  g = g && typeof g === 'object' ? g : {}; const used = new Set(), own = (v, p) => { let k = id(v, ''), n = 1; while (!k || used.has(k)) k = p + n++; used.add(k); return k; };
  const system = (s, z) => {
    const t = SYSTEMS[s && s.type] ? s.type : 'tank', D = SYSTEMS[t], o = {id: own(s.id, 'sys'), type: t, name: text(s.name, D.name)};
    o.cols = int(s.cols, 1, Math.min(24, Math.max(1, Math.floor(z.w / 1.2))), D.cols); o.rows = int(s.rows, 1, Math.min(24, Math.max(1, Math.floor(z.d / 1.2))), D.rows); while (o.cols * o.rows > 200) o.rows--;
    o.look = LOOKS.includes(s.look) ? s.look : D.look; o.cup = num(s.cup, 1, 24, D.cup); o.h = num(s.h, 2, Math.max(2, Math.min(40, z.h - 8)), D.h); o.stand = num(s.stand, 0, Math.max(0, Math.min(72, z.h - o.h - 6)), D.stand || 0);
    /* at least as big as its sites need, and never bigger than the space it stands in */
    const gap = t === 'pots' || t === 'tank' || t === 'rails' ? .5 : .12; o.w = r2(Math.min(dn(z.w), Math.max(num(s.w, 3, 600, D.w), o.cols * (o.cup + gap)))); o.d = r2(Math.min(dn(z.d), Math.max(num(s.d, 3, 600, D.d), o.rows * (o.cup + gap))));
    o.cup = dn(Math.max(.8, Math.min(o.cup, o.w / o.cols - .05, o.d / o.rows - .05)));
    o.x = num(s.x, -(z.w - o.w) / 2, (z.w - o.w) / 2, 0); o.z = num(s.z, -(z.d - o.d) / 2, (z.d - o.d) / 2, 0);
    if (z.gone) { /* slide out of the missing corner of an L-shaped room, the shorter way that fits */
      const g = z.gone, sx = Math.sign(g.x), sz = Math.sign(g.z), ox = (g.w + o.w) / 2 - sx * (g.x - o.x), oz = (g.d + o.d) / 2 - sz * (g.z - o.z);
      if (ox > .05 && oz > .05) { const nx = o.x - sx * ox, nz = o.z - sz * oz, fx = Math.abs(nx) <= (z.w - o.w) / 2 + .01, fz = Math.abs(nz) <= (z.d - o.d) / 2 + .01; if (fx && (ox <= oz || !fz)) o.x = r2(nx); else if (fz) o.z = r2(nz); }
    }
    return o;
  };
  const fill = (a, z) => {
    const L = a.light || {}, t = LIGHTS[L.type] ? L.type : 'panel', cols = int(L.cols, 1, 10, 1), rows = int(L.rows, 1, 10, 1);
    z.light = {type: t, cols, rows, w: num(L.w, 2, Math.min(96, dn(z.w / cols)), Math.min(24, z.w * .8)), d: num(L.d, 1, Math.min(60, dn(z.d / rows)), t === 'bars' ? 2 : Math.min(13, z.d * .8)), y: num(L.y, 5, Math.max(5, z.h - 2), z.h * .74)};
    z.systems = (Array.isArray(a.systems) ? a.systems : []).slice(0, 12).map(s => system(s || {}, z)); return z;
  };
  const areas = (Array.isArray(g.areas) ? g.areas : []).slice(0, 12).map((a, i) => {
    a = a || {}; const kind = KINDS[a.kind] ? a.kind : 'tent', K = KINDS[kind], o = {id: own(a.id, 'area'), kind, name: text(a.name, `${K.name} ${i + 1}`)};
    o.unit = ['in', 'ft', 'cm'].includes(a.unit) ? a.unit : kind === 'room' ? 'ft' : 'in';
    ['w', 'd', 'h'].forEach((k, n) => { o[k] = num(a[k], ...K[k], K.def[n]); });
    if (kind === 'cabinet') {
      const ch = (Array.isArray(a.chambers) && a.chambers.length ? a.chambers : [{}]).slice(0, Math.max(1, Math.min(4, Math.floor((o.h - 2) / 9)))), room = o.h - 2 - ch.length, want = ch.map(c => num(c && c.h, 8, 108, room / ch.length)), over = want.reduce((x, y) => x + y - 8, 0);
      const tall = Math.abs(over - (room - 8 * ch.length)) < .02 ? [...want] : want.map(v => r2(8 + (over > 0 ? (v - 8) * (room - 8 * ch.length) / over : room / ch.length - 8))); tall[tall.length - 1] = r2(room - tall.slice(0, -1).reduce((x, y) => x + y, 0));
      o.chambers = ch.map((c, n) => fill(c || {}, {id: own(c && c.id, o.id + '-c'), name: text(c && c.name, ch.length < 2 ? 'Main chamber' : n ? n === ch.length - 1 ? 'Bottom chamber' : 'Middle chamber' : 'Top chamber'), w: r2(o.w - 1.5), d: r2(o.d - 2), h: tall[n]}));
    } else {
      if (kind === 'room') {
        const r = a.door || {}, side = ['front', 'back', 'left', 'right', 'none'].includes(r.wall) ? r.wall : 'front', along = side === 'left' || side === 'right' ? o.d : o.w;
        o.door = {wall: side, w: num(r.w, 18, Math.min(96, along - 8), Math.min(32, along - 8)), at: num(r.at, 0, 100, 50)};
        const c = a.notch; o.notch = c && ['bl', 'br', 'fl', 'fr'].includes(c.corner) && +c.w > 0 && +c.d > 0 ? {corner: c.corner, w: num(c.w, 6, o.w - 24, 24), d: num(c.d, 6, o.d - 24, 24)} : null;
      }
      const z = fill(a, {w: o.w - inset(o), d: o.d - inset(o), h: o.h, gone: gone(o)}); o.light = z.light; o.systems = z.systems;
    }
    /* heaters and humidifiers stand outside and blow through a port by a hose, or stand inside.
       Heater sizes default to a 700 W tent heater, humidifiers to an AC Infinity CLOUDFORGE T3 (6 L). */
    for (const [key, D] of Object.entries(DEVICES)) o[key] = (Array.isArray(a[key]) ? a[key] : []).slice(0, 4).map((q, n) => {
      q = q || {}; const wall = WALLS.includes(q.wall) ? q.wall : kind === 'cabinet' ? 'right' : D.wall, /* a cabinet's door swings out on the left */ along = wall === 'left' || wall === 'right' ? o.d : o.w, yes = q.inside === true || q.inside === 'true', no = q.inside === false || q.inside === 'false';
      const mo = key === 'humidifiers' ? (MISTERS[q.model] ? q.model : 'cloudforge') : null, Z = mo ? MISTERS[mo] : D;
      const h = {id: own(q.id, o.id + '-' + D.tag), name: text(q.name, n ? D.word + ' ' + (n + 1) : D.word), inside: yes || (!no && kind === 'room'), wall, w: num(q.w, 3, 40, Z.w), d: num(q.d, 2, 30, Z.d), h: num(q.h, 3, 48, Z.h)};
      if (mo) h.model = mo;
      h.w = Math.min(h.w, along - 2); h.at = num(q.at, 0, 100, 50); h.y = num(q.y, 1, Math.max(1, o.h - 2), Math.min(o.h - 2, D.y)); h.gap = num(q.gap, 0, 120, h.inside ? 1 : D.gap);
      /* in a cabinet with several chambers, each one can have its own: the port moves into that chamber's height */
      if (kind === 'cabinet' && o.chambers.length > 1) {
        const i = o.chambers.findIndex(c => c.id === q.chamber);
        h.chamber = i >= 0 ? q.chamber : '';
        if (i >= 0) { const [lo, hi] = spanOf(o, i); if (q.y === undefined || q.y === '' || h.y < lo + 1 || h.y > hi - 1) h.y = Math.round((lo + hi) / 2); }
      }
      if (key === 'humidifiers') h.vpd = q.vpd === true || q.vpd === 'true' || q.vpd === undefined; /* the current T3 can aim for a VPD as well as a humidity */
      /* what it is set to now, as the grower typed it: humidity %, VPD kPa or temperature °C, and a humidifier's mist level */
      const s = q.set || {}, mode = (key === 'humidifiers' ? ['off', 'rh', 'vpd', 'manual', 'cycle'] : ['off', 'temp', 'vpd']).includes(s.mode) ? s.mode : '';
      const lim = {rh: [30, 95, 60], vpd: [0.2, 3, 1], temp: [5, 40, 20]}[mode];
      h.set = {mode, v: lim ? num(s.v, lim[0], lim[1], lim[2]) : null};
      if (key === 'humidifiers') {
        h.set.level = s.level === '' || s.level == null ? null : Math.round(num(s.level, 1, 10, 5));
        /* cycle mode: minutes running, then minutes paused */
        if (mode === 'cycle') { h.set.run = Math.round(num(s.run, 1, 240, 15)); h.set.pause = Math.round(num(s.pause, 1, 240, 15)); }
        /* how much higher its own probe reads than the hygrometer, in % humidity, from a side-by-side look */
        if (s.off != null && s.off !== '' && Number.isFinite(+s.off)) { h.set.off = Math.round(num(s.off, -30, 30, 0)); h.set.offAt = num(s.offAt, 0, 1e13, 0); }
      }
      return h;
    });
    /* exhaust fans hang inside, near the top of their space, and blow out through a port on one side.
       In a cabinet with several chambers each fan belongs to one chamber: the one chosen, or the bottom (main) one. */
    o.fans = (Array.isArray(a.fans) ? a.fans : []).slice(0, 4).map((q, n) => {
      q = q || {}; const mo = FANS[q.model] ? q.model : 't4', M = FANS[mo], wall = WALLS.includes(q.wall) ? q.wall : 'back';
      const h = {id: own(q.id, o.id + '-fan'), kind: 'fan', name: text(q.name, n ? 'Exhaust fan ' + (n + 1) : 'Exhaust fan'), model: mo, inside: true, wall,
        filter: !(q.filter === false || q.filter === 'false'), at: num(q.at, 0, 100, 50), cfm: Math.round(num(q.cfm, 10, 3000, M.cfm)), watts: Math.round(num(q.watts, 1, 1000, M.watts))};
      let lo = 0, hi = o.h;
      if (kind === 'cabinet' && o.chambers.length > 1) { const i = o.chambers.findIndex(c => c.id === q.chamber), k = i >= 0 ? i : o.chambers.length - 1; h.chamber = o.chambers[k].id; [lo, hi] = spanOf(o, k); }
      /* how high its middle hangs, from the floor: by default just under the top of its space, above the light */
      h.y = num(q.y, lo + 3, Math.max(lo + 3, hi - 2), Math.max(lo + 3, hi - M.dia / 2 - 1.5));
      /* what it is set to: off, a fixed speed (1 to 10), or automatic between a temperature range (°C) and a humidity range (%),
         as on the VIVOSUN GrowHub: above the high end of a range it speeds up, below the low ends it drops to its slowest speed.
         Either range may be left out, and either end of one. Settings saved in 2.38 had one target; it becomes the high end. */
      const st = q.set || {}, old = st.mode === 'temp' || st.mode === 'rh' || st.mode === 'vpd', mode = old ? 'auto' : FAN_MODES.includes(st.mode) ? st.mode : '';
      h.set = {mode};
      if (mode === 'speed') h.set.level = Math.round(num(st.level, 1, 10, 5));
      if (mode === 'auto') {
        const end = (v, a, b) => v === '' || v == null || !Number.isFinite(+v) ? null : Math.round(Math.min(b, Math.max(a, +v)) * 10) / 10;
        const pair = (r, a, b) => { if (!Array.isArray(r)) return null; let x = end(r[0], a, b), y = end(r[1], a, b); if (x != null && y != null && x > y) [x, y] = [y, x]; return x == null && y == null ? null : [x, y]; };
        h.set.t = pair(Array.isArray(st.t) ? st.t : st.mode === 'temp' && st.v != null ? [+st.v - 3, +st.v] : null, 0, 45);
        h.set.rh = pair(Array.isArray(st.rh) ? st.rh : st.mode === 'rh' && st.v != null ? [+st.v - 10, +st.v] : null, 5, 99);
        h.set.lo = st.lo === '' || st.lo == null ? null : Math.round(num(st.lo, 0, 10, 2)); h.set.hi = st.hi === '' || st.hi == null ? null : Math.round(num(st.hi, 1, 10, 10));
      }
      return h;
    });
    return o;
  });
  return {v: 1, name: text(g.name, 'GrowDouble', 30), areas};
}

/* every chamber of every area, top first. A tent or room is its own single zone. */
/* the height a cabinet's chamber spans, from the floor: chambers are listed top first, under the cabinet's top */
const spanOf = (a, i) => { let top = a.h; for (let k = 0; k < i; k++) top -= a.chambers[k].h; return [Math.max(0, top - a.chambers[i].h), top]; };
/* the places a hygrometer can be: every area, and each chamber of a cabinet with more than one */
const spaces = g => g.areas.flatMap(a => [{key: a.id, name: a.name, area: a, lvl: null}, ...(a.kind === 'cabinet' && a.chambers.length > 1 ? a.chambers.map((c, i) => ({key: a.id + '/' + c.id, name: a.name + ', ' + c.name, area: a, lvl: i})) : [])]);
const zones = a => a.kind === 'cabinet' ? a.chambers.map((c, i) => ({...c, area: a, lvl: i})) : [{id: a.id, name: a.name, w: a.w - inset(a), d: a.d - inset(a), h: a.h, light: a.light, systems: a.systems, area: a, lvl: 0}];

/* every growing system with its sites, numbered from the back left to the front right */
function systems(g) {
  const out = [];
  for (const a of g.areas) for (const z of zones(a)) z.systems.forEach((s, i) => {
    const D = SYSTEMS[s.type], sx = s.w / s.cols, sz = s.d / s.rows, sites = [];
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) sites.push({n: sites.length + 1, x: (c - (s.cols - 1) / 2) * sx, z: (r - (s.rows - 1) / 2) * sz});
    const where = a.kind === 'cabinet' && a.chambers.length > 1 ? (g.areas.length > 1 ? a.name + ', ' : '') + z.name : a.name;
    out.push({...s, unit: a.id, lvl: z.lvl, leaf: D.leaf, begin: D.begin, word: D.word, soil: !!D.soil, rad: Math.max(.7, s.cup * (s.type === 'pots' || s.type === 'tray' ? .42 : .58)), sites, place: z.systems.length > 1 ? `${where}, ${s.name}` : where, label: s.name});
  });
  /* two systems with the same label would be confusing in menus */
  const n = {}; for (const s of out) { n[s.place] = (n[s.place] || 0) + 1; s.k = n[s.place]; } for (const s of out) if (n[s.place] > 1) s.place += ' ' + s.k; return out;
}

/* the room's outline on the floor, clockwise from the back left, with the cut-out corner of an L-shaped room */
function outline(a) {
  const X = a.w / 2, Z = a.d / 2, c = a.notch, p = [];
  const corner = (k, x, z, first) => { if (!c || c.corner !== k) return p.push([x, z]); const ix = x - Math.sign(x) * c.w, iz = z - Math.sign(z) * c.d; first === 'z' ? p.push([x, iz], [ix, iz], [ix, z]) : p.push([ix, z], [ix, iz], [x, iz]); };
  corner('bl', -X, -Z, 'z'); corner('br', X, -Z, 'x'); corner('fr', X, Z, 'z'); corner('fl', -X, Z, 'x'); return p;
}
/* where the door is: its wall runs from a to b along the outline, and the opening starts `from` inches along it */
function doorOf(a) {
  if (!a.door || a.door.wall === 'none') return null;
  const p = outline(a), X = a.w / 2, Z = a.d / 2, on = {back: q => q[1] === -Z, front: q => q[1] === Z, left: q => q[0] === -X, right: q => q[0] === X}[a.door.wall];
  const i = p.findIndex((q, k) => on(q) && on(p[(k + 1) % p.length])); if (i < 0) return null;
  const A = p[i], B = p[(i + 1) % p.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]), w = Math.min(a.door.w, L - 4), at = a.door.wall === 'front' || a.door.wall === 'left' ? 100 - a.door.at : a.door.at;
  return {i, A, B, L, w, from: 2 + (L - 4 - w) * at / 100};
}

/* "12' 6\"", "12.5 ft", "380 cm", "3.8 m" or a plain number in the chosen unit */
const UNIT = {in: 1, ft: 12, cm: 1 / 2.54};
function parseLen(s, unit) {
  const t = String(s).trim().toLowerCase().replace(/,/g, '.').replace(/[”″]|''/g, '"').replace(/[’′]/g, "'"); let m;
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:'|ft\.?|feet|foot)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in\.?|inch|inches)?)?$/.exec(t))) return r2(+m[1] * 12 + (+m[2] || 0));
  if (!(m = /^(\d+(?:\.\d+)?)\s*("|in\.?|inch|inches|cm|mm|m)?$/.exec(t))) return null;
  return r2(+m[1] * (m[2] ? m[2] === 'cm' ? 1 / 2.54 : m[2] === 'mm' ? 1 / 25.4 : m[2] === 'm' ? 39.3701 : 1 : UNIT[unit] || 1));
}
const sayLen = (v, unit) => { if (unit === 'cm') return Math.round(v * 2.54) + ' cm'; if (unit !== 'ft') return Math.round(v * 10) / 10 + ' in'; let f = Math.floor(v / 12 + 1e-6), i = Math.round((v - f * 12) * 10) / 10; if (i >= 12) { f++; i = 0; } return i > 0 ? `${f} ft ${i} in` : f + ' ft'; };
const boxLen = (v, unit) => unit === 'cm' ? String(Math.round(v * 2.54 * 10) / 10) : unit !== 'ft' ? String(Math.round(v * 100) / 100) : sayLen(v, 'ft').replace(' ft', "'").replace(' in', '"');

/* set the growing systems side by side in rows, so they don't start on top of each other */
function spread(list, w, d) {
  const gap = 3, rows = []; let row = null;
  for (const s of list) { if (!row || row.w + gap + s.w > w) rows.push(row = {w: -gap, d: 0, l: []}); row.l.push(s); row.w += gap + s.w; row.d = Math.max(row.d, s.d); }
  const D = rows.reduce((n, r) => n + r.d, 0), free = Math.max(0, d - D) / (rows.length + 1); let z = -d / 2;
  for (const r of rows) { z += free; let x = -r.w / 2; for (const s of r.l) { s.x = r2(x + s.w / 2); s.z = r2(z + r.d / 2); x += s.w + gap; } z += r.d; }
  return list;
}
/* the first free spot for one more system, from the back left; the middle if the floor is full */
function place(list, s, w, d) {
  const hit = (x, z) => list.some(o => Math.abs(o.x - x) < (o.w + s.w) / 2 + 2 && Math.abs(o.z - z) < (o.d + s.d) / 2 + 2), X = (w - s.w) / 2, Z = (d - s.d) / 2;
  let best = null; for (let z = -Z; z <= Z + .01; z += Math.max(1, Z / 12)) for (let x = -X; x <= X + .01; x += Math.max(1, X / 12)) if (!hit(x, z)) { const far = x * x + z * z; if (!best || far < best.far) best = {x, z, far}; }
  s.x = best ? r2(best.x) : 0; s.z = best ? r2(best.z) : 0; return s;
}
const example = () => normalize({name: 'Example Garden', areas: [
  {id: 'room', kind: 'room', name: 'Grow room', w: 144, d: 120, h: 96, door: {wall: 'front', w: 32, at: 88}, light: {type: 'panel', cols: 2, rows: 1, w: 40, d: 24, y: 74}, systems: spread([{id: 'pots', type: 'pots', name: 'Fabric pots', cols: 3, rows: 2, w: 54, d: 34, cup: 13, h: 11}, {id: 'table', type: 'tray', name: 'Flood table', cols: 4, rows: 2, w: 48, d: 24}], 120, 70)},
  {id: 'tent', kind: 'tent', name: 'Veg tent', w: 48, d: 24, h: 72, systems: [{id: 'tank', type: 'tank', name: 'DWC tote', cols: 4, rows: 2, w: 24, d: 14}]},
  {id: 'cabinet', kind: 'cabinet', name: 'Clone cabinet', w: 24, d: 18, h: 60, chambers: [{id: 'cabinet-c1', h: 16, light: {type: 'bars', cols: 1, rows: 3, w: 16}, systems: [{id: 'cloner', type: 'cloner', w: 14, d: 11, h: 6}]}, {id: 'cabinet-c2', h: 40, systems: [{id: 'nft', type: 'tank', name: 'Small reservoir', cols: 2, rows: 2, w: 14, d: 12, h: 9}]}]}
]});
return {KINDS, SYSTEMS, LIGHTS, LOOKS, parseSize, parseLen, sayLen, boxLen, normalize, zones, systems, spaces, spanOf, WALLS, DEVICES, MISTERS, FANS, FAN_MODES, outline, gone, doorOf, spread, place, example};
});
