/* Notifications through ntfy (https://ntfy.sh, or a server of your own).
   Every 5 minutes the server works out what needs attention (lib/alerts.js, the same list as on the screens)
   and sends anything new. A problem has to last two checks before it is sent, and is sent again only after
   the chosen number of hours. Nothing about the garden leaves the phone except these messages. */
'use strict';
const https = require('https'), http = require('http'), os = require('os'), Alerts = require('./alerts.js'), Summary = require('./summary.js');

const DEFAULTS = {on: false, server: 'https://ntfy.sh', topic: '', token: '', cats: {climate: true, plant: true, care: true, app: true},
  quiet: {on: false, from: '22:00', to: '07:00'}, urgent: true, repeat: 12, fixed: false, unit: 'F', click: true, clickTo: 'browser',
  summary: {day: {on: false, at: '08:00'}, week: {on: false, day: 0, at: '08:00'}}};
const PRI = {bad: 4, warn: 3}, TAG = {climate: 'thermometer', plant: 'seedling', care: 'droplet', app: 'warning'};
const mins = s => { const m = /^(\d\d):(\d\d)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };

/* o: {conf, saveConf, file, readJson, writeJson, state () → what the alerts need, lan () → whether other devices may open the app, port, debounce (ms, for tests)} */
module.exports = function notifier(o) {
  const cfg = () => {
    const c = o.conf.ntfy = Object.assign({}, DEFAULTS, o.conf.ntfy || {});
    c.cats = Object.assign({}, DEFAULTS.cats, c.cats); c.quiet = Object.assign({}, DEFAULTS.quiet, c.quiet);
    const m = c.summary || {}; c.summary = {day: Object.assign({}, DEFAULTS.summary.day, m.day), week: Object.assign({}, DEFAULTS.summary.week, m.week)}; return c;
  };
  let st = o.readJson(o.file, {}); st = {sent: st.sent || {}, seen: st.seen || {}, log: st.log || [], sum: st.sum || {}};
  const save = () => { try { o.writeJson(o.file, st); } catch { /* try again next time */ } };
  const note = e => { st.log.unshift(e); st.log = st.log.slice(0, 30); };

  /* JSON publishing, so titles with ° or × need no special header encoding */
  function post(c, msg) {
    return new Promise(done => {
      let u; try { u = new URL(String(c.server).replace(/\/+$/, '') + '/'); } catch { return done({ok: false, err: 'The server address isn’t valid.'}); }
      const body = Buffer.from(JSON.stringify({topic: c.topic, ...msg})), lib = u.protocol === 'http:' ? http : https;
      const req = lib.request(u, {method: 'POST', timeout: 15000, agent: false, headers: {'content-type': 'application/json', 'content-length': body.length, ...(c.token ? {authorization: 'Bearer ' + c.token} : {})}}, r => {
        let t = ''; r.on('data', d => { if (t.length < 2000) t += d; });
        r.on('end', () => { const m = /"error":"([^"]+)"/.exec(t); done(r.statusCode < 300 ? {ok: true} : {ok: false, err: `ntfy answered ${r.statusCode}${m ? ': ' + m[1] : ''}`}); });
      });
      req.on('timeout', () => req.destroy(new Error('timed out')));
      req.on('error', e => done({ok: false, err: `Could not reach ${u.host} (${e.code || e.message})`}));
      req.end(body);
    });
  }
  const quiet = (c, now) => {
    if (!c.quiet.on) return false; const a = mins(c.quiet.from), b = mins(c.quiet.to); if (a === null || b === null || a === b) return false;
    const d = new Date(now), m = d.getHours() * 60 + d.getMinutes(); return a < b ? m >= a && m < b : m >= a || m < b;
  };
  /* tapping a notification opens GrowDouble, if other devices on the Wi-Fi may open it */
  const click = c => {
    if (!c.click) return {};
    /* GD View, the small Android app, opens on this link and goes to GrowDouble by itself */
    if (c.clickTo === 'gdview') return {click: 'gdview://open/'};
    /* away from home through a tunnel: its https address works everywhere */
    const far = o.away && o.away(); if (far) return {click: `https://${far}/`};
    if (!o.lan()) return {};
    let ips = []; try { ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address); } catch { /* some phones don't allow it */ }
    return ips[0] ? {click: `http://${ips[0]}:${o.port}/`} : {};
  };
  const units = c => c.unit === 'C' ? {deg: v => Math.round(v) + '°C', diff: v => Math.round(v * 10) / 10 + ' °C'} : {deg: v => Math.round(v * 9 / 5 + 32) + '°F', diff: v => Math.round(v * 1.8) + ' °F'};
  const upper = t => t.charAt(0).toUpperCase() + t.slice(1);

  let busy = false;
  async function check() {
    const c = cfg(); if (busy || !c.on || !c.topic) return; busy = true;
    try {
      /* o.hold(a): 'ok' when the readings show it fixed (so it counts as fixed here too), 'pending' when the grower marked it so (no reminders) */
      const hold = a => o.hold ? o.hold(a) : null;
      const now = Date.now(), all = Alerts.list({...o.state(), ...units(c), now}).filter(a => c.cats[a.cat] !== false && hold(a) !== 'ok'), live = new Set(all.map(a => a.key)), q = quiet(c, now), due = [];
      for (const a of all) {
        if (hold(a) === 'pending') continue;
        if (!st.seen[a.key]) { st.seen[a.key] = now; continue; } /* it has to last two checks */
        if (now - st.seen[a.key] < (o.debounce ?? 4 * 6e4)) continue;
        const s = st.sent[a.key]; if (s && now - s.last < c.repeat * 36e5) continue;
        if (q && !(c.urgent && a.level === 'bad')) continue;
        due.push(a);
      }
      const fixed = []; for (const k of Object.keys(st.sent)) if (!live.has(k)) { if (c.fixed && !q && st.sent[k].t) fixed.push(st.sent[k].t); delete st.sent[k]; }
      for (const k of Object.keys(st.seen)) if (!live.has(k)) delete st.seen[k];
      const send = async (msg, l) => {
        const r = await post(c, {...msg, ...click(c)}); note({at: now, t: msg.title, ok: r.ok, err: r.err});
        if (r.ok) for (const a of l) st.sent[a.key] = {t: a.t, last: now, n: ((st.sent[a.key] || {}).n || 0) + 1};
        if (r.ok && l.length && o.onSent) o.onSent(l.map(a => a.key), now);
        return r;
      };
      if (due.length > 6) await send({title: `${due.length} things in the garden need attention`, message: due.map(a => '• ' + upper(a.t)).join('\n'), priority: due.some(a => a.level === 'bad') ? 4 : 3, tags: ['seedling']}, due);
      else for (const a of due) await send({title: upper(a.t), message: a.s, priority: PRI[a.level] || 3, tags: [TAG[a.cat] || 'seedling']}, [a]);
      for (const t of fixed) await send({title: 'Fixed: ' + t, message: 'This no longer needs attention.', priority: 2, tags: ['white_check_mark']}, []);
      await summaries(c, now);
    } catch (e) { note({at: Date.now(), t: 'Checking the garden', ok: false, err: String(e && e.message || e)}); }
    finally { busy = false; save(); }
  }
  /* the daily and weekly summaries, at the time chosen, once each */
  const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  function summary(c, kind, now) {
    return Summary.build(o.state(), {kind, now, ...units(c), power: o.power ? o.power() : null, lightsOf: o.lightsOf});
  }
  async function summaries(c, now) {
    const d = new Date(now), m = d.getHours() * 60 + d.getMinutes(), k = dayKey(d);
    for (const kind of ['day', 'week']) {
      const s = c.summary[kind], at = mins(s.at); if (!s.on || at === null || m < at || st.sum[kind] === k) continue;
      if (kind === 'week' && d.getDay() !== +s.day) continue;
      st.sum[kind] = k; /* once, even if it fails: the next one comes at the next time */
      const b = summary(c, kind, now), r = await post(c, {title: b.title, message: b.message, priority: b.priority, tags: b.tags, ...click(c)});
      note({at: now, t: kind === 'week' ? 'Weekly summary' : 'Daily summary', ok: r.ok, err: r.err});
    }
  }
  async function sendSummary(kind) {
    const c = cfg(); if (!c.topic) return {ok: false, err: 'Choose a topic first.'};
    const b = summary(c, kind === 'week' ? 'week' : 'day', Date.now()), r = await post(c, {title: b.title, message: b.message, priority: b.priority, tags: b.tags, ...click(c)});
    note({at: Date.now(), t: kind === 'week' ? 'Weekly summary' : 'Daily summary', ok: r.ok, err: r.err}); save(); return r;
  }
  async function test() {
    const c = cfg(); if (!c.topic) return {ok: false, err: 'Choose a topic first.'};
    const r = await post(c, {title: 'GrowDouble test', message: 'Notifications from your garden will arrive like this.', priority: 3, tags: ['seedling'], ...click(c)});
    note({at: Date.now(), t: 'Test', ok: r.ok, err: r.err}); save(); return r;
  }
  /* what would be sent if every problem were new, for the screen */
  const preview = () => { const c = cfg(); return Alerts.list({...o.state(), ...units(c), now: Date.now()}).filter(a => c.cats[a.cat] !== false).map(a => ({t: upper(a.t), cat: a.cat, level: a.level, sent: st.sent[a.key] ? st.sent[a.key].last : 0})); };
  /* forget what was sent, so everything current goes out again at the next check */
  const reset = () => { st.sent = {}; st.seen = {}; save(); };

  setInterval(check, 5 * 6e4).unref(); setTimeout(check, 60e3).unref(); /* the server keeps running anyway */
  const sentOf = k => st.sent[k] || null;
  return {cfg, check, test, preview, reset, sendSummary, sentOf, summary: (kind) => summary(cfg(), kind, Date.now()), log: () => st.log, DEFAULTS};
};
