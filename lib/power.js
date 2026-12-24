/* Electricity: what the lights, heaters, humidifiers, pumps and fans cost to run, from their watts and how long they run,
   at the average home electricity price for the state a ZIP code is in, or at the price on your own bill.
   Shared by the server (summaries) and the screens. Everything is an estimate: say so wherever it shows. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./garden.js'));
  else root.GP = make(root.Garden);
})(typeof self !== 'undefined' ? self : this, function (GD) {
  'use strict';
  /* Average residential price, cents per kWh, October 2026 (preliminary), from the U.S. Energy Information Administration,
     Electric Power Monthly, Table 5.6.A: https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a */
  const MONTH = 'October 2026', SOURCE = 'U.S. Energy Information Administration';
  const RATES = {AL: 16.80, AK: 28.54, AZ: 15.46, AR: 13.84, CA: 32.78, CO: 17.04, CT: 25.26, DE: 19.90, DC: 26.66, FL: 15.38, GA: 15.11, HI: 49.68, ID: 13.25,
    IL: 19.95, IN: 18.14, IA: 14.45, KS: 15.45, KY: 14.17, LA: 13.50, ME: 30.44, MD: 22.20, MA: 30.94, MI: 22.84, MN: 15.80, MS: 15.34, MO: 13.46, MT: 15.12,
    NE: 13.73, NV: 13.77, NH: 29.24, NJ: 23.36, NM: 16.15, NY: 28.59, NC: 16.77, ND: 13.42, OH: 19.77, OK: 14.66, OR: 16.37, PA: 22.14, RI: 34.22, SC: 16.95,
    SD: 15.75, TN: 13.21, TX: 16.17, UT: 12.78, VT: 25.77, VA: 17.89, WA: 15.04, WV: 16.76, WI: 18.94, WY: 15.75};
  const NAMES = {AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida',
    GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
    MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
    NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
    RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
    WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'};
  /* the first three digits of a ZIP code give its state */
  const ZIP3 = [[5, 5, 'NY'], [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'], [39, 49, 'ME'], [50, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'], [100, 149, 'NY'], [150, 196, 'PA'],
    [197, 199, 'DE'], [200, 200, 'DC'], [201, 201, 'VA'], [202, 205, 'DC'], [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'], [270, 289, 'NC'], [290, 299, 'SC'],
    [300, 319, 'GA'], [320, 349, 'FL'], [350, 369, 'AL'], [370, 385, 'TN'], [386, 397, 'MS'], [398, 399, 'GA'], [400, 427, 'KY'], [430, 459, 'OH'], [460, 479, 'IN'],
    [480, 499, 'MI'], [500, 528, 'IA'], [530, 549, 'WI'], [550, 567, 'MN'], [569, 569, 'DC'], [570, 577, 'SD'], [580, 588, 'ND'], [590, 599, 'MT'], [600, 629, 'IL'],
    [630, 658, 'MO'], [660, 679, 'KS'], [680, 693, 'NE'], [700, 714, 'LA'], [716, 729, 'AR'], [730, 732, 'OK'], [733, 733, 'TX'], [734, 749, 'OK'], [750, 799, 'TX'],
    [800, 816, 'CO'], [820, 831, 'WY'], [832, 838, 'ID'], [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [885, 885, 'TX'], [889, 898, 'NV'], [900, 961, 'CA'],
    [967, 968, 'HI'], [970, 979, 'OR'], [980, 994, 'WA'], [995, 999, 'AK']];
  function stateOf(zip) {
    const m = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(String(zip || '')); if (!m) return null;
    const p = +m[1].slice(0, 3), r = ZIP3.find(([a, b]) => p >= a && p <= b); return r ? r[2] : null;
  }
  /* the price used: your own, or your state's average */
  function rate(P) {
    P = P || {}; const own = +P.own, st = stateOf(P.zip);
    if (own > 0 && own < 200) return {cents: own, own: true, state: st, name: st ? NAMES[st] : ''};
    if (st && RATES[st]) return {cents: RATES[st], own: false, state: st, name: NAMES[st], month: MONTH, source: SOURCE};
    return null;
  }
  const n = (v, lo, hi) => { v = +v; return Number.isFinite(v) && v >= lo && v <= hi ? v : 0; };
  /* hours between two "06:00" times, going past midnight */
  const span = (on, off) => { const m = t => { const x = /^(\d\d):(\d\d)$/.exec(t || ''); return x ? +x[1] * 60 + +x[2] : null; }; const a = m(on), b = m(off); if (a === null || b === null) return null; const d = ((b - a) + 1440) % 1440; return (d || 1440) / 60; };
  /* every place that uses power, with what's in it. lightsOf(key) gives {on, off} from the cameras, or null. */
  function places(g, lightsOf) {
    /* a cabinet with more than one chamber is counted chamber by chamber */
    const sp = GD.spaces(g).filter(s => !(s.lvl === null && s.area.kind === 'cabinet' && (s.area.chambers || []).length > 1));
    return sp.map(s => {
      const a = s.area, lvl = s.lvl, here = q => lvl === null || roomOf(a, q) === lvl;
      const L = lightsOf ? lightsOf(s.key) : null, hasLight = lvl === null ? (a.light && a.light.type !== 'none') : !!(a.chambers[lvl] && a.chambers[lvl].light && a.chambers[lvl].light.type !== 'none');
      return {key: s.key, name: s.name, area: a.id, light: hasLight, hours: L ? span(L.on, L.off) : null,
        devices: [...(a.heaters || []).filter(here).map(d => ({...d, kind: 'heater'})), ...(a.humidifiers || []).filter(here).map(d => ({...d, kind: 'humidifier'})), ...(a.fans || []).filter(here).map(d => ({...d, kind: 'fan'}))]};
    });
  }
  function roomOf(a, q) {
    if (a.kind !== 'cabinet') return 0; const c = a.chambers || [], last = c.length - 1, set = c.findIndex(x => x.id === q.chamber); if (set >= 0) return set; if (q.inside) return last;
    let top = a.h; for (let i = 0; i <= last; i++) { if (q.y >= top - c[i].h) return i; top -= c[i].h; } return last;
  }
  /* kWh and cost a day for each place. P: {zip, own, light: {key: {w, hours}}, dev: {id: {w, pct}}, extra: {key: {pump, fan, other}}} */
  function compute(g, P, lightsOf) {
    P = P || {}; const R = rate(P), cents = R ? R.cents : 0, out = [];
    for (const pl of places(g, lightsOf)) {
      const parts = [], Lw = ((P.light || {})[pl.key] || {});
      if (pl.light) { const w = n(Lw.w, 0, 5000), h = n(Lw.hours, 0, 24) || pl.hours || 18; if (w) parts.push({name: 'Light', w, hours: h}); }
      for (const d of pl.devices) { const s = (P.dev || {})[d.id] || {}, w = n(s.w, 0, 5000) || (d.kind === 'fan' && (s.w === undefined || s.w === '') ? n(d.watts, 0, 5000) : 0), pct = s.pct === undefined || s.pct === '' ? (d.kind === 'heater' ? 30 : d.kind === 'fan' ? 60 : 50) : n(s.pct, 0, 100); if (w) parts.push({name: d.name || (d.kind === 'heater' ? 'Heater' : d.kind === 'fan' ? 'Exhaust fan' : 'Humidifier'), w, hours: 24 * pct / 100, pct}); }
      const x = (P.extra || {})[pl.key] || {};
      for (const [k, name] of [['pump', 'Pumps'], ['fan', 'Fans'], ['other', 'Other']]) { const w = n(x[k], 0, 5000); if (w) parts.push({name, w, hours: 24}); }
      for (const p of parts) { p.kwh = p.w * p.hours / 1000; p.cost = p.kwh * cents / 100; }
      const kwh = parts.reduce((s, p) => s + p.kwh, 0);
      out.push({key: pl.key, name: pl.name, area: pl.area, light: pl.light, hours: pl.hours, devices: pl.devices, parts, kwh, cost: kwh * cents / 100});
    }
    const kwh = out.reduce((s, p) => s + p.kwh, 0);
    return {rate: R, places: out, kwh, cost: kwh * cents / 100};
  }
  /* a plant's share of its place's cost, for the days it has been growing. today and the dates are "YYYY-MM-DD". */
  const days = (a, b) => Math.max(0, Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5));
  function plantCost(C, g, plants, id, today) {
    const p = plants[id]; if (!p || !C || !C.rate) return null;
    const sys = GD.systems(g).find(r => r.id === p.res); if (!sys) return null;
    const a = g.areas.find(a => a.id === sys.unit), key = a && a.kind === 'cabinet' && a.chambers.length > 1 && a.chambers[sys.lvl] ? a.id + '/' + a.chambers[sys.lvl].id : sys.unit;
    const place = C.places.find(x => x.key === key); if (!place || !place.cost) return null;
    const ids = new Set(GD.systems(g).filter(r => { const b = g.areas.find(b => b.id === r.unit), k = b && b.kind === 'cabinet' && b.chambers.length > 1 && b.chambers[r.lvl] ? b.id + '/' + b.chambers[r.lvl].id : r.unit; return k === key; }).map(r => r.id));
    const share = Math.max(1, Object.values(plants).filter(q => q.status === 'active' && ids.has(q.res)).length);
    const from = p.start && /^\d{4}-\d\d-\d\d$/.test(p.start) ? p.start : today, to = p.status !== 'active' && p.ended ? p.ended : today, d = Math.max(1, days(from, to));
    return {cost: place.cost / share * d, days: d, share, place: place.name};
  }
  const money = v => v >= 100 ? '$' + String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '$' + v.toFixed(2);
  return {MONTH, SOURCE, RATES, NAMES, stateOf, rate, span, places, compute, plantCost, money};
});
