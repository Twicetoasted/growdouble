/* GrowDouble's charts, shared by the garden page and the camera page, so every chart looks and reads the same:
   purple behind the hours with the lights off, labelled Lights on and Lights off, the target range in green,
   round numbers on the axes, a gap where readings stop, and a line you can drag to read any moment.
   Every chart has a Full screen button, which opens a larger, easier to read view of it. */
(function () {
  'use strict';
  const css = `
:root{--c-off:light-dark(#e7dcf7,#3a2b57);--c-offk:light-dark(#b9a3e0,#7d62b3);--c-aim:light-dark(#2f7d2e,#8ccf6b);--c-line:light-dark(#2b6f8f,#79c2e6)}
.gdc{margin:12px 0 4px}
.gdc figcaption{display:flex;align-items:flex-start;gap:8px;font-weight:700;margin-bottom:2px}
.gdc figcaption .gdc-t{flex:1;min-width:0}
.gdc figcaption .gdc-t .s{display:block;font-weight:400;font-size:14px;color:var(--soft)}
.gdc-x{flex:none;min-height:36px;min-width:44px;padding:0 10px;margin:-6px 0 0;border:1.5px solid var(--ink);border-radius:6px;background:transparent;color:var(--ink);font:600 13px inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.gdc-x svg{width:14px;height:14px}
.gdc>svg{display:block;width:100%;height:auto;touch-action:pan-y;cursor:crosshair}
.gdc text{font-size:11px;fill:var(--soft);font-variant-numeric:tabular-nums}
.gdc .gl{stroke:var(--line);stroke-width:1}.gdc .vt{stroke-dasharray:2 3;opacity:.7}.gdc .mid{stroke:var(--soft);stroke-width:1;opacity:.45}
.gdc .ln{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.gdc .ar{opacity:.1}
.gdc .nt{fill:var(--c-off)}
.gdc .band{fill:var(--c-aim);opacity:.12}.gdc .bd{stroke:var(--c-aim);stroke-width:1.2;stroke-dasharray:4 3;fill:none}
.gdc .lt{font-size:9.5px;font-weight:700;fill:var(--soft)}.gdc .lo{stroke:var(--c-offk);stroke-width:3}.gdc .lon{stroke:var(--line);stroke-width:3}
.gdc .cr{stroke:var(--ink);stroke-width:1}.gdc .now{stroke:var(--soft);stroke-width:1;stroke-dasharray:3 3}
.gdc .mk{stroke:var(--soft);stroke-width:1;stroke-dasharray:3 4}
.gdc .dt{stroke:var(--panel);stroke-width:2}
.gdc .end{stroke:var(--panel);stroke-width:1.5}
.gdc-rd{min-height:1.4em;margin:2px 0 0;font-size:14px}
.gdc-k{display:inline-flex;align-items:center;gap:5px;margin-right:12px;white-space:nowrap}
.gdc-k i{width:12px;height:12px;border-radius:3px;display:inline-block;flex:none}
.gdc-k i.l{height:4px;border-radius:2px}
.gdc.gdc-full{margin:0;position:fixed;inset:0;z-index:1000;background:var(--panel);color:var(--ink);display:flex;flex-direction:column;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));gap:8px;overscroll-behavior:contain}
.gdc-full header{display:flex;align-items:flex-start;gap:12px}
.gdc-full h2{margin:0;font-size:22px;line-height:1.15}
.gdc-full .gdc-sub{margin:2px 0 0;color:var(--soft);font-size:14px}
.gdc-close{margin-left:auto;flex:none;min-width:48px;min-height:48px;border:1.5px solid var(--ink);border-radius:8px;background:transparent;color:var(--ink);font:600 22px inherit;cursor:pointer}
.gdc-stats{display:flex;flex-wrap:wrap;gap:6px 18px}
.gdc-stats div{display:flex;flex-direction:column;min-width:64px}
.gdc-stats span{font-size:12px;color:var(--soft)}
.gdc-stats b{font-size:19px;font-variant-numeric:tabular-nums;line-height:1.2}
.gdc-stats .gdc-sn{flex-direction:row;align-items:center;gap:6px;font-weight:700;font-size:14px;min-width:0;width:100%}
.gdc-plot{position:relative;flex:1;min-height:160px}
.gdc-plot svg{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.gdc-full text{font-size:13px}
.gdc-full .lt{font-size:12px}
.gdc-full .ln{stroke-width:2.5}
.gdc-full .ann{font-size:12px;font-weight:700}
.gdc-tip{min-height:2.9em;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 0;font-size:15px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 16px}
.gdc-tip b{font-variant-numeric:tabular-nums;font-size:18px}.gdc-tip .w{color:var(--soft);font-size:13px;width:100%}
.gdc-rg{display:flex;gap:6px;flex-wrap:wrap}.gdc-rg button{min-height:40px;min-width:56px;padding:0 12px;border:1.5px solid var(--ink);border-radius:8px;background:transparent;color:var(--ink);font:600 14px inherit;cursor:pointer}.gdc-rg button[aria-pressed=true]{background:var(--ink);color:var(--panel)}
.gdc-full .ann,.gdc-full .lt,.gdc-full text{paint-order:stroke;stroke:var(--panel);stroke-width:3px;stroke-linejoin:round}
.gdc-plot{max-height:calc(100vw * 1.2)}
.gdc-legend{display:flex;flex-wrap:wrap;gap:6px 4px;align-items:center}
.gdc-legend button{min-height:40px;padding:0 10px;border:1.5px solid var(--line);border-radius:20px;background:transparent;color:var(--ink);font:600 14px inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.gdc-legend button[aria-pressed=false]{opacity:.45;text-decoration:line-through}
.gdc-legend .gdc-k{font-size:13px;color:var(--soft);padding:0 6px}
.gdc-hint{margin:0;font-size:13px;color:var(--soft)}
@media (prefers-reduced-motion:reduce){.gdc-full *{transition:none!important}}
.gdc-full header,.gdc-full h2{background:none;color:inherit;border:0;box-shadow:none;position:static;padding:0;margin:0}
.gdc-full header{margin:0}
.gdc-stats.gdc-many table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:15px}
.gdc-stats.gdc-many th,.gdc-stats.gdc-many td{padding:2px 14px 2px 0;text-align:left;white-space:nowrap}
.gdc-stats.gdc-many thead th{font-size:12px;font-weight:400;color:var(--soft)}
.gdc-stats.gdc-many td{font-weight:700;font-size:16px}
@media (orientation:landscape) and (max-height:560px){
 .gdc.gdc-full{display:grid;grid-template-columns:minmax(230px,32%) 1fr;grid-template-rows:auto auto auto auto 1fr;column-gap:18px;row-gap:6px;align-content:start}
 .gdc-full>*{grid-column:1;min-width:0}.gdc-full .gdc-plot{grid-column:2;grid-row:1/-1;max-height:none;min-height:0}
 .gdc-full h2{font-size:19px}.gdc-full .gdc-sub{font-size:12px}.gdc-stats b{font-size:16px}.gdc-stats div{min-width:56px}
 .gdc-close{min-width:42px;min-height:42px;font-size:18px}.gdc-rg button{min-height:34px;min-width:0;padding:0 9px;font-size:13px}
 .gdc-tip{min-height:0;font-size:14px}.gdc-tip b{font-size:16px}.gdc-legend button{min-height:34px;font-size:13px}.gdc-hint{display:none}
 .gdc-stats.gdc-many table{font-size:13px}.gdc-stats.gdc-many td{font-size:14px}.gdc-stats.gdc-many th,.gdc-stats.gdc-many td{padding-right:8px}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const c1 = v => v.toFixed(1), esc = s => String(s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[ch]);
  const mins = s => { const m = /^(\d\d):(\d\d)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  /* lights times like {on: '06:00', off: '00:00'}, in the phone's own time */
  function lit(t, L) { const a = mins(L.on), b = mins(L.off); if (a === null || b === null || a === b) return true; const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); return a < b ? m >= a && m < b : m >= a || m < b; }
  function nights(t0, t1, L) { if (!L || L.on === L.off || mins(L.on) === null || mins(L.off) === null) return []; const o = []; let a = null, t = t0; for (; t <= t1; t += 5 * 6e4) { const off = !lit(t, L); if (off && a === null) a = t; if (!off && a !== null) { o.push([a, t]); a = null; } } if (a !== null) o.push([a, t1]); return o; }
  /* round numbers for an axis: steps of 1, 2, 2.5 or 5 times a power of ten */
  function niceTicks(lo, hi, n) { const raw = (hi - lo) / n || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, s = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p, o = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9; v += s) o.push(+v.toFixed(6)); return {ticks: o, step: s}; }
  const hourLbl = d => d.toLocaleTimeString([], {hour: 'numeric'}), dayLbl = d => d.toLocaleDateString([], {weekday: 'short'}), dateLbl = d => d.toLocaleDateString([], {month: 'short', day: 'numeric'});
  /* time marks: labelled ones, and lighter ones between. Midnights are marked with the day's name. */
  function timeTicks(t0, t1, big, pw) {
    const days = (t1 - t0) / 864e5, out = [], room = Math.max(2, (pw || 292) / (big ? 62 : 46));
    if (days <= 1.5) { const h = [1, 2, 3, 6, 12].find(h => days * 24 / h <= room) || 12, d = new Date(t0); d.setMinutes(0, 0, 0);
      for (let t = +d; t <= t1; t += 36e5) { const x = new Date(t); if (t < t0 || x.getHours() % h) continue; const mid = x.getHours() === 0; out.push({t, s: mid ? dayLbl(x) : hourLbl(x), mid}); } }
    else if (days <= 10) { /* a line every midnight, a name on every day that fits */
      const k = Math.ceil(days / room), d = new Date(t0); d.setHours(0, 0, 0, 0); let i = 0;
      for (; +d <= t1; d.setDate(d.getDate() + 1)) { if (+d < t0) continue; const lab = i++ % k === 0;
        out.push({t: +d, s: lab ? (big && k === 1 && days > 3 ? dayLbl(d) + ' ' + d.getDate() : dayLbl(d)) : '', mid: true});
        if (big && days <= room / 2.2) { const n = +d + 432e5; if (n > t0 && n < t1) out.push({t: n, s: hourLbl(new Date(n)), mid: false}); } } }
    else { const d = new Date(t0); d.setHours(0, 0, 0, 0); const k = Math.ceil(days / 7 / room);let w = 0;
      for (; +d <= t1; d.setDate(d.getDate() + 1)) { if (+d < t0) continue; const mon = d.getDay() === 1; if (!mon) continue; const lab = mon && w++ % k === 0; out.push({t: +d, s: lab ? dateLbl(d) : '', mid: mon, minor: !mon}); } }
    return out.filter((x, i, a) => !i || x.t !== a[i - 1].t);
  }
  const when = t => new Date(t).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const shortWhen = t => new Date(t).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'});

  const REG = {}; /* id → {spec, geo} for every chart on screen */
  /* the drawing. W×H in the units of the picture; big for the full-screen view. hide: names of series switched off. */
  function draw(sp, W, H, big, hide) {
    const series = sp.series.map(s => ({...s, pts: s.pts.filter(p => p[0] >= sp.t0 && p[0] <= sp.t1 && Number.isFinite(p[1]))})), shown = series.filter(s => !(hide && hide.has(s.name)));
    const P = shown.flatMap(s => s.pts), bands = sp.bands || [], labels = (big || sp.label !== 0) && sp.nights && sp.nights.length;
    const L = big ? 50 : 40, R = big ? 56 : 8, T = labels ? (big ? 28 : 20) : (big ? 14 : 8), B = big ? 26 : 20, t0 = sp.t0, t1 = sp.t1;
    const vs = P.map(p => p[1]); let lo = Math.min(...vs, ...bands.map(b => b.lo)), hi = Math.max(...vs, ...bands.map(b => b.hi));
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; } if (sp.zero) lo = 0; if (sp.floor && !big && hi < sp.floor) hi = sp.floor; if (hi - lo < 1e-6) { lo -= .5; hi += .5; }
    const nt = niceTicks(lo, hi, big ? 5 : 3); lo = sp.zero ? 0 : Math.min(lo, nt.ticks[0]); hi = Math.max(hi, nt.ticks[nt.ticks.length - 1]); const pad = (hi - lo) * .04; if (!sp.zero) lo -= pad; hi += pad;
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = y => T + (hi - y) / (hi - lo) * (H - T - B), gap = Math.max((t1 - t0) / 120, 20 * 6e4), f = sp.fmt || (v => String(+v.toFixed(2))), tk = sp.tick || f;
    let o = '';
    for (const [a, b] of sp.nights || []) o += `<rect x="${c1(X(a))}" width="${c1(Math.max(0, X(b) - X(a)))}" y="${T}" height="${H - T - B}" class="nt"/>`;
    for (const b of bands) { const x1 = X(Math.max(t0, b.a)), x2 = X(Math.min(t1, b.b)); if (x2 <= x1) continue; o += `<rect x="${c1(x1)}" width="${c1(x2 - x1)}" y="${c1(Y(b.hi))}" height="${c1(Math.max(0, Y(b.lo) - Y(b.hi)))}" class="band"/><path d="M${c1(x1)} ${c1(Y(b.hi))}H${c1(x2)}M${c1(x1)} ${c1(Y(b.lo))}H${c1(x2)}" class="bd"/>`; }
    if (labels) { const segs = []; let a = t0; for (const [x, y] of sp.nights) { if (x > a) segs.push([a, x, 'Lights on']); segs.push([x, y, 'Lights off']); a = y; } if (a < t1) segs.push([a, t1, 'Lights on']);
      for (const [a2, b2, s] of segs) { const w = X(b2) - X(a2); if (w < 3) continue; o += `<line x1="${c1(X(a2) + 1.5)}" x2="${c1(X(b2) - 1.5)}" y1="${T - 3}" y2="${T - 3}" class="${s === 'Lights off' ? 'lo' : 'lon'}"/>`; if (w > (big ? 70 : 52)) o += `<text x="${c1((X(a2) + X(b2)) / 2)}" y="${T - (big ? 9 : 7)}" text-anchor="middle" class="lt">${s}</text>`; } }
    for (const v of nt.ticks.filter(v => v >= lo && v <= hi)) o += `<line x1="${L}" x2="${W - R}" y1="${c1(Y(v))}" y2="${c1(Y(v))}" class="gl"/><text x="${L - 6}" y="${c1(Y(v) + 4)}" text-anchor="end">${esc(tk(v))}</text>`;
    for (const k of timeTicks(t0, t1, big, W - L - R)) { const x = X(k.t); if (x < L - 1 || x > W - R + 1) continue; o += `<line x1="${c1(x)}" x2="${c1(x)}" y1="${T}" y2="${H - B}" class="gl vt${k.mid && big ? ' mid' : ''}"/>`; if (k.s) o += `<text x="${c1(x)}" y="${H - (big ? 7 : 5)}" text-anchor="middle"${k.mid && big ? ' font-weight="700"' : ''}>${esc(k.s)}</text>`; }
    for (const m of sp.marks || []) { const x = X(m.t); if (x > L && x < W - R) o += `<line x1="${c1(x)}" x2="${c1(x)}" y1="${T}" y2="${H - B}" class="mk"><title>${esc(m.label || '')}</title></line>`; }
    /* a line through readings close together, a dot for one on its own, a light fill under a chart's only line */
    for (const s of shown) {
      const runs = []; for (const p of s.pts) { const r = runs[runs.length - 1]; if (r && p[0] - r[r.length - 1][0] <= (s.gap || gap)) r.push(p); else runs.push([p]); }
      for (const r of runs) {
        if (r.length < 2) { o += `<circle cx="${c1(X(r[0][0]))}" cy="${c1(Y(r[0][1]))}" r="${big ? 3 : 2.2}" fill="${s.c}"/>`; continue; }
        const d = r.map((p, i) => (i ? 'L' : 'M') + c1(X(p[0])) + ' ' + c1(Y(p[1]))).join('');
        o += `<path d="${d}" class="ln" style="stroke:${s.c}"/>`;
      }
      if (s.pts.length && s.pts.length < 13 && !big) o += s.pts.map(p => `<circle cx="${c1(X(p[0]))}" cy="${c1(Y(p[1]))}" r="2.6" fill="${s.c}"/>`).join('');
    }
    if (big) {
      /* the latest value at the right of each line, and the low and high of a chart's only line */
      const ends = shown.filter(s => s.pts.length).map(s => ({s, p: s.pts[s.pts.length - 1]})).sort((a, b) => Y(a.p[1]) - Y(b.p[1])); let lastY = -99;
      for (const e of ends) { e.y = Math.max(lastY + 16, Y(e.p[1])); lastY = e.y; } for (let i = ends.length - 1, lim = H - B; i >= 0; i--) { ends[i].y = Math.min(ends[i].y, lim); lim = ends[i].y - 16; }
      for (const e of ends) { const y = e.y; o += `<circle cx="${c1(X(e.p[0]))}" cy="${c1(Y(e.p[1]))}" r="4.5" fill="${e.s.c}" class="end"/><text x="${c1(W - R + 6)}" y="${c1(y + 4)}" class="ann" style="fill:${e.s.c}">${esc(f(e.p[1]))}</text>`; }
      if (shown.length === 1 && shown[0].pts.length > 2) { const p = shown[0].pts, mx = p.reduce((a, b) => b[1] > a[1] ? b : a), mn = p.reduce((a, b) => b[1] < a[1] ? b : a);
        const lab = (q, t, up) => { const x = Math.min(W - R - 40, Math.max(L + 40, X(q[0]))), y = Y(q[1]) + (up ? -8 : 16); return `<circle cx="${c1(X(q[0]))}" cy="${c1(Y(q[1]))}" r="3" fill="none" stroke="var(--ink)" stroke-width="1.5"/><text x="${c1(x)}" y="${c1(Math.max(T + 12, Math.min(H - B - 4, y)))}" text-anchor="middle" class="ann" fill="var(--ink)">${t} ${esc(f(q[1]))}</text>`; };
        if (mx[1] !== mn[1]) o += lab(mx, 'high', true) + lab(mn, 'low', false); }
      for (const b of bands.slice(-1)) { const x2 = X(Math.min(t1, b.b)); if (x2 - L > 120) o += `<text x="${c1(x2 - 6)}" y="${c1(Y(b.hi) - 5)}" text-anchor="end" class="lt" style="fill:var(--c-aim)">target ${esc(tk(b.lo))}–${esc(tk(b.hi))}</text>`; }
    }
    o += `<line x1="${W - R}" x2="${W - R}" y1="${T}" y2="${H - B}" class="now"/>`;
    o += `<g class="hv" visibility="hidden"><line y1="${T}" y2="${H - B}" class="cr"/>${shown.map(s => `<circle r="${big ? 6 : 4.5}" class="dt" style="fill:${s.c}"/>`).join('')}</g>`;
    return {svg: o, geo: {X, Y, L, R, W, H, T, B, t0, t1, f, series: shown}};
  }
  const nearest = (pts, t, w) => { let b = null; for (const p of pts) if (!b || Math.abs(p[0] - t) < Math.abs(b[0] - t)) b = p; return b && Math.abs(b[0] - t) <= w ? b : null; };
  const legend = series => series.length > 1 ? series.map(s => `<span class="gdc-k"><i class="l" style="background:${s.c}"></i>${esc(s.name)}</span>`).join('') : '&nbsp;';
  const EXPAND = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';

  /* one chart, as HTML. spec: {id, title, sub, series [{name, c, pts [[t, v]], gap}], t0, t1, fmt, tick, bands [{a, b, lo, hi}], nights [[a, b]], label, zero, floor, marks [{t, label}], H, note} */
  function figure(sp) {
    const W = 340, H = (sp.H || 132) + (sp.label !== 0 && sp.nights && sp.nights.length ? 12 : 0), d = draw(sp, W, H, false, null); REG[sp.id] = {sp, geo: d.geo};
    if (F && F.id === sp.id) { const n = sp; setTimeout(() => { if (F && F.id === n.id) F.update(n); }, 0); }
    const s0 = d.geo.series.length === 1 ? d.geo.series[0].pts.map(p => p[1]) : [], sum = sp.sub != null ? sp.sub : s0.length > 1 ? `<span class="s">Low ${esc(d.geo.f(Math.min(...s0)))} · high ${esc(d.geo.f(Math.max(...s0)))}</span>` : '';
    return `<figure class="gdc" data-gdc="${esc(sp.id)}"><figcaption><span class="gdc-t">${esc(sp.title)}${sum}</span><button type="button" class="gdc-x" data-gdc-open="${esc(sp.id)}" aria-label="Open ${esc(sp.title)} full screen">${EXPAND}<span>Full screen</span></button></figcaption><svg viewBox="0 0 ${W} ${H}" data-gdc-svg="${esc(sp.id)}" role="img" aria-label="${esc(sp.title)}${s0.length ? `, from ${esc(d.geo.f(Math.min(...s0)))} to ${esc(d.geo.f(Math.max(...s0)))}` : ''}">${d.svg}</svg><p class="gdc-rd">${legend(d.geo.series)}</p></figure>`;
  }
  /* the line and dots at a moment, on one drawn chart */
  function mark(svgEl, geo, t) {
    const g = svgEl.querySelector('.hv'); if (!g) return null; const w = Math.max((geo.t1 - geo.t0) / 100, 15 * 6e4), hits = geo.series.map(s => nearest(s.pts, t, w)), h0 = hits.find(Boolean), x = geo.X(h0 ? h0[0] : t);
    g.setAttribute('visibility', 'visible'); const ln = g.querySelector('line'); ln.setAttribute('x1', x); ln.setAttribute('x2', x);
    g.querySelectorAll('circle').forEach((e, i) => { const h = hits[i]; e.setAttribute('visibility', h ? 'visible' : 'hidden'); if (h) { e.setAttribute('cx', geo.X(h[0])); e.setAttribute('cy', geo.Y(h[1])); } });
    return {hits, h0, x};
  }
  /* every chart inside root reads the same moment as the one being dragged */
  function cross(root, t) {
    for (const el of root.querySelectorAll('svg[data-gdc-svg]')) {
      const r = REG[el.dataset.gdcSvg]; if (!r) continue; const tt = Math.max(r.geo.t0, Math.min(r.geo.t1, t)), m = mark(el, r.geo, tt), rd = el.parentNode.querySelector('.gdc-rd'); if (!rd || !m) continue;
      rd.innerHTML = !m.h0 ? `No reading near ${esc(shortWhen(tt))}` : `${esc(shortWhen(m.h0[0]))}: ` + r.geo.series.map((s, i) => `${r.geo.series.length > 1 ? `<span class="gdc-k"><i class="l" style="background:${s.c}"></i>${esc(s.name)}</span> ` : ''}<b>${m.hits[i] ? esc(r.geo.f(m.hits[i][1])) : '–'}</b>`).join(' ');
    }
  }
  const bound = new WeakSet();
  function bind(root) {
    if (!root || bound.has(root)) return; bound.add(root);
    for (const ty of ['pointerdown', 'pointermove']) root.addEventListener(ty, e => {
      const el = e.target.closest && e.target.closest('svg[data-gdc-svg]'), r = el && REG[el.dataset.gdcSvg]; if (!r || (ty === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons)) return;
      const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * r.geo.W; cross(root, r.geo.t0 + (x - r.geo.L) / (r.geo.W - r.geo.L - r.geo.R) * (r.geo.t1 - r.geo.t0));
    });
    root.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-gdc-open]'); if (b) { e.preventDefault(); open(b.dataset.gdcOpen, b); } });
  }

  /* ───────── full screen ───────── */
  let F = null;
  function stats(sp, geo) {
    const out = [];
    for (const s of geo.series) {
      const v = s.pts.map(p => p[1]); if (!v.length) continue; const avg = v.reduce((a, b) => a + b, 0) / v.length, b = sp.bands || [];
      let inT = null; if (b.length && geo.series.length === 1) { let n = 0, k = 0; for (const p of s.pts) { const bd = b.find(x => p[0] >= x.a && p[0] <= x.b); if (!bd) continue; n++; if (p[1] >= bd.lo && p[1] <= bd.hi) k++; } if (n) inT = Math.round(k / n * 100); }
      out.push({s, now: v[v.length - 1], lo: Math.min(...v), hi: Math.max(...v), avg, inT});
    }
    return out;
  }
  function open(id, from) {
    const r = REG[id]; if (!r) return; close(true);
    let sp = r.sp; const hide = new Set(), el = document.createElement('div'); el.className = 'gdc gdc-full'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'gdc-ft');
    el.innerHTML = `<header><div><h2 id="gdc-ft"></h2><p class="gdc-sub"></p></div><button type="button" class="gdc-close" aria-label="Close full screen">✕</button></header>
      <div class="gdc-rg" role="group" aria-label="Time range"></div><div class="gdc-stats"></div><div class="gdc-tip" aria-live="polite"></div><div class="gdc-plot"><svg></svg></div><div class="gdc-legend"></div><p class="gdc-hint"></p>`;
    document.body.append(el); const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const svg = el.querySelector('.gdc-plot svg'), plot = el.querySelector('.gdc-plot'), tip = el.querySelector('.gdc-tip');
    let geo = null, at = null;
    const head = () => {
      const days = (sp.t1 - sp.t0) / 864e5, range = days <= 1.5 ? `Last ${Math.round(days * 24)} hours` : `${new Date(sp.t0).toLocaleDateString([], {month: 'short', day: 'numeric'})} to ${new Date(sp.t1).toLocaleDateString([], {month: 'short', day: 'numeric'})}`;
      el.querySelector('h2').textContent = sp.title; el.querySelector('.gdc-sub').textContent = range + (sp.note ? ' · ' + sp.note : ''); svg.setAttribute('aria-label', sp.title + ', ' + range);
      const rg = el.querySelector('.gdc-rg'), R = sp.ranges; rg.hidden = !R;
      if (R) { rg.innerHTML = R.opts.map(([d, t]) => `<button type="button" data-d="${d}" aria-pressed="${d === R.now}">${esc(t)}</button>`).join(''); rg.querySelectorAll('button').forEach(b => b.onclick = () => { if (+b.dataset.d === R.now) return; rg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); tip.innerHTML = '<span class="w">Loading…</span>'; at = null; R.pick(+b.dataset.d); }); }
    };
    const hint = () => { el.querySelector('.gdc-hint').textContent = 'Drag across the chart to read any moment.' + (innerHeight > innerWidth && innerWidth < 700 ? ' Turn your phone sideways for a wider chart.' : ''); };
    const idle = () => { if (!geo) return; const last = geo.series.filter(s => s.pts.length).map(s => s.pts[s.pts.length - 1][0]), t = Math.max(...last, 0); tip.innerHTML = t ? `<span class="w">Latest reading, ${esc(when(t))}. Drag across the chart to read another moment.</span>` : '<span class="w">No readings in this range yet.</span>'; };
    const paint = () => {
      const W = Math.max(280, plot.clientWidth), H = Math.max(160, plot.clientHeight), d = draw(sp, W, H, true, hide); geo = d.geo;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = d.svg; hint();
      const S = stats(sp, geo), f = geo.f;
      const st = el.querySelector('.gdc-stats'); st.classList.toggle('gdc-many', S.length > 1);
      st.innerHTML = S.length > 1 ? `<table><thead><tr><th></th><th>Latest</th><th>Low</th><th>High</th><th>Average</th></tr></thead><tbody>${S.map(x => `<tr><th><span class="gdc-k" style="margin:0"><i class="l" style="background:${x.s.c}"></i>${esc(x.s.name)}</span></th><td>${esc(f(x.now))}</td><td>${esc(f(x.lo))}</td><td>${esc(f(x.hi))}</td><td>${esc(f(x.avg))}</td></tr>`).join('')}</tbody></table>`
        : S.map(x => `<div><span>Latest</span><b>${esc(f(x.now))}</b></div><div><span>Low</span><b>${esc(f(x.lo))}</b></div><div><span>High</span><b>${esc(f(x.hi))}</b></div><div><span>Average</span><b>${esc(f(x.avg))}</b></div>${x.inT != null ? `<div><span>Time in target</span><b>${x.inT}%</b></div>` : ''}`).join('');
      if (at != null) show(at); else idle();
    };
    const leg = () => {
      el.querySelector('.gdc-legend').innerHTML = (sp.series.length > 1 ? sp.series.map(s => `<button type="button" data-n="${esc(s.name)}" aria-pressed="${!hide.has(s.name)}"><i class="gdc-k" style="padding:0;margin:0"><i class="l" style="background:${s.c};width:14px"></i></i>${esc(s.name)}</button>`).join('') : '')
        + (sp.nights && sp.nights.length ? '<span class="gdc-k"><i style="background:var(--c-off);border:1px solid var(--c-offk)"></i>Lights off</span>' : '')
        + ((sp.bands || []).length ? '<span class="gdc-k"><i style="background:var(--c-aim);opacity:.35"></i>Target range</span>' : '')
        + ((sp.marks || []).length ? '<span class="gdc-k"><i class="l" style="background:repeating-linear-gradient(90deg,var(--soft) 0 3px,transparent 3px 6px)"></i>Water change or reading</span>' : '');
      el.querySelectorAll('.gdc-legend button').forEach(b => b.onclick = () => { const n = b.dataset.n; if (hide.has(n)) hide.delete(n); else if (hide.size < sp.series.length - 1) hide.add(n); leg(); paint(); });
    };
    const show = t => {
      at = t; const m = mark(svg, geo, Math.max(geo.t0, Math.min(geo.t1, t))); if (!m) return;
      if (!m.h0) { tip.innerHTML = `<span class="w">No reading near ${esc(when(t))}</span>`; return; }
      const lights = sp.nights && sp.nights.length ? (sp.nights.some(([a, b]) => m.h0[0] >= a && m.h0[0] < b) ? 'Lights off' : 'Lights on') : '';
      const bd = (sp.bands || []).find(x => m.h0[0] >= x.a && m.h0[0] <= x.b), one = geo.series.length === 1 && m.hits[0];
      const aim = bd && one ? (m.hits[0][1] < bd.lo ? 'below target' : m.hits[0][1] > bd.hi ? 'above target' : 'in target') : '';
      tip.innerHTML = `<span class="w">${esc([when(m.h0[0]), lights, aim].filter(Boolean).join(' · '))}</span>` + geo.series.map((s, i) => `<span class="gdc-k" style="margin:0"><i class="l" style="background:${s.c}"></i>${geo.series.length > 1 ? esc(s.name) + ' ' : ''}<b>${m.hits[i] ? esc(geo.f(m.hits[i][1])) : '–'}</b></span>`).join('');
    };
    const pick = e => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * geo.W; show(geo.t0 + (x - geo.L) / (geo.W - geo.L - geo.R) * (geo.t1 - geo.t0)); };
    svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); pick(e); });
    svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
    svg.addEventListener('keydown', e => { if (!geo) return; const step = (geo.t1 - geo.t0) / 60, t = at == null ? geo.t1 : at; if (e.key === 'ArrowLeft') { show(t - step); e.preventDefault(); } if (e.key === 'ArrowRight') { show(t + step); e.preventDefault(); } });
    svg.setAttribute('tabindex', '0');
    const ro = new ResizeObserver(() => paint()); ro.observe(plot);
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    el.querySelector('.gdc-close').onclick = () => close();
    /* Back closes it too */
    try { history.pushState({gdc: 1}, ''); } catch (e) { /* not allowed here */ }
    const pop = () => close(true);
    addEventListener('popstate', pop);
    /* the page redrew this chart (new readings, or another range): show the new one */
    const update = n => { sp = n; for (const h of [...hide]) if (!sp.series.some(s => s.name === h)) hide.delete(h); head(); leg(); paint(); };
    F = {id, el, ro, key, pop, from, prevOverflow, update};
    head(); leg(); paint(); el.querySelector('.gdc-close').focus({preventScroll: true});
  }
  function close(fromBack) {
    if (!F) return; const f = F; F = null;
    f.ro.disconnect(); document.removeEventListener('keydown', f.key); removeEventListener('popstate', f.pop); f.el.remove(); document.body.style.overflow = f.prevOverflow;
    if (!fromBack) { try { if (history.state && history.state.gdc) history.back(); } catch (e) { /* fine */ } }
    const back = f.from && f.from.isConnected ? f.from : document.querySelector(`[data-gdc-open="${f.id}"]`); if (back) back.focus({preventScroll: true});
  }
  window.GDC = {figure, bind, cross, open, close, nights, lit, niceTicks, timeTicks, legend};
})();
