/* A tiny live database for the garden page: reads everything once, then follows changes as they happen. */
(function () {
  'use strict';
  const cache = {}, subs = new Set(); let loaded = false;
  const copy = v => v == null ? v : JSON.parse(JSON.stringify(v));
  const call = async (method, path, value) => {
    let r;
    try { r = await fetch('/api/doc?path=' + encodeURIComponent(path), {method, headers: {'content-type': 'application/json', 'x-growdouble': '1'}, body: value === undefined ? undefined : JSON.stringify(value)}); }
    catch (e) { throw Object.assign(new Error('offline'), {code: 'unavailable'}); }
    if (!r.ok) throw Object.assign(new Error('refused'), {code: 'refused'});
  };
  const snap = s => s.doc
    ? {exists: s.path in cache, data: () => copy(cache[s.path]), metadata: {fromCache: false}}
    : {docs: Object.keys(cache).filter(k => k.startsWith(s.path + '/')).map(k => ({id: k.slice(s.path.length + 1), data: () => copy(cache[k])})), metadata: {fromCache: false}};
  const hit = (s, path) => s.doc ? s.path === path : path.startsWith(s.path + '/');
  const waiting = new Set(); let timer = 0;
  const wake = s => { waiting.add(s); if (!timer) timer = setTimeout(() => { timer = 0; const l = [...waiting]; waiting.clear(); l.forEach(s => subs.has(s) && s.cb(snap(s))); }, 30); };
  let late = null; /* changes that arrive while everything is being read again */
  async function load() {
    late = [];
    try { const d = await (await fetch('/api/docs')).json(); for (const k in cache) delete cache[k]; Object.assign(cache, d); late.forEach(put); late = null; loaded = true; subs.forEach(wake); }
    catch (e) { setTimeout(load, 3000); }
  }
  const put = ({p, v}) => { if (v == null) delete cache[p]; else cache[p] = v; };
  const es = new EventSource('/api/events');
  es.onopen = () => { live.beat = Date.now(); load(); }; /* also after a dropped connection */
  /* the server sends a beat every 15 seconds, so the screens can tell a live connection from a stale one */
  const live = window.GDLIVE = {beat: 0, open: () => es.readyState === 1};
  es.addEventListener('beat', () => { live.beat = Date.now(); });
  es.onmessage = e => { live.beat = Date.now(); const x = JSON.parse(e.data), p = x.p; if (late) late.push(x); put(x); if (loaded) subs.forEach(s => hit(s, p) && wake(s)); };
  const on = (path, doc, cb) => { const s = {path, doc, cb}; subs.add(s); if (loaded) wake(s); return () => subs.delete(s); };
  const db = {
    doc: path => ({set: v => call('PUT', path, v), delete: () => call('DELETE', path), onSnapshot: cb => on(path, true, cb)}),
    collection: path => ({onSnapshot: cb => on(path, false, cb)})
  };
  const downloads = {save: async ({filename, data}) => { if (window.GrowDoubleApp) return window.GrowDoubleApp.saveText(filename, data); const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], {type: 'text/csv'})); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }};
  window.store = {use: async n => n === 'db' ? db : n === 'downloads' ? downloads : null};
})();
