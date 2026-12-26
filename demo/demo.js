/* GrowDouble demo: stands in for the server, so the real screens run in any browser with a made-up garden.
   Nothing leaves the page and nothing is kept: reloading starts the demo again. */
(function () {
  'use strict';
  const F = window.GDFIX, S = window.GDSAMPLE, NOW0 = Date.now(), D = NOW0 - F.builtAt, DAY = 864e5;
  const copy = v => v == null ? v : JSON.parse(JSON.stringify(v));
  const pad = n => String(n).padStart(2, '0');
  const stamp = S.stamp, dayOf = S.dayOf;

  /* the demo was made at one moment; move every date and time in it so it looks as if it was made just now */
  const wall = s => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d))?)?$/.exec(s); return m && Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0)) + F.tz * 6e4; };
  const shiftStr = s => { const t = wall(s); if (t == null) return s; const d = new Date(t + D); return s.length === 10 ? dayOf(d) : s.length === 16 ? stamp(d).slice(0, 16) : stamp(d); };
  const TIMES = new Set(['at', 'since', 'heard']);
  const walk = (v, k) => {
    if (Array.isArray(v)) return v.map(x => walk(x));
    if (v && typeof v === 'object') { const o = {}; for (const [q, x] of Object.entries(v)) o[q] = walk(x, q); return o; }
    if (typeof v === 'number' && TIMES.has(k) && v > 1e12) return v + D;
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?)?$/.test(v)) return shiftStr(v);
    return v;
  };

  const docs = walk(F.docs), setup = walk(F.setup), ntfy = walk(F.ntfy), shows = walk(F.cams);
  setup.links = []; setup.onPhone = true; setup.host = 'demo';
  const sens = Object.fromEntries(Object.keys(S.SENSORS).map(id => [id, {...S.SENSORS[id]}]));

  /* live parts: hygrometer readings, the Android app's listening status, and the cameras' latest photos */
  const latest = now => S.slots(now, 2 * DAY).pop();
  const nextSlot = now => { for (let t = (Math.floor(now / S.EVERY) + 1) * S.EVERY, k = 0; k < 48; t += S.EVERY, k++) if (S.lit(t)) return stamp(new Date(t)); return null; };
  function camDocs(now) {
    const at = latest(now), ts = stamp(new Date(at)), file = S.file(at, now), out = {};
    for (const c of S.CAMS) {
      const k = 'cams/' + c.id, d = docs[k]; if (!d) continue;
      const shot = S.shot(c, at, now);
      out[k] = {...d, next: nextSlot(now), drive: {state: 'off', done: 0}, ok: {ts, file, zones: shot.zones}, last: {ts, status: 'ok', note: ''}};
      for (const z of shot.zones) if (z.plant && docs['cam/' + z.plant]) { const p = docs['cam/' + z.plant]; out['cam/' + z.plant] = {...p, ts, file, m: {...p.m, ...z.m}, views: (p.views || []).map(v => v.cam === c.id ? {...v, ts, file, m: z.m} : v)}; }
    }
    return out;
  }
  function liveDocs(now) {
    const out = camDocs(now);
    for (const id of Object.keys(sens)) { const s = sens[id], d = S.sensorDoc(id, now); out['sensor/' + id] = {...d, name: s.name, main: s.main, ext: s.ext, fix: s.fix || d.fix}; }
    out['listen/app'] = {at: now, state: 'ok', scanning: true, fast: false, since: NOW0 - 3 * 36e5, heard: now - 20e3, restarts: 1, error: 0};
    return out;
  }
  Object.assign(docs, liveDocs(NOW0));

  /* the Care tab's memory, made up for the demo from what needs attention right now: when each problem started, one marked
     pending, two fixed ones and the setting changes along the way. On GrowDouble the phone keeps this itself (lib/track.js). */
  const pick = pre => Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith(pre + '/')).map(([k, v]) => [k.slice(pre.length + 1), v]));
  const careState = now => ({garden: window.Garden.normalize(docs['settings/garden']), plantsById: pick('plants'), care: pick('care'), seen: pick('cam'), listen: docs['listen/app'],
    cams: setup.cams.map(c => ({id: c.id, name: c.name, on: c.on, off: c.off, zones: c.zones})), sensors: pick('sensor'), pts: Object.fromEntries(Object.keys(sens).map(id => [id, S.history(id, 1, now)])), now});
  const hash = t => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
  const episode = (a, now) => { const first = now - (2 + hash(a.pid) % 20) * 36e5 - (hash(a.pid) % 50) * 6e4;
    return {pid: a.pid, cat: a.cat, space: a.space || null, kind: a.kind || null, name: a.problem || a.t, level: a.level, worst: a.level, first, ok: a.held ? a.since : null, relapses: 0, pending: null, notified: first + 6 * 6e4, sends: 1 + hash(a.pid) % 2, keys: [a.key]}; };
  function seedTrack(now) {
    for (const k of ['track/open', 'track/past', 'track/changes']) delete docs[k];
    let list = []; try { list = window.GA.list(careState(now)); } catch (e) { /* the demo still runs without it */ }
    const open = {}; for (const a of list) if (!open[a.pid]) open[a.pid] = episode(a, now); else open[a.pid].keys.push(a.key);
    const g = window.Garden.normalize(docs['settings/garden']), sp = window.Garden.spaces(g), name = k => (sp.find(x => x.key === k) || {}).name || '';
    const clim = Object.values(open).find(e => e.cat === 'climate' && !e.ok) || Object.values(open)[0];
    const H = 36e5, changes = [], past = [];
    if (clim) {
      /* a note and a fan change that fit the problem */
      const dry = clim.kind === 'dry', N = {dry: 'Raised the fan’s humidity range so it pulls less moisture out', wet: 'Lowered the fan’s humidity range and opened the vent a little', hot: 'Raised the light 4 inches', cold: 'Moved the heater closer to the plants'};
      clim.pending = {at: now - 2 * H, note: N[clim.kind] || 'Adjusted the settings', level: clim.level};
      const a = g.areas.find(x => clim.space && clim.space.startsWith(x.id)), f = a && (a.fans || [])[0];
      if (f && (dry || clim.kind === 'wet')) changes.push({id: 'd1', at: now - 2 * H - 4 * 6e4, dev: 'fans', did: f.id, name: f.name, space: clim.space, area: a.id, from: {...f.set, rh: dry ? [50, 65] : [70, 85]}, to: {...f.set, rh: dry ? [60, 75] : [60, 75]}}); }
    const k2 = (sp.find(x => !clim || x.key !== clim.space) || sp[0] || {}).key;
    if (k2) { past.push({pid: 'clim:' + k2 + ':dry', cat: 'climate', space: k2, kind: 'dry', name: name(k2) + ': too dry with the lights on', worst: 'warn', first: now - 31 * H, fixed: now - 25.5 * H, ok: now - 25.5 * H, how: 'readings', pending: null, notified: now - 30.9 * H, sends: 1, relapses: 0});
      const a = g.areas.find(x => k2.startsWith(x.id)), h = a && (a.humidifiers || [])[0];
      if (h) changes.push({id: 'd0', at: now - 27 * H, dev: 'humidifiers', did: h.id, name: h.name, space: k2, area: a.id, from: {mode: 'rh', v: 55}, to: {mode: 'rh', v: 65}}); }
    const r = window.Garden.systems(g).find(x => !x.soil); if (r) past.push({pid: 'water:' + r.id, cat: 'care', space: null, kind: null, name: r.place + ': change the water', worst: 'warn', first: now - 70 * H, fixed: now - 52 * H, ok: null, how: 'gone', pending: null, notified: now - 69.9 * H, sends: 2, relapses: 0});
    docs['track/open'] = open; docs['track/past'] = {list: past}; docs['track/changes'] = {list: changes.sort((x, y) => y.at - x.at)};
  }
  seedTrack(NOW0);
  /* a garden saved in the demo: its heater, humidifier and fan changes go in the log, as on the phone */
  const logGarden = (before, after, now) => { const l = copy((docs['track/changes'] || {}).list || []);
    for (const a of after.areas || []) { const b = (before.areas || []).find(x => x.id === a.id); if (!b) continue;
      for (const dev of ['heaters', 'humidifiers', 'fans']) for (const d of a[dev] || []) { const o = (b[dev] || []).find(x => x.id === d.id); if (!o || JSON.stringify(o.set) === JSON.stringify(d.set)) continue;
        const j = l.findIndex(x => x.did === d.id && now - x.at < 10 * 6e4); if (j >= 0) { l[j].to = d.set; l[j].at = now; } else l.unshift({id: 'd' + now, at: now, dev, did: d.id, name: d.name, space: window.GA.spaceOf(after, a, d), area: a.id, from: o.set, to: d.set}); } }
    put('track/changes', {list: l}); };

  /* the live connection the screens follow */
  const streams = new Set();
  const tell = (p, v) => { for (const es of streams) es._emit('message', JSON.stringify({p, v: v ?? null})); };
  const put = (p, v) => { if (v == null) delete docs[p]; else docs[p] = v; tell(p, v); };
  class FakeEventSource {
    constructor() { this.readyState = 0; this._l = {}; streams.add(this); setTimeout(() => { this.readyState = 1; this.onopen && this.onopen({}); }, 0); }
    addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); }
    removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter(g => g !== f); }
    close() { this.readyState = 2; streams.delete(this); }
    _emit(t, data) { if (this.readyState !== 1) return; const e = {data}; if (t === 'message' && this.onmessage) this.onmessage(e); (this._l[t] || []).forEach(f => f(e)); }
  }
  window.EventSource = FakeEventSource;
  setInterval(() => { for (const es of streams) es._emit('beat', String(Date.now())); }, 15e3);
  let lastSlot = latest(NOW0);
  setInterval(() => {
    const now = Date.now(), l = liveDocs(now), slot = latest(now);
    for (const [k, v] of Object.entries(l)) if (k.startsWith('sensor/') || k === 'listen/app' || slot !== lastSlot) put(k, v);
    lastSlot = slot;
  }, 30e3);

  /* ───────── the server's answers ───────── */
  class Nope extends Error { constructor(m, code) { super(m); this.code = code || 400; } }
  const DEMO = 'In the demo';
  const brief = id => setup.cams.find(c => c.id === id);
  const care = () => Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith('care/')).map(([k, v]) => [k.slice(5), v]));
  const routes = [
    ['GET', /^\/api\/docs$/, () => docs],
    ['GET', /^\/api\/setup$/, () => ({...setup, cams: setup.cams.map(c => ({...c, next: nextSlot(Date.now())}))})],
    ['GET', /^\/api\/ntfy$/, () => ntfy],
    ['POST', /^\/api\/ntfy$/, b => {
      for (const k of ['server', 'topic', 'urgent', 'fixed', 'click', 'repeat', 'unit']) if (k in b) ntfy[k] = b[k];
      if ('topic' in b && b.topic && !/^[\w-]{1,64}$/.test(b.topic)) throw new Nope('A topic can only have letters, numbers, - and _, up to 64 of them.');
      if ('on' in b) ntfy.on = !!b.on && !!ntfy.topic; if (b.cats) Object.assign(ntfy.cats, b.cats); if (b.quiet) Object.assign(ntfy.quiet, b.quiet);
      if (typeof b.token === 'string' && b.token.trim()) ntfy.hasToken = true; if (b.clearToken) ntfy.hasToken = false;
      return ntfy;
    }],
    ['POST', /^\/api\/ntfy\/test$/, () => ({ok: false, err: `${DEMO}, nothing is sent. With GrowDouble running, this sends a test to your phone.`})],
    ['POST', /^\/api\/garden$/, b => { const was = window.Garden.normalize(docs['settings/garden']), g = window.Garden.normalize(b); put('settings/garden', g); try { logGarden(was, g, Date.now()); } catch (e) { /* the log is extra */ } return g; }],
    ['POST', /^\/api\/track$/, b => {
      const o = copy(docs['track/open'] || {}); let e = o[b.pid];
      if (!e && b.pending) { const a = window.GA.list(careState(Date.now())).find(x => x.pid === b.pid); if (a) e = o[b.pid] = {...episode(a, Date.now()), first: Date.now(), notified: null, sends: 0}; }
      if (!e) throw new Nope('That problem has already been fixed.');
      const n = String(b.note || '').trim().slice(0, 200); e.pending = b.pending ? (e.pending ? {...e.pending, note: n} : {at: Date.now(), note: n, level: e.level}) : null; put('track/open', o); return {ok: 1};
    }],
    ['PUT', /^\/api\/doc$/, (b, u) => { const k = u.searchParams.get('path') || ''; if (k === 'settings/garden') throw new Nope('That record can’t be changed here.'); put(k, b); return {ok: 1}; }],
    ['DELETE', /^\/api\/doc$/, (b, u) => { put(u.searchParams.get('path') || '', null); return {ok: 1}; }],
    ['GET', /^\/api\/sensors\/([0-9A-F]{12})\/history$/, (b, u, m) => S.history(m[1], Math.max(1, Math.min(90, +u.searchParams.get('days') || 1)), Date.now())],
    ['POST', /^\/api\/sensors\/([0-9A-F]{12})$/, (b, u, m) => {
      const s = sens[m[1]]; if (!s) throw new Nope('No hygrometer with that address.', 404);
      if ('name' in b) s.name = String(b.name).trim().slice(0, 40); for (const k of ['main', 'ext']) if (k in b) s[k] = b[k] || '';
      if (b.fix) s.fix = {...(s.fix || {t: 0, h: 0, t2: 0, h2: 0}), ...b.fix};
      put('sensor/' + m[1], liveDocs(Date.now())['sensor/' + m[1]]); return {ok: 1};
    }],
    ['DELETE', /^\/api\/sensors\/([0-9A-F]{12})$/, (b, u, m) => { delete sens[m[1]]; put('sensor/' + m[1], null); return {ok: 1}; }],
    ['POST', /^\/api\/(sensor|listen)$/, () => ({ok: 1})],
    ['POST', /^\/api\/settings$/, b => {
      if ('lan' in b || b.passcode) throw new Nope(`${DEMO}, Wi-Fi access can’t be changed. It is set on the phone that runs GrowDouble.`);
      if (b.drive && b.drive.on) throw new Nope(`${DEMO}, Google Drive can’t be connected.`);
      if ('interval' in b) setup.interval = Math.max(5, Math.min(1440, Math.round(+b.interval) || 60)); if ('keepDays' in b) setup.keepDays = Math.max(7, Math.min(3650, Math.round(+b.keepDays) || 60));
      return {ok: 1};
    }],
    ['POST', /^\/api\/drive\/look$/, () => F.drive],
    ['POST', /^\/api\/restore$/, () => { throw new Nope(`${DEMO}, backups can’t be brought in. Install GrowDouble to use your own records.`); }],
    ['POST', /^\/api\/cameras$/, () => { throw new Nope(`${DEMO}, cameras can’t be added. Install GrowDouble and add yours in the setup guide.`); }],
    ['GET', /^\/api\/cameras\/([\w-]+)$/, (b, u, m) => { const c = shows[m[1]]; if (!c) throw new Nope('That camera isn’t set up any more.', 404); return c; }],
    ['POST', /^\/api\/cameras\/([\w-]+)$/, (b, u, m) => {
      const c = shows[m[1]], s = brief(m[1]); if (!c || !s) throw new Nope('That camera isn’t set up any more.', 404);
      if ('url' in b || 'user' in b || 'pass' in b) { if ((b.url && b.url !== c.url) || (b.user && b.user !== c.user) || b.pass) throw new Nope(`${DEMO}, a camera’s address and login can’t be changed.`); }
      for (const k of ['name', 'on', 'off', 'auto', 'place', 'zones']) if (k in b) { c[k] = copy(b[k]); s[k] = copy(b[k]); }
      const d = docs['cams/' + m[1]]; if (d) put('cams/' + m[1], {...d, name: c.name, on: c.on, off: c.off, auto: !!c.auto, boxes: (c.zones || []).length, zones: (c.zones || []).map(z => ({id: z.id, res: z.res, n: z.n, x: z.x, y: z.y, w: z.w, h: z.h, marks: (z.marks || []).length}))});
      return s;
    }],
    ['DELETE', /^\/api\/cameras\/([\w-]+)$/, () => { throw new Nope(`${DEMO}, cameras can’t be removed.`); }],
    ['POST', /^\/api\/cameras\/([\w-]+)\/take$/, () => ({status: 'error', note: `${DEMO}, no photo is taken. GrowDouble takes one from your camera.`})],
    ['GET', /^\/api\/cameras\/([\w-]+)\/timelapse$/, () => ({job: null, list: []})],
    ['POST', /^\/api\/cameras\/([\w-]+)\/timelapse$/, () => { throw new Nope(`${DEMO}, timelapses can’t be made. GrowDouble makes them from your saved photos.`); }],
    ['GET', /^\/api\/cameras\/([\w-]+)\/status$/, () => { const now = Date.now(), ts = stamp(new Date(latest(now))); return {photo: ts, last: {ts, status: 'ok', note: ''}, next: nextSlot(now), ready: true, drive: {state: 'off', done: 0}}; }],
    ['GET', /^\/api\/cameras\/([\w-]+)\/photos$/, (b, u, m) => {
      const c = S.CAMS.find(c => c.id === m[1]); if (!c) return []; const now = Date.now(), n = Math.min(2000, +u.searchParams.get('n') || 48);
      return S.slots(now, S.SINCE * DAY).slice(-n).map(at => { const s = S.shot(c, at, now); return {ts: s.ts, file: s.file, status: 'ok', up: null, zones: s.zones}; });
    }],
    ['GET', /^\/api\/cameras\/([\w-]+)\/trend$/, (b, u, m) => {
      const c = S.CAMS.find(c => c.id === m[1]), now = Date.now(), days = Math.min(120, +u.searchParams.get('days') || 7), z = u.searchParams.get('zone'), from = dayOf(new Date(now - days * DAY));
      const res = new Set((c ? c.zones : []).filter(q => z === 'all' || q.id === z).map(q => q.res)), C = care();
      return {rows: S.trend(m[1], z, days, now), first: stamp(new Date(S.slots(now, S.SINCE * DAY)[0])), marks: [...res].flatMap(k => ((C[k] || {}).log || []).filter(e => e.d >= from && (e.k === 'water' || e.k === 'read')).map(e => ({d: e.d, t: e.k === 'water' ? 'Water changed' : 'Reading or nutrients'})))};
    }],
    ['DELETE', /^\/api\/photo\//, () => ({ok: 1})],
    ['GET', /^\/api\/backups$/, () => ({list: [], drive: true, downloads: false, driveOn: false, apk: false})],
    ['POST', /^\/api\/backups$/, () => { throw new Nope(`${DEMO}, no backups are made. GrowDouble makes one every day by itself.`); }],
    ['GET', /^\/api\/ntfy\/summary$/, () => ({title: 'Garden today', message: ''})],
    ['POST', /^\/api\/ntfy\/summary$/, () => ({ok: false, err: `${DEMO}, nothing is sent. With GrowDouble running, the summary goes to your phone.`})]
  ];
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, o = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href), i = url.pathname.indexOf('/api/');
    if (i < 0) return realFetch(input, o);
    const p = url.pathname.slice(i), method = (o.method || 'GET').toUpperCase();
    let body = {}; try { body = o.body ? JSON.parse(o.body) : {}; } catch (e) { body = {}; }
    await new Promise(r => setTimeout(r, 40));
    let status = 200, out;
    try {
      const r = routes.find(([m, re]) => m === method && re.test(p)); if (!r) throw new Nope(`${DEMO}, this part isn’t available.`, 404);
      out = r[2](body, url, r[1].exec(p));
    } catch (e) { status = e.code || 500; out = {error: e.message}; }
    return new Response(JSON.stringify(out), {status, headers: {'content-type': 'application/json'}});
  };

  /* downloads the page can't get from a server */
  const save = (name, text, type) => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], {type})); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  window.GDDEMO = {
    backup: () => save(`growdouble-demo-records-${dayOf(new Date())}.json`, JSON.stringify({copied: dayOf(new Date()), docs}, null, 1), 'application/json'),
    csv: (id, days) => { const now = Date.now(), l = ['Time,Temperature (°C),Humidity (%),VPD (kPa),Probe temperature (°C),Probe humidity (%),Probe VPD (kPa)'];
      for (let at = Math.ceil((now - Math.min(days, S.SINCE) * DAY) / 6e4) * 6e4; at <= now; at += 6e4) { const r = S.reading(id, at, now); l.push([stamp(new Date(at)).replace('T', ' '), r.t, r.h, r.vpd, r.t2 ?? '', r.h2 ?? '', r.vpd2 ?? ''].join(',')); }
      save(`${(sens[id] || {}).name || 'hygrometer'} climate (demo).csv`, '\ufeff' + l.join('\r\n'), 'text/csv'); }
  };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="#csv:"]'); if (!a) return;
    e.preventDefault(); const m = /#csv:([0-9A-F]{12})\/csv\?days=(\d+)/.exec(a.getAttribute('href')); if (m) window.GDDEMO.csv(m[1], +m[2]);
  }, true);
})();
