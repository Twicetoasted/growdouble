'use strict';
/* The Care tab's memory: when each problem started, whether the readings show it fixed, what the grower marked pending, and the
   heater, humidifier, fan and light settings changed along the way. The server checks every few minutes; the page reads three
   records live:
     track/open     problems still open, by problem (pid)
     track/past     problems that ended, newest first
     track/changes  setting changes, newest first
   A problem is open from the first check that finds it. It counts as fixed when the readings have been back in range for half an
   hour (for problems the readings can show), or when its warning has been gone for two checks in a row. */
const Alerts = require('./alerts.js');

const RANK = {info: 0, warn: 1, bad: 2};
const GONE = 4 * 6e4;           /* missing this long (two checks, five minutes apart) and a problem is over */
const MERGE = 10 * 6e4;         /* edits to one device this close together count as one change */
const KEEP = 60 * 864e5;        /* history is kept this long */
const DEVS = {heaters: 'Heater', humidifiers: 'Humidifier', fans: 'Exhaust fan'};
const copy = v => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let seq = 0; const idOf = now => now.toString(36) + (seq++ % 1296).toString(36).padStart(2, '0');

module.exports = function tracker(o) {
  /* o: {get(path) → record, set(path, record)} */
  let open = copy(o.get('track/open') || {});
  let past = copy((o.get('track/past') || {}).list || []);
  let changes = copy((o.get('track/changes') || {}).list || []);
  const save = (O, P, C) => { if (O) o.set('track/open', copy(open)); if (P) o.set('track/past', {list: copy(past)}); if (C) o.set('track/changes', {list: copy(changes)}); };

  function close(e, now) {
    const fixed = e.ok || e.gone || now;
    past.unshift({pid: e.pid, cat: e.cat, space: e.space, kind: e.kind, name: e.name, worst: e.worst, first: e.first, fixed, ok: e.ok || null, how: e.ok ? 'readings' : 'gone',
      pending: e.pending || null, notified: e.notified || null, sends: e.sends || 0, relapses: e.relapses || 0});
    past = past.filter(x => now - x.fixed < KEEP).slice(0, 200);
  }

  /* list: Alerts.list(...) now. sentOf(key) → {last, n} from the notifications, or null. */
  function tick(list, now, sentOf) {
    let O = false, P = false;
    const by = {}; for (const a of list) (by[a.pid || a.key] = by[a.pid || a.key] || []).push(a);
    for (const [pid, items] of Object.entries(by)) {
      const lead = items.reduce((x, y) => (RANK[y.level] || 0) > (RANK[x.level] || 0) ? y : x), name = lead.problem || lead.t;
      let e = open[pid];
      if (!e) { e = open[pid] = {pid, cat: lead.cat, space: lead.space || null, kind: lead.kind || null, name, level: lead.level, worst: lead.level, first: now, ok: null, relapses: 0, pending: null, notified: null, sends: 0, keys: []}; O = true; }
      if (e.gone) { delete e.gone; O = true; }
      if (e.name !== name) { e.name = name; O = true; }
      if (e.level !== lead.level) { e.level = lead.level; O = true; }
      if ((RANK[lead.level] || 0) > (RANK[e.worst] || 0)) { e.worst = lead.level; O = true; }
      const keys = [...new Set(items.map(a => a.key))].sort(); if (!same(keys, e.keys)) { e.keys = keys; O = true; }
      /* back in range: the start of the current good stretch, once it has lasted half an hour */
      const L = items.find(a => a.live !== undefined);
      if (L) {
        /* the start moves only for a real break (it fell out of range between checks); small shifts are the readings' 4-minute steps */
        if (L.held && L.since) { if (!e.ok) { e.ok = L.since; O = true; } else if (L.since - e.ok > 10 * 6e4) { e.relapses++; e.ok = L.since; O = true; } }
        else if (L.live === false && e.ok) { e.ok = null; e.relapses++; O = true; }
      }
      /* the latest notification about it */
      if (sentOf) for (const k of e.keys) { const s = sentOf(k); if (s && s.last && (!e.notified || s.last > e.notified)) { e.notified = s.last; O = true; } }
    }
    for (const pid of Object.keys(open)) if (!by[pid]) {
      const e = open[pid];
      if (!e.gone) { e.gone = now; O = true; }
      else if (now - e.gone >= GONE) { close(e, now); delete open[pid]; O = P = true; }
    }
    save(O, P, false);
  }

  /* pending: the grower has acted and is waiting for the garden to catch up. It leaves the main list, still tracked. */
  function pending(pid, on, note, now) {
    const e = open[pid]; if (!e) return false;
    const n = String(note || '').trim().slice(0, 200);
    e.pending = on ? (e.pending ? {...e.pending, note: n} : {at: now, note: n, level: e.level}) : null; save(true, false, false); return true;
  }
  /* for the notifications: 'ok' once the readings are back in range, 'pending' while marked so (unless it has got worse) */
  function hold(a) {
    const e = open[a.pid || a.key]; if (!e) return null; if (e.ok) return 'ok';
    if (e.pending && !((RANK[e.level] || 0) > (RANK[e.pending.level] || 0))) return 'pending'; return null;
  }
  function sent(keys, at) {
    let O = false; for (const e of Object.values(open)) if (e.keys.some(k => keys.includes(k))) { e.notified = at; e.sends = (e.sends || 0) + 1; O = true; }
    save(O, false, false);
  }

  /* a setting change. Several edits to one thing within ten minutes count as one, from the first value to the last. */
  function record(c, now) {
    const j = changes.findIndex(x => x.dev === c.dev && x.did === c.did && now - x.at < MERGE);
    if (j >= 0) { const x = changes[j]; x.to = c.to; x.at = now; x.name = c.name; if (same(x.from, x.to)) changes.splice(j, 1); }
    else changes.unshift({id: idOf(now), at: now, ...c});
    changes = changes.filter(x => now - x.at < KEEP).slice(0, 300);
  }
  /* the garden was saved: what changed on its heaters, humidifiers and fans */
  function garden(before, after, now) {
    if (!before || !after) return; let C = false;
    for (const a of after.areas || []) {
      const b = (before.areas || []).find(x => x.id === a.id); if (!b) continue;
      for (const dev of Object.keys(DEVS)) {
        const was = Object.fromEntries((b[dev] || []).map(d => [d.id, d])), now2 = Object.fromEntries((a[dev] || []).map(d => [d.id, d]));
        for (const id of new Set([...Object.keys(was), ...Object.keys(now2)])) {
          const x = was[id], y = now2[id], d = y || x, from = x ? x.set || {} : null, to = y ? y.set || {} : null;
          if (x && y && same(from, to)) continue;
          record({dev, did: id, name: d.name || DEVS[dev], space: Alerts.spaceOf(y ? after : before, y ? a : b, d), area: a.id, from, to}, now); C = true;
        }
      }
    }
    if (C) save(false, false, true);
  }
  /* a camera's light times changed; spaces: the places it watches */
  function lights(cam, from, to, spaces, now) {
    if (!from || same(from, to)) return;
    record({dev: 'lights', did: cam.id, name: (cam.name || 'Camera') + ' lights', space: spaces[0] || null, spaces, from, to}, now); save(false, false, true);
  }

  return {tick, pending, hold, sent, garden, lights, state: () => ({open: copy(open), past: copy(past), changes: copy(changes)})};
};
module.exports.RANK = RANK;
