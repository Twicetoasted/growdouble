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
    const T = o.target || TARGETS[o.stage] || TARGETS.veg, now = o.now || Date.now(), deg = o.deg || (c => Math.round(c) + '°C'), diff = o.diff || (c => c.toFixed(1) + ' °C'), out = {target: T, stage: o.stage || 'veg', notes: []};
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
    const H = o.humSet && o.humSet.mode ? o.humSet : null, G = o.heatSet && o.heatSet.mode ? o.heatSet : null, F = o.fan && o.fanSet && o.fanSet.mode ? o.fanSet : null;
    if (!H && vNow > T.vpd[1] + 0.05) add(o.humidifier ? 'warn' : 'bad', 'The air is too dry', `VPD averaged ${kpa(vNow)} with the lights on, above the ${T.vpd[0]}–${T.vpd[1]} kPa range for ${T.name}. ` + (o.humidifier ? `Set ${o.humidifier} to ${out.set.rh}% humidity${o.vpdMode ? ` or a VPD of ${out.set.vpd} kPa` : ''}. If it is already there, raise its mist level or check its tank.` : `Raising humidity to about ${out.set.rh}% would bring it into range.`));
    else if (!H && !F && vNow < T.vpd[0] - 0.05) add('warn', 'The air is too humid', `VPD averaged ${kpa(vNow)} with the lights on, below the ${T.vpd[0]}–${T.vpd[1]} kPa range for ${T.name}. ` + (o.humidifier ? `Turn ${o.humidifier} down to ${out.set.rh}% or lower. A humidifier can't remove moisture, so if it is idle, ${o.fan ? `let ${o.fan} run faster` : 'add air flow or exhaust'}.` : o.fan ? `Let ${o.fan} run faster, or set it to a VPD target as suggested.` : 'More air flow or exhaust would help.'));
    if (out.night && T.nightRh && out.night.hiH > T.nightRh + 2) add('bad', 'Mold risk at night', `Humidity reached ${Math.round(out.night.hiH)}% with the lights off. Keep it under ${T.nightRh}% in ${T.name}${o.humidifier ? `, for example by turning ${o.humidifier} down or off at night` : ''}${o.fan ? `${o.humidifier ? ', and' : ', for example by'} giving ${o.fan} a higher slowest speed so it keeps pulling damp air out with the lights off` : ''}.`);
    if (out.night) { const d = out.night.t - dew(out.night.t, out.night.hiH); if (d < 2) add('bad', 'Water may condense at night', `The air came within ${diff(d)} of its dew point. Leaves and walls can get wet. Lower the humidity or keep the night a little warmer.`); }
    const nLo = out.night ? out.night.lo : out.lo;
    if (!G && nLo < T.night[0] - 1) add(o.heater ? 'warn' : 'bad', 'Too cold at night', `It dropped to ${deg(nLo)}. For ${T.name}, keep it above ${deg(T.night[0])}.` + (o.heater ? ` Set ${o.heater} to hold ${deg(T.night[0] + 1)}.` : ''));
    if (out.hi > T.day[1] + 2 && !(F && F.mode === 'temp')) add('warn', 'Too hot with the lights on', `It reached ${deg(out.hi)}. For ${T.name}, aim for ${deg(T.day[0])}–${deg(T.day[1])}. Raise the light, dim it, or ${o.fan ? `let ${o.fan} run faster` : 'add exhaust'}.`);
    if (out.day && out.night && out.day.t - out.night.t > 8) add('warn', 'Big swing between day and night', `${deg(out.day.t)} with the lights on and ${deg(out.night.t)} off. A drop of more than ${diff(8)} can stress plants.`);
    tune(out, o, H, G, {T, vNow, tDay, nLo, mid, deg, add, kpa});
    fan(out, o, H, G, F, {T, vNow, tDay, nLo, deg, add, kpa});
    more(out, o, {T, P, day, vNow, tDay, deg, add, kpa, V});
    return out;
  }

  /* advice that starts from what the heater and humidifier are set to now.
     A humidifier in VPD mode runs while VPD is above its target. A heater in VPD mode runs while VPD is below its target,
     because warm air is drier. A humidifier set to a humidity runs while the humidity is below it. */
  function tune(out, o, H, G, c) {
    const {T, vNow, tDay, nLo, mid, deg, add, kpa} = c, lo = T.vpd[0], hi = T.vpd[1], dry = vNow > hi + 0.05, wet = vNow < lo - 0.05, f1 = v => (+v).toFixed(1);
    const dRH = out.day ? out.day.h : null, both = H && G && H.mode === 'vpd' && G.mode === 'vpd', R = out.set.rh;
    /* its own probe may read higher or lower than the hygrometer: set it so the hygrometer lands in range */
    const off = H && H.off ? H.off : 0, devV = m => vpd(tDay, Math.min(99, rhFor(tDay, m) + off)), realV = v => vpd(tDay, Math.max(1, rhFor(tDay, v) - off));
    const Rd = Math.max(30, Math.min(95, R + off)), allow = off ? ` This allows for its own probe reading ${Math.abs(off)}% ${off > 0 ? 'higher' : 'lower'} than the hygrometer.` : '';
    const humV = f1(devV(both ? hi - 0.1 : mid)), heatV = f1(lo + 0.1), hn = o.humidifier || 'The humidifier', gn = o.heater || 'The heater', rng = `${lo}–${hi} kPa for ${T.name}`;
    const tips = `Raise its mist level${H && H.level ? ` (now ${H.level})` : ''}, refill and clean it, check that the hose or mist reaches the space, and close open vents or slow the exhaust.`;
    out.rec = {
      hum: o.humidifier ? (H && H.mode === 'vpd' ? {mode: 'vpd', v: +humV} : {mode: 'rh', v: Rd}) : null,
      heat: o.heater ? (G && G.mode === 'vpd' ? {mode: 'vpd', v: +heatV} : {mode: 'temp', v: T.night[0] + 1}) : null
    };
    if (H && H.mode === 'off' && dry) add('bad', 'The air is too dry', `VPD averaged ${kpa(vNow)} with the lights on, above ${rng}, and ${hn} is off. Turn it on at ${Rd}% humidity${o.vpdMode ? ` or a VPD of ${humV} kPa` : ''}.${allow}`);
    if (H && H.mode === 'rh') {
      const X = H.v;
      if (dry) {
        if (dRH != null && dRH < X - off - 5) add('warn', `${hn} isn’t keeping up`, `It’s set to ${X}%, but the humidity averaged ${Math.round(dRH)}% with the lights on and VPD ${kpa(vNow)}, above ${rng}. ${tips}${X < Rd ? ` Then raise the setting to ${Rd}%.` : ''}${allow}`);
        else add('warn', 'Raise the humidifier setting', `${hn} reaches its ${X}%, but VPD is still ${kpa(vNow)}, above ${rng}. Set it to ${Math.max(Rd, Math.min(95, X + 5))}%.${allow}`);
      } else if (wet) {
        if (X > Rd + 2) add('warn', 'Lower the humidifier setting', `At ${X}% ${hn} keeps VPD at ${kpa(vNow)}, below ${rng}. Set it to ${Rd}%.${allow}`);
        else add('warn', 'The air is too humid', `VPD averaged ${kpa(vNow)}, below ${rng}. ${hn} is set to ${X}%, lower than the air already is, so the moisture comes from elsewhere. Add exhaust or air flow, or warm the space a little.`);
      } else if (Math.abs(X - Rd) >= 10) add('info', 'Humidifier setting', `In range now. ${Rd}% would keep VPD in the middle of the range at ${deg(tDay)}.${allow}`);
    }
    if (H && H.mode === 'vpd') {
      const V = H.v;
      if (dry) {
        if (vNow > realV(V) + 0.15) add('warn', `${hn} isn’t keeping up`, `Its VPD target is ${f1(V)} kPa, but VPD averaged ${kpa(vNow)} with the lights on, above ${rng}. ${tips}${V > hi ? ` Also lower its target to ${humV} kPa.` : ''}`);
        else add('warn', 'Lower the humidifier’s VPD target', `${hn} holds about ${f1(V)} kPa, above ${rng}. Set it to ${humV} kPa.${allow}`);
      } else if (wet) {
        if (realV(V) < lo) add('warn', 'Raise the humidifier’s VPD target', `At ${f1(V)} kPa ${hn} adds moisture until VPD falls to ${f1(V)}, below ${rng}. Set it to ${humV} kPa.`);
        else add('warn', 'The air is too humid', `VPD averaged ${kpa(vNow)}, below ${rng}. ${hn} only runs above ${f1(V)} kPa, so the moisture comes from elsewhere. Add exhaust or air flow, or warm the space a little.`);
      } else if (realV(V) < lo || realV(V) > hi) add('info', 'Humidifier setting', `In range now, but its target of ${f1(V)} kPa is outside ${rng}. ${humV} kPa would hold it there.${allow}`);
    }
    /* a fixed mist level: it can't follow the temperature, so suggest a level and Auto */
    if (H && H.mode === 'manual') {
      const L = H.level, auto = `Auto at ${Rd}% humidity${o.vpdMode ? ` or a VPD of ${humV} kPa` : ''}`;
      if (dry) add('warn', 'Raise the mist level', `${hn} runs at a fixed level${L ? ` (${L})` : ''} and VPD averaged ${kpa(vNow)}, above ${rng}. Raise it${L ? ` to ${Math.min(10, L + 2)}` : ''}, or switch it to ${auto}, so it adjusts by itself.${allow}`);
      else if (wet) add('warn', 'Lower the mist level', `${hn} runs at a fixed level${L ? ` (${L})` : ''} and VPD averaged ${kpa(vNow)}, below ${rng}. Lower it${L ? ` to ${Math.max(1, L - 2)}` : ''}, or switch it to ${auto}.${allow}`);
      else add('info', 'Humidifier setting', `In range now on a fixed level. ${auto} would hold it steadier as the temperature changes.${allow}`);
    }
    /* cycle mode: so many minutes on, so many off */
    if (H && H.mode === 'cycle') {
      const r = H.run, p = H.pause, now = `${hn} cycles ${r} min on and ${p} min off`;
      if (dry) add('warn', 'Run the humidifier more', `${now}, and VPD averaged ${kpa(vNow)}, above ${rng}. Shorten the pause to ${Math.max(1, Math.round(p / 2))} min or raise the mist level, or switch it to Auto at ${Rd}% humidity.${allow}`);
      else if (wet) add('warn', 'Run the humidifier less', `${now}, and VPD averaged ${kpa(vNow)}, below ${rng}. Lengthen the pause to ${Math.min(240, p * 2)} min or lower the mist level, or switch it to Auto at ${Rd}% humidity.${allow}`);
      else add('info', 'Humidifier setting', `In range now. Auto at ${Rd}% humidity would hold it steadier than a fixed cycle.${allow}`);
    }
    if (both && G.v >= H.v) add('bad', 'The heater and humidifier work against each other', `${gn} runs while VPD is below ${f1(G.v)} kPa and ${hn} while it is above ${f1(H.v)} kPa, so both can run at once. Set ${gn} to ${heatV} kPa and ${hn} to ${humV} kPa.`);
    if (G && G.mode === 'vpd') {
      const V = G.v;
      if (dry && V > lo + 0.15 && !(both && G.v >= H.v)) add('warn', 'Lower the heater’s VPD target', `${gn} heats while VPD is below ${f1(V)} kPa, and warm air is drier, which pushes VPD up past ${rng}. Set it to ${heatV} kPa, so it only runs when the air is too humid.`);
      if (wet && V < lo) add('warn', 'Raise the heater’s VPD target', `VPD averaged ${kpa(vNow)}, below ${rng}. Set ${gn} to ${heatV} kPa, so it warms and dries the air when it gets this humid.`);
      if (nLo < T.night[0] - 1) add('warn', 'Too cold at night', `In VPD mode ${gn} doesn’t hold a temperature, and it dropped to ${deg(nLo)}. If it has a lowest temperature setting, set that to ${deg(T.night[0] + 1)}. Otherwise use temperature mode at night.`);
    }
    if (G && G.mode === 'temp') {
      const C = G.v;
      if (nLo < C - 1.5) add('warn', `${gn} isn’t keeping up`, `It’s set to ${deg(C)}, but it dropped to ${deg(nLo)}. Check that it is on at night and its hose reaches the space. Insulating or closing the space helps, or a bigger heater.${C < T.night[0] ? ` Also raise it to ${deg(T.night[0] + 1)}.` : ''}`);
      else if (C < T.night[0]) add('warn', 'Raise the heater setting', `It’s set to ${deg(C)}, below the ${deg(T.night[0])} that ${T.name} needs at night. Set it to ${deg(T.night[0] + 1)}.`);
      else if (C > T.day[1]) add('warn', 'Lower the heater setting', `${deg(C)} is warmer than ${T.name} needs. Set it to ${deg(T.night[0] + 1)}.`);
    }
    if (G && G.mode === 'off' && nLo < T.night[0] - 1) add('bad', 'Too cold at night', `It dropped to ${deg(nLo)} and ${gn} is off. Turn it on at ${deg(T.night[0] + 1)}.`);
  }

  /* advice for an inline exhaust fan, from what it is set to now. It pulls air out (through its carbon filter, if it has one),
     so it lowers humidity and heat and raises VPD; the space draws fresh air in through its vents.
     Automatic modes, as on VIVOSUN and AC Infinity controllers: to a temperature it speeds up while the air is warmer than the target,
     to a humidity while the air is more humid than the target, and to a VPD while VPD is below the target. In each it runs between
     its slowest and fastest speeds (1 to 10). */
  function fan(out, o, H, G, F, c) {
    if (!o.fan) return;
    const {T, vNow, tDay, nLo, deg, add, kpa} = c, lo = T.vpd[0], hi = T.vpd[1], f1 = v => (+v).toFixed(1), fn = o.fan, rng = `${lo}–${hi} kPa for ${T.name}`;
    const dry = vNow > hi + 0.05, wet = vNow < lo - 0.05, hot = out.hi > T.day[1] + 2, cold = nLo < T.night[0] - 1, nightWet = out.night && T.nightRh && out.night.hiH > T.nightRh + 2;
    /* the suggestions: a VPD target just inside the bottom of the range, so it speeds up as the air gets too humid but leaves the humidifier room above it;
       a humidity giving that VPD at the usual lights-on temperature; a temperature at the top of the day range, above any heater's */
    const hRec = out.rec && out.rec.hum, room = hRec && hRec.mode === 'vpd' ? hRec.v - 0.2 : 9, vT = Math.max(0.3, Math.min(lo + 0.1, room)), fV = f1(vT);
    const fR = clamp(r5(rhFor(tDay, vT)), 35, 90), hR = H && H.mode === 'rh' ? H.v : null, hRr = hRec && hRec.mode === 'rh' ? hRec.v : null, fRh = hRr != null ? Math.max(fR, hRr + 5) : fR;
    const fT = Math.max(T.day[1] - 1, G && G.mode === 'temp' ? G.v + 3 : 0);
    const S = F || {}, L = S.lo, U = S.hi, slow = L != null ? ` (slowest ${L})` : '', speeds = `Its speeds now: ${L != null ? 'slowest ' + L : 'slowest not entered'}, ${U != null ? 'fastest ' + U : 'fastest not entered'}.`;
    out.rec = out.rec || {};
    out.rec.fan = S.mode === 'rh' ? {mode: 'rh', v: fRh} : S.mode === 'temp' ? {mode: 'temp', v: fT} : {mode: 'vpd', v: +fV};
    out.rec.fanSpeeds = {lo: nightWet ? 4 : cold ? 1 : 2, hi: 10};
    const why = `${fn} pulls moist, warm air out, which lowers humidity and raises VPD.`;
    if (!F) return;
    if (F.mode === 'off') {
      if (wet || hot || nightWet) add('bad', `${fn} is off`, `${wet ? `VPD averaged ${kpa(vNow)}, below ${rng}. ` : ''}${hot ? `It reached ${deg(out.hi)} with the lights on. ` : ''}${nightWet ? `Humidity reached ${Math.round(out.night.hiH)}% with the lights off. ` : ''}Turn it on at a VPD of ${fV} kPa, so it speeds up whenever the air gets too humid.${o.fanFilter ? ' The carbon filter only works while it runs.' : ''}`);
      return;
    }
    if (F.mode === 'speed') {
      const lv = F.level || 5;
      if (wet || hot) add('warn', `Run ${fn} faster`, `It runs at a fixed speed of ${lv}, and ${wet ? `VPD averaged ${kpa(vNow)}, below ${rng}` : `it reached ${deg(out.hi)} with the lights on`}. Raise it to ${Math.min(10, lv + 2)}, or switch it to Auto at a VPD of ${fV} kPa so it adjusts by itself.`);
      else if (dry && lv > 3) add('warn', `Run ${fn} slower`, `At a fixed speed of ${lv} it pulls out moisture the plants need: VPD averaged ${kpa(vNow)}, above ${rng}. Lower it to ${Math.max(2, lv - 2)}, or switch it to Auto at a VPD of ${fV} kPa.`);
      else if (cold && lv > 3) add('warn', `${fn} pulls out heat at night`, `It dropped to ${deg(nLo)} with a fixed speed of ${lv}. Lower it to 2 at night, or switch it to Auto at ${deg(fT)}, so it only speeds up when it is warm.`);
      else add('info', `${fn} setting`, `In range now on a fixed speed of ${lv}. Auto at a VPD of ${fV} kPa would follow the plants as the temperature changes.`);
    }
    if (F.mode === 'vpd') {
      const V = F.v;
      if (wet) {
        if (V < lo) add('warn', `Raise ${fn}’s VPD target`, `It speeds up only while VPD is below ${f1(V)} kPa, and VPD averaged ${kpa(vNow)}, below ${rng}. Set it to ${fV} kPa so it starts pulling damp air out sooner.`);
        else add('warn', `${fn} isn’t keeping up`, `It should be running hard below ${f1(V)} kPa, but VPD averaged ${kpa(vNow)}. ${U != null && U < 10 ? `Raise its fastest speed from ${U} to 10. ` : ''}Check that the space has an open intake vent, the duct isn’t kinked or crushed and the carbon filter isn’t clogged.`);
      } else if (dry) {
        if (V > lo + 0.25) add('warn', `Lower ${fn}’s VPD target`, `At ${f1(V)} kPa it keeps pulling air out until VPD is above ${f1(V)}, and VPD averaged ${kpa(vNow)}, above ${rng}. Set it to ${fV} kPa.${L != null && L > 3 ? ` Also lower its slowest speed from ${L} to 2.` : ''}`);
        else if (L != null && L > 3) add('warn', `Lower ${fn}’s slowest speed`, `Its slowest speed of ${L} pulls out moisture even when it isn’t needed, and VPD averaged ${kpa(vNow)}, above ${rng}. Set the slowest speed to 2.`);
      } else if (V < lo - 0.1 || V > hi) add('info', `${fn} setting`, `In range now, but its target of ${f1(V)} kPa is outside ${rng}. ${fV} kPa would keep it there.`);
      if (H && H.mode === 'vpd' && V >= H.v - 0.1) add('bad', `${fn} and ${o.humidifier} work against each other`, `${fn} speeds up while VPD is below ${f1(V)} kPa, and ${o.humidifier} adds moisture while VPD is above ${f1(H.v)} kPa, so both can run at once. Keep the fan’s target at least 0.2 kPa below the humidifier’s: set ${fn} to ${fV} kPa${hRec && hRec.mode === 'vpd' && Math.abs(hRec.v - H.v) > .05 ? ` and ${o.humidifier} to ${f1(hRec.v)} kPa` : ''}.`);
      if (cold && L != null && L > 2) add('warn', `${fn} pulls out heat at night`, `It dropped to ${deg(nLo)}. In VPD mode its slowest speed of ${L} keeps running; lower it to 1 or 2 so it doesn’t pull out ${o.heater ? `${o.heater}’s` : 'the'} warmth.`);
    }
    if (F.mode === 'rh') {
      const X = F.v;
      if (wet) {
        if (X > fR + 3) add('warn', `Lower ${fn}’s humidity target`, `It speeds up only above ${X}% humidity, and VPD averaged ${kpa(vNow)}, below ${rng}. Set it to ${fRh}%.`);
        else add('warn', `${fn} isn’t keeping up`, `It should be running hard above ${X}%, but VPD averaged ${kpa(vNow)}. ${U != null && U < 10 ? `Raise its fastest speed from ${U} to 10. ` : ''}Check the intake vent, the duct and the carbon filter.`);
      } else if (dry && X < fR - 5) add('warn', `Raise ${fn}’s humidity target`, `At ${X}% it pulls out moisture the plants need: VPD averaged ${kpa(vNow)}, above ${rng}. Set it to ${fRh}%.`);
      if (hR != null && X <= hR) add('bad', `${fn} and ${o.humidifier} work against each other`, `${fn} pulls moisture out above ${X}% while ${o.humidifier} adds it below ${hR}%, so both can run at once. Set ${fn} to ${fRh}%${hRr != null && hRr !== hR ? ` and ${o.humidifier} to ${hRr}%` : ''}.`);
    }
    if (F.mode === 'temp') {
      const C = F.v;
      if (hot) {
        if (C > T.day[1]) add('warn', `Lower ${fn}’s temperature`, `It speeds up only above ${deg(C)}, and it reached ${deg(out.hi)} with the lights on. For ${T.name}, set it to ${deg(fT)}.`);
        else add('warn', `${fn} isn’t keeping up with the heat`, `It reached ${deg(out.hi)} although the fan speeds up above ${deg(C)}. ${U != null && U < 10 ? `Raise its fastest speed from ${U} to 10. ` : ''}Raise or dim the light, and check the intake vent and the duct.`);
      }
      if (wet) add('warn', 'The air is too humid', `VPD averaged ${kpa(vNow)}, below ${rng}, and ${fn} follows the temperature only. Raise its slowest speed${L != null ? ` from ${L}` : ''} to ${Math.min(10, (L || 2) + 2)}, or switch it to Auto at a VPD of ${fV} kPa.`);
      if (cold && C <= T.night[1]) add('warn', `${fn} pulls out heat at night`, `It speeds up above ${deg(C)} and it dropped to ${deg(nLo)}. Set it to ${deg(fT)}${L != null && L > 2 ? ` and its slowest speed to 1 or 2` : ''}.`);
      if (G && G.mode === 'temp' && C <= G.v + 1) add('bad', `${fn} and ${o.heater} work against each other`, `${fn} pulls warm air out above ${deg(C)} while ${o.heater} heats below ${deg(G.v)}. Set ${fn} to at least ${deg(G.v + 3)}.`);
    }
    if (nightWet && (L == null || L < 3) && F.mode !== 'speed') add('warn', `Let ${fn} run more at night`, `Humidity reached ${Math.round(out.night.hiH)}% with the lights off. A slowest speed of 3 or 4 keeps damp air moving out at night.`);
    if ((F.mode === 'vpd' || F.mode === 'rh' || F.mode === 'temp') && (L == null || U == null)) add('info', `${fn}’s speeds`, `${speeds} Enter them so the advice knows how far it can speed up or slow down. ${why}`);
  }

  /* beyond the averages: how steady the air is, which way it is drifting over the days, the clone plan, and the leaves */
  function more(out, o, c) {
    const {T, P, day, vNow, tDay, deg, add, kpa, V} = c, lo = T.vpd[0], hi = T.vpd[1], hn = o.humidifier || 'the humidifier', clones = /clone/.test(T.name);
    /* steadiness: the middle 80% of humidity readings with the lights on */
    const hs = (day.length >= 12 ? day : P).map(p => p.h).sort((a, b) => a - b);
    if (hs.length >= 12) {
      const p10 = hs[Math.floor(hs.length * .1)], p90 = hs[Math.floor(hs.length * .9)], spread = p90 - p10;
      out.spread = spread;
      if (spread >= (clones ? 12 : 18)) add(clones ? 'warn' : 'info', 'Humidity swings', `With the lights on it swung between about ${Math.round(p10)}% and ${Math.round(p90)}%. ${clones ? 'Clones root best in steady air. ' : ''}A lower mist level lets ${hn} run longer and more gently. Keep its probe away from the mist outlet and out of the fan's path.`);
    }
    /* the last few days, lights on */
    if (o.week && o.week.length) {
      const by = {}; for (const p of o.week) { if (p.t == null || p.h == null || !lit(p.at, o.lights)) continue; const d = new Date(p.at), k = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); (by[k] = by[k] || []).push(p.vpd != null ? p.vpd : vpd(p.t, p.h)); }
      const days = Object.keys(by).sort((a, b) => a - b).map(k => by[k]).filter(l => l.length >= 6).map(l => l.reduce((a, b) => a + b, 0) / l.length).slice(-5);
      out.days = days;
      if (days.length >= 3) {
        const l3 = days.slice(-3), up = l3[0] < l3[1] && l3[1] < l3[2], down = l3[0] > l3[1] && l3[1] > l3[2], ch = l3[2] - l3[0];
        if (up && ch >= 0.15) add(vNow > hi ? 'warn' : 'info', 'Getting drier each day', `VPD with the lights on has risen for three days, from ${l3[0].toFixed(2)} to ${l3[2].toFixed(2)} kPa. ${vNow > hi ? 'It is now above the range.' : 'Catch it before it leaves the range:'} raise the humidifier setting a step, and check its water.`);
        if (down && -ch >= 0.15) add(vNow < lo ? 'warn' : 'info', 'Getting more humid each day', `VPD with the lights on has fallen for three days, from ${l3[0].toFixed(2)} to ${l3[2].toFixed(2)} kPa. Lower the humidifier setting a step, or add air flow.`);
      }
    }
    /* clones: a humidity plan by age */
    if (o.cloneDays != null) {
      const d = o.cloneDays, step = d <= 5 ? 'Keep the air very humid while they have no roots.' : d <= 10 ? 'Roots usually start now. Begin lowering the humidity a little each day.' : 'They should have roots. Bring the humidity down toward where they will go next, so they harden off before moving.';
      add('info', 'Clone plan', `Your clones are ${d < 1 ? 'less than a day' : `about ${d} ${d === 1 ? 'day' : 'days'}`} in. ${step} Days 1–5: about 75–85% (VPD 0.4–0.6). Days 6–10: 70–80% (0.6–0.8). Day 11 on: 65–75% (0.8–1.0).`);
    }
    /* what the cameras see on the leaves here, read together with the air */
    const L = o.leaf; if (L && L.warn.length) {
      const who = L.warn.length === 1 ? L.warn[0].name : `${L.warn.length} of ${L.n} ${clones ? 'clones' : 'plants'}`, what = [...new Set(L.warn.map(w => w.t.toLowerCase()))].slice(0, 3).join('; ');
      if (vNow > hi) add('warn', 'Leaves and dry air', `${who}: ${what}. The air has also been dry (VPD ${kpa(vNow)}), so ${clones ? 'the cuttings may be losing water faster than they can take it up without roots' : 'raising the humidity may help'}. ${out.set ? `Aim for about ${out.set.rh}% humidity.` : ''}`);
      else if (vNow < lo) add('warn', 'Leaves and damp air', `${who}: ${what}. The air has been humid (VPD ${kpa(vNow)}). Watch for rot or mold${clones ? ' on the stems' : ''}, and lower the humidity a little.`);
    }
  }
  /* the humidity targets for clones change as they root */
  function cloneTargets(d) {
    const b = TARGETS.clone; if (d == null) return b;
    if (d <= 5) return {...b, name: 'new clones', vpd: [0.4, 0.6], rh: [75, 85]};
    if (d <= 10) return {...b, name: 'rooting clones', vpd: [0.6, 0.8], rh: [70, 80]};
    return {...b, name: 'rooted clones', vpd: [0.8, 1.0], rh: [65, 75]};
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

  return {svp, vpd, rhFor, dew, TARGETS, stageOf, lit, review, withColor, cloneTargets};
});
