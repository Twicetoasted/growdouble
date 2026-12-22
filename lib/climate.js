/* Climate targets and hints from hygrometer readings. Used by the screens (as /climate.js) and by the tests.
   The ranges are common grow-guide numbers for air VPD, the same kind of VPD a hygrometer shows. They are starting points, not rules. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.GC = make(); })(this, function () {
  'use strict';
  const svp = t => 0.61078 * Math.pow(10, 7.5 * t / (237.3 + t)); /* kPa, t in °C */
  const vpd = (t, h) => svp(t) * (1 - h / 100);
  const rhFor = (t, v) => 100 * (1 - v / svp(t)); /* the humidity that gives VPD v at temperature t */
  const dew = (t, h) => { const a = 17.62, b = 243.12, g = Math.log(Math.max(1, h) / 100) + a * t / (b + t); return b * g / (a - g); };

  /* day and night are °C while the lights are on and off */
  const TARGETS = {
    seed: {name: 'seedlings', vpd: [0.4, 0.8], day: [22, 26], night: [20, 24], rh: [65, 80]},
    clone: {name: 'clones', vpd: [0.4, 0.8], day: [22, 26], night: [20, 24], rh: [70, 85]},
    veg: {name: 'vegetative growth', vpd: [0.8, 1.2], day: [22, 28], night: [18, 24], rh: [55, 70]},
    flower: {name: 'early flowering', vpd: [1.0, 1.5], day: [20, 26], night: [17, 22], rh: [45, 60], nightRh: 60},
    late: {name: 'late flowering', vpd: [1.2, 1.6], day: [18, 24], night: [16, 21], rh: [35, 50], nightRh: 55},
    fruit: {name: 'fruiting', vpd: [0.8, 1.2], day: [21, 27], night: [16, 21], rh: [50, 70], nightRh: 70}
  };
  const ORDER = ['clone', 'seed', 'veg', 'fruit', 'flower', 'late'];
  const DAY = 864e5;

  /* the stage to aim for in a space: the most common one, and the more delicate one on a tie.
     Flowering counts as late from week 6, the way most strains ripen. */
  function stageOf(plants, now) {
    const n = {};
    for (const p of plants) {
      let k = TARGETS[p.stage] ? p.stage : 'veg';
      if (k === 'flower') { const d = (p.log || []).filter(e => e.k === 'stage' && e.to === 'flower').map(e => e.d).sort().pop(); if (d && (now - new Date(d + 'T00:00')) / (7 * DAY) >= 6) k = 'late'; }
      n[k] = (n[k] || 0) + 1;
    }
    const ks = Object.keys(n).sort((a, b) => n[b] - n[a] || ORDER.indexOf(a) - ORDER.indexOf(b));
    return {key: ks[0] || null, mixed: ks.length > 1 ? ks : null};
  }

  /* lights on and off as "HH:MM". The same time for both means they never go off. */
  const mins = s => { const m = /^(\d\d):(\d\d)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function lit(at, lights) {
    if (!lights) return true; const on = mins(lights.on), off = mins(lights.off); if (on === null || off === null || on === off) return true;
    const d = new Date(at), m = d.getHours() * 60 + d.getMinutes(); return on < off ? m >= on && m < off : m >= on || m < off;
  }
  const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  const r5 = v => Math.round(v / 5) * 5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* pts: readings of the last day, oldest first, {at, t, h, vpd} in °C, % and kPa.
     o: {stage, lights, humidifier, heater, vpdMode, now, deg: °C → text, diff: a °C difference → text} */
  function review(pts, o) {
    const T = TARGETS[o.stage] || TARGETS.veg, now = o.now || Date.now(), deg = o.deg || (c => Math.round(c) + '°C'), diff = o.diff || (c => c.toFixed(1) + ' °C'), out = {target: T, stage: o.stage || 'veg', notes: []};
    const P = pts.filter(p => p.t != null && p.h != null && p.at > now - DAY); out.n = P.length;
    if (P.length < 6) return out;
    const day = P.filter(p => lit(p.at, o.lights)), night = P.filter(p => !lit(p.at, o.lights)), use = day.length >= 6 ? day : P;
    const V = p => p.vpd != null ? p.vpd : vpd(p.t, p.h);
    out.day = day.length ? {t: avg(day.map(p => p.t)), h: avg(day.map(p => p.h)), v: avg(day.map(V))} : null;
    out.night = night.length ? {t: avg(night.map(p => p.t)), h: avg(night.map(p => p.h)), v: avg(night.map(V)), lo: Math.min(...night.map(p => p.t)), hiH: Math.max(...night.map(p => p.h))} : null;
    out.lo = Math.min(...P.map(p => p.t)); out.hi = Math.max(...P.map(p => p.t));
    out.inRange = Math.round(100 * use.filter(p => V(p) >= T.vpd[0] && V(p) <= T.vpd[1]).length / use.length);
    const tDay = out.day ? out.day.t : avg(P.map(p => p.t)), mid = (T.vpd[0] + T.vpd[1]) / 2, vNow = out.day ? out.day.v : avg(P.map(V));
    /* what to set a humidifier to: the humidity that gives the middle of the VPD range at the usual lights-on temperature */
    out.set = {rh: clamp(r5(rhFor(tDay, mid)), 35, 95), vpd: mid.toFixed(1), at: tDay};
    const add = (level, t, d) => out.notes.push({level, t, d}), kpa = v => v.toFixed(2) + ' kPa';
    if (vNow > T.vpd[1] + 0.05) add(o.humidifier ? 'warn' : 'bad', 'The air is too dry', `VPD averaged ${kpa(vNow)} with the lights on, above the ${T.vpd[0]}–${T.vpd[1]} kPa range for ${T.name}. ` + (o.humidifier ? `Set ${o.humidifier} to ${out.set.rh}% humidity${o.vpdMode ? ` or a VPD of ${out.set.vpd} kPa` : ''}. If it is already there, raise its mist level or check its tank.` : `Raising humidity to about ${out.set.rh}% would bring it into range.`));
    else if (vNow < T.vpd[0] - 0.05) add('warn', 'The air is too humid', `VPD averaged ${kpa(vNow)} with the lights on, below the ${T.vpd[0]}–${T.vpd[1]} kPa range for ${T.name}. ` + (o.humidifier ? `Turn ${o.humidifier} down to ${out.set.rh}% or lower. A humidifier can't remove moisture, so if it is idle, add air flow or exhaust.` : 'More air flow or exhaust would help.'));
    if (out.night && T.nightRh && out.night.hiH > T.nightRh + 2) add('bad', 'Mold risk at night', `Humidity reached ${Math.round(out.night.hiH)}% with the lights off. Keep it under ${T.nightRh}% in ${T.name}${o.humidifier ? `, for example by turning ${o.humidifier} down or off at night` : ''}.`);
    if (out.night) { const d = out.night.t - dew(out.night.t, out.night.hiH); if (d < 2) add('bad', 'Water may condense at night', `The air came within ${diff(d)} of its dew point. Leaves and walls can get wet. Lower the humidity or keep the night a little warmer.`); }
    const nLo = out.night ? out.night.lo : out.lo;
    if (nLo < T.night[0] - 1) add(o.heater ? 'warn' : 'bad', 'Too cold at night', `It dropped to ${deg(nLo)}. For ${T.name}, keep it above ${deg(T.night[0])}.` + (o.heater ? ` Set ${o.heater} to hold ${deg(T.night[0] + 1)}.` : ''));
    if (out.hi > T.day[1] + 2) add('warn', 'Too hot with the lights on', `It reached ${deg(out.hi)}. For ${T.name}, aim for ${deg(T.day[0])}–${deg(T.day[1])}. Raise the light, dim it, or add exhaust.`);
    if (out.day && out.night && out.day.t - out.night.t > 8) add('warn', 'Big swing between day and night', `${deg(out.day.t)} with the lights on and ${deg(out.night.t)} off. A drop of more than ${diff(8)} can stress plants.`);
    return out;
  }

  /* a sentence that links a colour warning to the climate of the last day */
  function withColor(title, r, deg) {
    if (!r || !r.day) return ''; const T = r.target, t = title.toLowerCase(), v = r.day.v;
    if (/brown/.test(t) && v > T.vpd[1]) return ` The air has also been dry (VPD ${v.toFixed(2)} kPa), which can crisp leaf edges too.`;
    if (/purple/.test(t) && r.night && r.night.lo < 16) return ` Nights here reached ${deg(r.night.lo)}, cold enough to cause it.`;
    if (/new growth|upper/.test(t) && r.hi > T.day[1] + 2) return ` It reached ${deg(r.hi)} with the lights on, so heat near the top may be part of it.`;
    if (/paler|less of the photo|droop/.test(t) && v > T.vpd[1] + 0.3) return ` VPD has been high (${v.toFixed(2)} kPa), so the plants may be losing water faster than they take it up.`;
    if (/paler|less of the photo|droop/.test(t) && v < T.vpd[0] - 0.2) return ` VPD has been low (${v.toFixed(2)} kPa), so the roots may be slow to take up feed.`;
    return '';
  }

  return {svp, vpd, rhFor, dew, TARGETS, stageOf, lit, review, withColor};
});
