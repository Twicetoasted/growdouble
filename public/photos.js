/* GrowDouble's full-screen photo viewer, shared by the camera page and the garden page.
   The photo at full resolution, to zoom into a leaf: pinch, drag, double-tap, or Actual size for one photo pixel to one screen pixel.
   Tools for a closer look: the plant boxes, the leaf color map, True color (takes out the grow lights' tint), brightness and contrast,
   an earlier photo side by side or under a slider, a leaf check with the readings and what to look for, and a note on the plant's timeline. */
(function () {
  'use strict';
  const P = '/api/photo/';
  const css = `
.gdp{position:fixed;inset:0;z-index:1100;background:#0b0b0b;color:#eee;display:flex;flex-direction:column;font:15px/1.35 inherit;overscroll-behavior:contain;-webkit-user-select:none;user-select:none;color-scheme:dark}
.gdp button,.gdp a.gdp-b{font:600 14px inherit;color:#eee;background:#1d1d1d;border:1.5px solid #4a4a4a;border-radius:8px;min-height:44px;min-width:44px;padding:0 12px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;flex:none}
.gdp button[aria-pressed=true]{background:#eee;color:#111;border-color:#eee}
.gdp [hidden]{display:none!important}
.gdp button:disabled{opacity:.4;cursor:default}
.gdp button:focus-visible,.gdp a:focus-visible{outline:3px solid #c7a6f5;outline-offset:2px}
.gdp svg.i{width:18px;height:18px;flex:none}
.gdp-top{display:flex;align-items:center;gap:10px;padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 6px max(10px,env(safe-area-inset-left))}
.gdp-top .gdp-t{flex:1;min-width:0}
.gdp-top .gdp-t b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gdp-top .gdp-t span{font-size:13px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.gdp-chips{display:flex;gap:6px;overflow-x:auto;padding:0 10px 6px;scrollbar-width:none}
.gdp-chips::-webkit-scrollbar,.gdp-tools::-webkit-scrollbar,.gdp-strip::-webkit-scrollbar{display:none}
.gdp-chips button{min-height:36px;border-radius:18px;font-size:13px}
.gdp-view{position:relative;flex:1;min-height:0;display:flex;gap:2px;background:#000}
.gdp-view.col{flex-direction:column}
.gdp-pane{position:relative;flex:1;min-width:0;min-height:0;overflow:hidden;touch-action:none;cursor:grab}
.gdp-pane.drag{cursor:grabbing}
.gdp-stage{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.gdp-stage img,.gdp-stage canvas,.gdp-stage svg{position:absolute;left:0;top:0;display:block;pointer-events:none}
.gdp-stage img{image-rendering:auto}
.gdp.px .gdp-stage img{image-rendering:pixelated}
.gdp-stage svg rect{fill:none;vector-effect:non-scaling-stroke}
.gdp-ph{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;filter:blur(2px);opacity:.8}
.gdp-clip{position:absolute;inset:0;pointer-events:none}
.gdp-handle{position:absolute;top:0;bottom:0;width:44px;margin-left:-22px;cursor:ew-resize;touch-action:none;display:flex;align-items:center;justify-content:center}
.gdp-handle::before{content:"";position:absolute;top:0;bottom:0;left:21px;width:2px;background:#fff;box-shadow:0 0 0 1px #0008}
.gdp-handle i{position:relative;width:36px;height:36px;border-radius:50%;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;font:700 15px inherit;font-style:normal;box-shadow:0 2px 8px #0009}
.gdp-tag{position:absolute;bottom:8px;max-width:calc(50% - 16px);overflow:hidden;text-overflow:ellipsis;background:#000b;color:#fff;border-radius:6px;padding:3px 8px;font-size:12px;font-weight:700;pointer-events:none;white-space:nowrap;z-index:2}
.gdp-lab{position:absolute;background:#fff;color:#111;font:700 12px inherit;padding:1px 6px;border-radius:4px;white-space:nowrap;pointer-events:none;transform:translateY(-100%);max-width:40vw;overflow:hidden;text-overflow:ellipsis}
.gdp-lab.on{background:#ff2fa0;color:#fff}
.gdp-busy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#000c;padding:8px 14px;border-radius:8px;font-size:14px;pointer-events:none;z-index:3}
.gdp-zoom{position:absolute;right:8px;top:8px;background:#000b;padding:3px 8px;border-radius:6px;font-size:12px;font-weight:700;pointer-events:none;z-index:3;font-variant-numeric:tabular-nums}
.gdp-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:3;background:#000a!important;border-color:#666!important;min-width:48px!important;min-height:64px!important;font-size:22px!important}
.gdp-nav.l{left:8px}.gdp-nav.r{right:8px}
.gdp-sheet{background:#151515;border-top:1px solid #333;padding:10px max(12px,env(safe-area-inset-right)) 10px max(12px,env(safe-area-inset-left));max-height:46vh;overflow:auto;user-select:text;-webkit-user-select:text}
.gdp-sheet h3{margin:0 0 6px;font-size:16px}
.gdp-sheet p{margin:6px 0}
.gdp-sheet .s{color:#aaa;font-size:13px}
.gdp-sheet label{display:flex;align-items:center;gap:10px;margin:6px 0;font-size:14px}
.gdp-sheet input[type=range]{flex:1;accent-color:#c7a6f5;min-height:32px}
.gdp-sheet textarea{width:100%;box-sizing:border-box;min-height:70px;background:#0b0b0b;color:#eee;border:1.5px solid #4a4a4a;border-radius:8px;padding:8px;font:15px inherit}
.gdp-row{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.gdp-tbl{border-collapse:collapse;font-variant-numeric:tabular-nums;margin:4px 0}
.gdp-tbl{width:100%}.gdp-tbl td,.gdp-tbl th{padding:3px 8px 3px 0;text-align:left;font-size:14px}
.gdp-tbl th{font-weight:400;color:#aaa}
.gdp-tbl i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
.gdp-up{color:#ffb4a0}.gdp-down{color:#9fe0a6}
.gdp-sheet ul{margin:4px 0;padding-left:20px}.gdp-sheet li{margin:4px 0}
.gdp-tools{display:flex;gap:6px;overflow-x:auto;padding:8px max(10px,env(safe-area-inset-right)) 6px max(10px,env(safe-area-inset-left));scrollbar-width:none}
.gdp-strip{display:flex;gap:4px;overflow-x:auto;padding:0 10px max(8px,env(safe-area-inset-bottom));scrollbar-width:none}
.gdp-strip button{padding:0!important;min-width:0!important;min-height:0!important;width:72px;height:48px;border-radius:5px!important;overflow:hidden;position:relative;border-width:2px!important}
.gdp-strip button img{width:100%;height:100%;object-fit:cover;display:block}
.gdp-strip button span{position:absolute;left:0;right:0;bottom:0;background:#000a;font-size:10px;font-weight:600;color:#fff;line-height:1.4}
.gdp-strip button[aria-pressed=true]{border-color:#ff2fa0!important;background:#000!important}
.gdp-strip button.ref{border-color:#c7a6f5!important}
.gdp-strip .day{flex:none;writing-mode:vertical-rl;transform:rotate(180deg);font-size:11px;color:#aaa;padding:0 2px;text-align:center}
.gdp-toast{position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 64px);transform:translateX(-50%);background:#eee;color:#111;padding:7px 12px;border-radius:8px;font-weight:600;font-size:14px;z-index:5;width:max-content;max-width:min(90vw,480px);text-align:center;pointer-events:none}
.gdp.bare .gdp-top,.gdp.bare .gdp-chips,.gdp.bare .gdp-tools,.gdp.bare .gdp-strip,.gdp.bare .gdp-sheet,.gdp.bare .gdp-nav{display:none}
@media (orientation:landscape) and (min-width:700px){
 .gdp{display:grid;grid-template-columns:minmax(0,1fr) minmax(270px,34%);grid-template-rows:auto auto minmax(0,1fr) auto auto}
 .gdp-top{grid-column:1/-1;grid-row:1}.gdp-chips{grid-column:1;grid-row:2}.gdp-view{grid-column:1;grid-row:3/5}.gdp-strip{grid-column:1;grid-row:5;padding-top:6px}
 .gdp-sheet{grid-column:2;grid-row:2/4;max-height:none;border-top:0;border-left:1px solid #333}.gdp-tools{grid-column:2;grid-row:4/6;flex-wrap:wrap;align-content:flex-start;border-left:1px solid #333;overflow:visible}
 .gdp-sheet[hidden]+.gdp-tools{grid-row:2/6}
 .gdp-tools button{min-height:40px;padding:0 10px}}
@media (orientation:landscape) and (max-height:560px){.gdp-chips{display:none}.gdp-view{grid-row:2/5}.gdp-sheet{grid-row:2/4}.gdp-strip button{height:40px;width:60px}.gdp-top{padding-top:4px;padding-bottom:4px}.gdp button{min-height:38px}.gdp-tools button{min-height:36px;font-size:13px}.gdp-top .gdp-t span{display:none}}
@media (hover:none){.gdp-nav{display:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const url = (cam, file, thumb) => P + cam + '/' + (thumb ? file.replace('.jpg', '_t.jpg') : file);
  const nice = ts => new Date(ts).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const hm = ts => new Date(ts).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  const dayName = ts => new Date(ts).toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});
  const short = ts => new Date(ts).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const tms = r => +new Date(r.ts), kOf = r => r.ts + '|' + r.file;
  const gap = (a, b) => { const h = Math.round(Math.abs(tms(a) - tms(b)) / 36e5); return h < 1 ? 'about the same time' : h < 36 ? `${h} hour${h === 1 ? '' : 's'} ${tms(b) < tms(a) ? 'earlier' : 'later'}` : `${Math.round(h / 24)} days ${tms(b) < tms(a) ? 'earlier' : 'later'}`; };
  const pc = v => v == null ? '–' : (+v).toFixed(v < 10 ? 1 : 0) + '%';
  const I = {
    l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', one: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M11 9l2-1v8"/>',
    box: '<rect x="4" y="6" width="9" height="12"/><rect x="15" y="9" width="5" height="9"/>', map: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>', wb: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/>', adj: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    cmp: '<rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/>', chk: '<path d="M5 12l4 4 10-10"/>', note: '<path d="M5 4h10l4 4v12H5z"/><path d="M8 12h8M8 16h5"/>', dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', cam: '<rect x="3" y="7" width="18" height="12" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 7l2-3h4l2 3"/>'
  };
  const ic = k => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

  let V = null;
  /* o: {cam: {id, name, zones}, file, zone, list, more (async, the full list), title(zone) → name, plantOf(zone id, photo) → {id, name, purple} or null,
         note(plant id, text, photo) → promise, link: address of the camera page} */
  function open(o) {
    close(true);
    const el = document.createElement('div'); el.className = 'gdp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Photo, full screen');
    el.innerHTML = `<div class="gdp-top"><button data-k="close" aria-label="Close full screen">${ic('x')}</button><div class="gdp-t"><b></b><span></span></div>${o.link ? `<a class="gdp-b" href="${esc(o.link)}" aria-label="Open the camera page">${ic('cam')}</a>` : ''}<a class="gdp-b" data-k="dl" download aria-label="Download the full photo">${ic('dl')}</a></div>
      <div class="gdp-chips" role="group" aria-label="Zoom to a plant"></div>
      <div class="gdp-view"></div>
      <div class="gdp-sheet" hidden></div>
      <div class="gdp-tools" role="toolbar" aria-label="Photo tools">
        <button data-k="prev" aria-label="Earlier photo">${ic('l')}</button><button data-k="next" aria-label="Later photo">${ic('r')}</button>
        <button data-k="fit">${ic('fit')}Fit</button><button data-k="one">${ic('one')}Actual size</button>
        <button data-k="boxes" aria-pressed="false">${ic('box')}Boxes</button><button data-k="map" aria-pressed="false">${ic('map')}Color map</button>
        <button data-k="wb" aria-pressed="false">${ic('wb')}True color</button><button data-k="adjust" aria-pressed="false">${ic('adj')}Adjust</button>
        <button data-k="compare" aria-pressed="false">${ic('cmp')}Compare</button><button data-k="check" aria-pressed="false">${ic('chk')}Leaf check</button>
        <button data-k="note" aria-pressed="false">${ic('note')}Note</button></div>
      <div class="gdp-strip" aria-label="All photos"></div><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs></defs></svg>`;
    document.body.append(el);
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const S = {o, el, list: (o.list || []).slice().sort((a, b) => tms(a) - tms(b)), i: 0, z: 1, u: .5, v: .5, boxes: !!(o.cam.zones || []).length, map: false, mapA: .85, wb: false, wbPick: false, bright: 0, contrast: 1, cmp: null, focus: o.zone || null, sheet: null, pickRef: false, layers: {}, panes: [], prevOverflow, from: document.activeElement};
    V = S;
    const want = r => r.file === o.file && (!o.ts || r.ts === o.ts); S.i = S.list.findIndex(want); if (S.i < 0 && o.file) { S.list.push({file: o.file, ts: o.ts || new Date().toISOString(), zones: [], guess: !o.ts}); S.list.sort((a, b) => tms(a) - tms(b)); S.i = S.list.findIndex(want); } if (S.i < 0) S.i = S.list.length - 1;
    if (!S.list.length) { close(); return; }
    const $ = s => el.querySelector(s);
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || !el.contains(b)) return; const k = b.dataset.k; if (ACT[k]) { e.preventDefault(); ACT[k](b); } });
    const key = e => {
      if (e.target.closest && e.target.closest('textarea,input')) { if (e.key === 'Escape') { e.target.blur(); } return; }
      const m = {Escape: () => S.sheet ? sheet(null) : close(), ArrowLeft: () => go(-1), ArrowRight: () => go(1), '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4), 0: () => fit(), 1: () => actual(), b: () => ACT.boxes(), m: () => ACT.map(), t: () => ACT.wb(), c: () => ACT.compare(), l: () => ACT.check()}[e.key];
      if (m) { e.preventDefault(); m(); }
    };
    document.addEventListener('keydown', key); S.key = key;
    try { history.pushState({gdp: 1}, ''); } catch (e) { /* fine */ }
    S.pop = () => close(true); addEventListener('popstate', S.pop);
    S.ro = new ResizeObserver(() => apply()); S.ro.observe($('.gdp-view'));
    S.$ = $;
    build(); strip(); chips(); load();
    if (o.more) o.more().then(l => { if (V !== S || !Array.isArray(l) || !l.length) return; let cur = S.list[S.i]; const ref = S.cmp && S.list[S.cmp.i];
      /* a photo opened from a note or a plant's card knows only its file: take its time and readings from the full list */
      if (cur.guess) { const f = l.filter(r => r.file === cur.file).pop(); if (f) { S.list.splice(S.i, 1); cur = f; } }
      const seen = new Map(S.list.map(r => [kOf(r), r])); for (const r of l) if (!seen.has(kOf(r))) seen.set(kOf(r), r); else Object.assign(seen.get(kOf(r)), r);
      S.list = [...seen.values()].sort((a, b) => tms(a) - tms(b)); S.i = Math.max(0, S.list.findIndex(r => kOf(r) === kOf(cur))); if (ref) S.cmp.i = S.list.findIndex(r => kOf(r) === kOf(ref)); if (S.cmp && S.cmp.i < 0) S.cmp = null; const L = S.layers[kOf(cur)] || S.layers[cur.file]; if (L) L.rec = S.list[S.i]; strip(); head(); tools(); if (S.sheet) sheet(S.sheet, true); }).catch(() => {});
    setTimeout(() => { const b = $('[data-k=close]'); if (b) b.focus({preventScroll: true}); }, 0);
  }
  function close(quiet) {
    const S = V; if (!S) return; V = null;
    S.ro.disconnect(); document.removeEventListener('keydown', S.key); removeEventListener('popstate', S.pop); S.el.remove(); document.body.style.overflow = S.prevOverflow;
    if (!quiet) { try { if (history.state && history.state.gdp) history.back(); } catch (e) { /* fine */ } }
    if (S.from && S.from.isConnected) S.from.focus({preventScroll: true});
  }
  const toast = m => { const S = V; if (!S) return; let t = S.el.querySelector('.gdp-toast'); if (!t) { t = document.createElement('div'); t.className = 'gdp-toast'; t.setAttribute('role', 'status'); S.el.append(t); } t.textContent = m; clearTimeout(S.tt); S.tt = setTimeout(() => t.remove(), 3500); };

  /* ── a photo, decoded once and kept while the viewer is open ── */
  function layer(rec) {
    const S = V, k = kOf(rec); if (S.layers[k]) return S.layers[k];
    const L = S.layers[k] = {rec, img: new Image(), ready: false, W: 0, H: 0, gains: null, map: null, fid: 'gdpf' + Object.keys(S.layers).length};
    L.img.decoding = 'async'; L.img.alt = '';
    L.wait = new Promise(res => { L.img.onload = () => { L.W = L.img.naturalWidth; L.H = L.img.naturalHeight; L.ready = true; res(L); }; L.img.onerror = () => { L.bad = true; res(L); }; });
    L.img.src = url(S.o.cam.id, rec.file);
    return L;
  }
  async function load() {
    const S = V; if (!S) return; const rec = S.list[S.i], L = layer(rec), R = S.cmp && layer(S.list[S.cmp.i]);
    head(); strip(); build();
    await Promise.all([L.wait, R && R.wait]); if (V !== S || S.list[S.i] !== rec) return;
    if (L.bad) toast('That photo could not be opened.');
    /* a neighbour starts loading so the next swipe is quick */
    for (const d of [1, -1]) { const n = S.list[S.i + d]; if (n) layer(n); }
    if (S.wb) gainsFor(L); if (R && S.wb) gainsFor(R); if (S.map) { mapFor(L); if (R) mapFor(R); }
    build(); if (S.sheet) sheet(S.sheet, true);
  }

  /* ── the panes: one photo, two side by side, or two under a slider ── */
  function build() {
    const S = V, view = S.$('.gdp-view'), cur = layer(S.list[S.i]), ref = S.cmp ? layer(S.list[S.cmp.i]) : null;
    const wide = view.clientWidth >= view.clientHeight; view.classList.toggle('col', !!(S.cmp && S.cmp.how === 'side' && !wide));
    const panes = !ref ? [[cur]] : S.cmp.how === 'side' ? [[ref], [cur]] : [[cur, ref]];
    view.innerHTML = panes.map((p, n) => `<div class="gdp-pane" data-n="${n}">${p.map((L, j) => `<div class="${j ? 'gdp-clip' : ''}">${L.ready ? '' : `<img class="gdp-ph" alt="" src="${esc(url(S.o.cam.id, L.rec.file, true))}">`}<div class="gdp-stage"></div></div>`).join('')}${!L0(p).ready ? '<div class="gdp-busy">Loading the full photo…</div>' : ''}${ref ? S.cmp.how === 'side' ? `<div class="gdp-tag" style="left:8px;max-width:calc(100% - 16px)">${n ? 'This photo' : esc(gap(S.list[S.i], ref.rec))} · ${esc(short(p[0].rec.ts))}</div>` : `<div class="gdp-tag" style="left:8px">◀ ${esc(short(ref.rec.ts))}</div><div class="gdp-tag" style="right:8px">${esc(short(cur.rec.ts))} ▶</div><div class="gdp-handle" role="slider" tabindex="0" aria-label="Slide between the two photos" aria-valuemin="0" aria-valuemax="100"><i>⇔</i></div>` : ''}<div class="gdp-labs"></div>${n === panes.length - 1 ? '<div class="gdp-zoom"></div>' : ''}</div>`).join('') + `<button class="gdp-nav l" data-k="prev" aria-label="Earlier photo">‹</button><button class="gdp-nav r" data-k="next" aria-label="Later photo">›</button>`;
    S.panes = [...view.querySelectorAll('.gdp-pane')].map((el, n) => ({el, layers: panes[n], stages: [...el.querySelectorAll('.gdp-stage')]}));
    for (const p of S.panes) {
      p.layers.forEach((L, j) => { if (!L.ready) return; const sg = p.stages[j]; sg.style.width = L.W + 'px'; sg.style.height = L.H + 'px'; sg.append(L.img); L.img.style.width = L.W + 'px'; L.img.style.height = L.H + 'px'; L.img.style.filter = S.wb || S.bright || S.contrast !== 1 ? `url(#${L.fid})` : '';
        if (S.map && L.map) { L.map.style.width = L.W + 'px'; L.map.style.height = L.H + 'px'; L.map.style.opacity = S.mapA; sg.append(L.map); }
        if (S.boxes && j === 0) sg.insertAdjacentHTML('beforeend', `<svg width="${L.W}" height="${L.H}" viewBox="0 0 ${L.W} ${L.H}">${(S.o.cam.zones || []).map(z => `<rect x="${z.x * L.W}" y="${z.y * L.H}" width="${z.w * L.W}" height="${z.h * L.H}" stroke="#0009" stroke-width="5"/><rect x="${z.x * L.W}" y="${z.y * L.H}" width="${z.w * L.W}" height="${z.h * L.H}" stroke="${z.id === S.focus ? '#ff2fa0' : '#fff'}" stroke-width="${z.id === S.focus ? 3 : 2}"/>`).join('')}</svg>`); });
      gestures(p);
      const h = p.el.querySelector('.gdp-handle'); if (h) slider(p, h);
    }
    filters(); tools(); apply();
  }
  const L0 = p => p[0];
  function filters() {
    const S = V, defs = S.el.querySelector('defs'), c = S.contrast, b = S.bright;
    defs.innerHTML = Object.values(S.layers).map(L => { const g = S.wb && L.gains ? L.gains : [1, 1, 1]; return `<filter id="${L.fid}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map((ch, i) => `<feFunc${ch} type="linear" slope="${(g[i] * c).toFixed(4)}" intercept="${(.5 * (1 - c) + b).toFixed(4)}"/>`).join('')}</feComponentTransfer></filter>`; }).join('');
  }
  /* where each photo sits: zoom z times the fitted size, centered on (u, v) of the photo */
  function apply() {
    const S = V; if (!S) return;
    for (const p of S.panes) {
      const r = p.el.getBoundingClientRect(), pw = r.width, ph = r.height, M = p.layers[0]; p.pw = pw; p.ph = ph; if (!M.ready || !pw) continue;
      const fitS = Math.min(pw / M.W, ph / M.H), s = fitS * S.z; p.fit = fitS; p.s = s;
      let tx = pw / 2 - S.u * M.W * s, ty = ph / 2 - S.v * M.H * s;
      const iw = M.W * s, ih = M.H * s;
      tx = iw <= pw ? (pw - iw) / 2 : Math.min(0, Math.max(pw - iw, tx)); ty = ih <= ph ? (ph - ih) / 2 : Math.min(0, Math.max(ph - ih, ty));
      if (p === S.panes[0]) { S.u = (pw / 2 - tx) / iw; S.v = (ph / 2 - ty) / ih; }
      p.tx = tx; p.ty = ty;
      p.layers.forEach((L, j) => { if (!L.ready) return; const ls = s * M.W / L.W; p.stages[j].style.transform = `translate(${tx}px,${ty}px) scale(${ls})`; });
      const clip = p.el.querySelector('.gdp-clip'); if (clip && S.cmp) { const x = S.cmp.x * pw; clip.style.clipPath = `inset(0 ${Math.max(0, pw - x)}px 0 0)`; const h = p.el.querySelector('.gdp-handle'); h.style.left = x + 'px'; h.setAttribute('aria-valuenow', Math.round(S.cmp.x * 100)); }
      p.el.querySelector('.gdp-labs').innerHTML = S.boxes ? (S.o.cam.zones || []).map(z => { const x = tx + z.x * iw, y = ty + z.y * ih; if (x > pw || y > ph + 20 || x + z.w * iw < 0 || y + z.h * ih < 0) return ''; return `<span class="gdp-lab${z.id === S.focus ? ' on' : ''}" style="left:${Math.max(0, x).toFixed(0)}px;top:${Math.max(18, y).toFixed(0)}px">${esc(S.o.title(z))}</span>`; }).join('') : '';
    }
    const p = S.panes[S.panes.length - 1], zl = S.el.querySelector('.gdp-zoom'); if (zl && p && p.s) { const dpr = devicePixelRatio || 1; zl.textContent = Math.round(p.s * dpr * 100) + '% of full size'; }
    S.el.classList.toggle('px', !!(p && p.s && p.s * (devicePixelRatio || 1) > 2.2));
  }
  const maxZ = p => Math.max(8, 4 / ((p && p.fit || 1) * (devicePixelRatio || 1)));
  function zoomAt(p, px, py, nz) {
    const S = V; nz = Math.max(1, Math.min(maxZ(p), nz)); if (!p.s) return;
    const M = p.layers[0], ix = (px - p.tx) / (M.W * p.s), iy = (py - p.ty) / (M.H * p.s), s2 = p.fit * nz;
    S.z = nz; S.u = (p.pw / 2 - (px - ix * M.W * s2)) / (M.W * s2); S.v = (p.ph / 2 - (py - iy * M.H * s2)) / (M.H * s2); apply();
  }
  const zoomBy = f => { const p = V && V.panes[0]; if (p) zoomAt(p, p.pw / 2, p.ph / 2, V.z * f); };
  const fit = () => { V.z = 1; V.u = .5; V.v = .5; apply(); };
  const actual = () => { const p = V.panes[0]; if (!p || !p.fit) return; zoomAt(p, p.pw / 2, p.ph / 2, 1 / (p.fit * (devicePixelRatio || 1))); };
  function zoomTo(z) {
    const S = V, p = S.panes[0]; if (!p || !p.fit) return; if (!z) return fit();
    const M = p.layers[0], pad = 1.25, nz = Math.min(maxZ(p), Math.max(1, Math.min(p.pw / (z.w * M.W * pad), p.ph / (z.h * M.H * pad)) / p.fit));
    S.z = nz; S.u = z.x + z.w / 2; S.v = z.y + z.h / 2; apply();
  }

  /* ── touch and mouse ── */
  function gestures(p) {
    const S = V, pts = new Map(); let start = null, lastTap = 0, tapT = 0, pinch = null, moved = false;
    const at = e => { const r = p.el.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
    p.el.addEventListener('pointerdown', e => {
      if (e.target.closest('.gdp-handle,button')) return; p.el.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); p.el.classList.add('drag');
      if (pts.size === 1) { start = {...at(e), t: Date.now(), u: S.u, v: S.v}; moved = false; } else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: S.z, m: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}}; moved = true; }
    });
    p.el.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, at(e));
      if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; zoomAt(p, pinch.m.x, pinch.m.y, pinch.z * d / Math.max(10, pinch.d)); /* follow the fingers as they move */ if (p.s) { const M = p.layers[0]; S.u -= (m.x - pinch.m.x) / (M.W * p.s); S.v -= (m.y - pinch.m.y) / (M.H * p.s); pinch.m = m; pinch.z = S.z; pinch.d = d; apply(); } return; }
      if (!start) return; const q = at(e), dx = q.x - start.x, dy = q.y - start.y; if (Math.hypot(dx, dy) > 8) moved = true;
      if (S.z > 1.02 && p.s) { const M = p.layers[0]; S.u = start.u - dx / (M.W * p.s); S.v = start.v - dy / (M.H * p.s); apply(); }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return; const q = at(e); pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size) return; p.el.classList.remove('drag');
      if (!start) return; const dx = q.x - start.x, dy = q.y - start.y, quick = Date.now() - start.t < 350; const s0 = start; start = null;
      if (!moved && quick) {
        if (S.wbPick) return pickWhite(p, q);
        const now = Date.now(); if (now - lastTap < 320) { clearTimeout(tapT); lastTap = 0; zoomAt(p, q.x, q.y, S.z > 1.3 ? 1 : 3); return; }
        lastTap = now; clearTimeout(tapT); tapT = setTimeout(() => { if (V === S) S.el.classList.toggle('bare'); requestAnimationFrame(apply); }, 330); return;
      }
      if (S.z <= 1.02 && Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy) && Date.now() - s0.t < 800) go(dx < 0 ? 1 : -1);
    };
    p.el.addEventListener('pointerup', up); p.el.addEventListener('pointercancel', up);
    p.el.addEventListener('wheel', e => { e.preventDefault(); const q = at(e); zoomAt(p, q.x, q.y, S.z * Math.exp(-e.deltaY * .0018)); }, {passive: false});
  }
  function slider(p, h) {
    const S = V; const mv = e => { const r = p.el.getBoundingClientRect(); S.cmp.x = Math.max(.02, Math.min(.98, (e.clientX - r.left) / r.width)); apply(); };
    h.addEventListener('pointerdown', e => { e.stopPropagation(); h.setPointerCapture(e.pointerId); mv(e); });
    h.addEventListener('pointermove', e => { if (h.hasPointerCapture(e.pointerId)) mv(e); });
    h.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); S.cmp.x = Math.max(.02, Math.min(.98, S.cmp.x + (e.key === 'ArrowLeft' ? -.05 : .05))); apply(); } });
  }
  function go(d) {
    const S = V, n = S.i + d; if (n < 0 || n >= S.list.length) return toast(d < 0 ? 'This is the first photo.' : 'This is the newest photo.');
    S.i = n; load();
  }

  /* ── True color: the grow lights' tint taken out, from the brightest parts of the photo or a white or gray spot you tap ── */
  function sample(L, x0, y0, w, h, max) {
    const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(L.img, x0, y0, w, h, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height);
  }
  function gainsFor(L, force) {
    if (!L.ready || L.gains && !force) return;
    try {
      const d = sample(L, 0, 0, L.W, L.H, 320).data, ch = [[], [], []];
      for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); if (m < 30 || m > 250) continue; for (let j = 0; j < 3; j++) ch[j].push(d[i + j]); }
      if (ch[0].length < 50) { L.gains = [1, 1, 1]; return; }
      const p = ch.map(a => { a.sort((x, y) => x - y); return a[Math.floor(a.length * .97)] || 255; }), top = Math.max(...p);
      L.gains = p.map(v => Math.max(.5, Math.min(2.5, top / Math.max(8, v))));
    } catch (e) { L.gains = [1, 1, 1]; }
  }
  function pickWhite(p, q) {
    const S = V, L = p.layers[0]; S.wbPick = false; if (!L.ready || !p.s) return;
    const ix = (q.x - p.tx) / p.s, iy = (q.y - p.ty) / p.s, r = Math.max(4, Math.round(L.W / 200));
    const d = sample(L, Math.max(0, ix - r), Math.max(0, iy - r), r * 2, r * 2, 40).data; let s = [0, 0, 0], n = 0;
    for (let i = 0; i < d.length; i += 4) { for (let j = 0; j < 3; j++) s[j] += d[i + j]; n++; }
    if (!n) return; s = s.map(v => v / n); const top = Math.max(...s); if (top < 25) return toast('That spot is too dark. Tap something white or light gray.');
    const g = s.map(v => Math.max(.4, Math.min(3, top / Math.max(6, v))));
    /* the same light on every photo from this camera: the compared photo gets the same correction */
    for (const K of Object.values(S.layers)) K.gains = g.slice(); S.wb = true; S.wbSet = true; filters(); build(); toast('True color set from that spot.'); if (S.sheet) sheet(S.sheet, true);
  }

  /* ── the leaf color map, worked out in the phone from the full photo ── */
  function mapFor(L) {
    const S = V; if (!L.ready || L.map || !window.Analyze) return;
    const k = Math.min(1, 1600 / L.W), c = document.createElement('canvas'); c.width = Math.round(L.W * k); c.height = Math.round(L.H * k); const g = c.getContext('2d');
    const zones = (S.o.cam.zones || []).length ? S.o.cam.zones : [{id: '', x: 0, y: 0, w: 1, h: 1}];
    for (const z of zones) {
      const w = z.w * L.W, h = z.h * L.H; if (w < 4 || h < 4) continue; const d = sample(L, z.x * L.W, z.y * L.H, w, h, 600), pl = S.o.plantOf ? S.o.plantOf(z.id, L.rec) : null;
      let a; try { a = Analyze.analyze(d, {purple: !!(pl && pl.purple)}); } catch (e) { continue; }
      for (let i = 0; i < a.mask.length; i++) { const q = Analyze.PAINT[a.cls[i]]; for (let j = 0; j < 3; j++) d.data[i * 4 + j] = a.mask[i] && q ? q[j] : d.data[i * 4 + j] * .3; }
      const t = document.createElement('canvas'); t.width = d.width; t.height = d.height; t.getContext('2d').putImageData(d, 0, 0); g.drawImage(t, z.x * c.width, z.y * c.height, z.w * c.width, z.h * c.height);
    }
    L.map = c;
  }

  /* ── the top line, the plant buttons, the strip of photos and the tool buttons ── */
  function head() {
    const S = V, r = S.list[S.i]; S.$('.gdp-t b').textContent = S.o.cam.name + ' · ' + nice(r.ts);
    S.$('.gdp-t span').textContent = `Photo ${S.i + 1} of ${S.list.length}${r.status === 'skipped' ? ' · not used for readings (dark or black-and-white)' : ''}${S.cmp ? ' · comparing with ' + nice(S.list[S.cmp.i].ts) : ''}`;
    const dl = S.$('[data-k=dl]'); dl.href = url(S.o.cam.id, r.file); dl.setAttribute('download', `${S.o.cam.name.replace(/[^\w -]+/g, '')} ${r.ts.slice(0, 16).replace('T', ' ').replace(':', '-')}.jpg`);
  }
  function chips() {
    const S = V, zs = S.o.cam.zones || [], c = S.$('.gdp-chips'); c.hidden = !zs.length;
    c.innerHTML = zs.length ? `<button data-k="zone" data-z="" aria-pressed="${!S.focus}">Whole photo</button>` + zs.map(z => `<button data-k="zone" data-z="${esc(z.id)}" aria-pressed="${z.id === S.focus}">${esc(S.o.title(z))}</button>`).join('') : '';
  }
  function strip() {
    const S = V, s = S.$('.gdp-strip'); let last = '';
    s.innerHTML = S.list.map((r, i) => { const d = r.ts.slice(0, 10), sep = d !== last ? `<span class="day">${esc(new Date(r.ts).toLocaleDateString([], {month: 'short', day: 'numeric'}))}</span>` : ''; last = d; return `${sep}<button data-k="pick" data-i="${i}" aria-pressed="${i === S.i}" class="${S.cmp && S.cmp.i === i ? 'ref' : ''}" aria-label="Photo from ${esc(nice(r.ts))}"><img loading="lazy" alt="" src="${esc(url(S.o.cam.id, r.file, true))}"><span>${esc(hm(r.ts))}</span></button>`; }).join('');
    const b = s.querySelector('[aria-pressed=true]'); if (b) b.scrollIntoView({block: 'nearest', inline: 'center'});
  }
  function tools() {
    const S = V, set = (k, v) => { const b = S.$(`.gdp-tools [data-k=${k}]`); if (b) b.setAttribute('aria-pressed', v); };
    set('boxes', S.boxes); set('map', S.map); set('wb', S.wb); set('adjust', S.sheet === 'adjust'); set('compare', !!S.cmp || S.sheet === 'compare'); set('check', S.sheet === 'check'); set('note', S.sheet === 'note');
    S.$('.gdp-tools [data-k=boxes]').hidden = !(S.o.cam.zones || []).length; S.$('.gdp-tools [data-k=note]').hidden = !S.o.note || !plantsHere().length;
    S.$('.gdp-tools [data-k=prev]').disabled = S.i <= 0; S.$('.gdp-tools [data-k=next]').disabled = S.i >= S.list.length - 1;
  }
  const plantsHere = () => { const S = V, r = S.list[S.i]; return (S.o.cam.zones || []).map(z => ({z, p: S.o.plantOf && S.o.plantOf(z.id, r)})).filter(x => x.p); };

  /* ── the panel above the tools ── */
  function nearest(t) { const S = V; let b = -1; S.list.forEach((r, i) => { if (i !== S.i && (b < 0 || Math.abs(tms(r) - t) < Math.abs(tms(S.list[b]) - t))) b = i; }); return b; }
  function sheet(k, keep) {
    const S = V, sh = S.$('.gdp-sheet'); if (!keep && S.sheet === k) k = null; S.sheet = k; sh.hidden = !k;
    if (k === 'adjust') sh.innerHTML = `<h3>Adjust</h3><label>Brightness<input type="range" data-r="bright" min="-0.3" max="0.3" step="0.01" value="${S.bright}"></label><label>Contrast<input type="range" data-r="contrast" min="0.6" max="1.8" step="0.02" value="${S.contrast}"></label>${S.map ? `<label>Color map strength<input type="range" data-r="mapA" min="0.2" max="1" step="0.05" value="${S.mapA}"></label>` : ''}
      <div class="gdp-row"><button data-k="wbpick" aria-pressed="${S.wbPick}">Tap a white or gray spot</button><button data-k="reset">Reset</button></div><p class="s">True color takes out the grow lights’ tint so leaf color looks as it would in daylight. For the best result, tap something white or light gray in the photo, such as a net cup, a tent wall or a ruler. These change only how the photo looks here, not the photo or its readings.</p>`;
    else if (k === 'compare') { const cur = S.list[S.i], seenI = new Set([S.i]);
      /* a choice is shown only when a photo is near that time, and never twice for the same photo: with only 5 days of photos, A week earlier would be the first photo */
      const near = (t, back) => { const i = nearest(tms(cur) - back); return i >= 0 && Math.abs(tms(S.list[i]) - (tms(cur) - back)) <= Math.max(3 * 36e5, back * .05) ? i : -1; };
      const opts = [['Same time yesterday', near(cur, 864e5)], ['3 days earlier', near(cur, 3 * 864e5)], ['A week earlier', near(cur, 7 * 864e5)], ['The first photo', S.i === 0 ? -1 : 0]].filter(x => { if (x[1] < 0 || seenI.has(x[1]) || tms(S.list[x[1]]) >= tms(cur)) return false; seenI.add(x[1]); return true; });
      sh.innerHTML = `<h3>Compare with an earlier photo</h3><div class="gdp-row">${opts.map(([t, i]) => `<button data-k="ref" data-i="${i}" aria-pressed="${!!S.cmp && S.cmp.i === i}">${esc(t)}</button>`).join('')}<button data-k="refpick" aria-pressed="${S.pickRef}">Choose from the strip</button></div>
      ${S.cmp ? `<div class="gdp-row"><button data-k="how" data-v="slide" aria-pressed="${S.cmp.how === 'slide'}">Slider</button><button data-k="how" data-v="side" aria-pressed="${S.cmp.how === 'side'}">Side by side</button><button data-k="nocmp">Stop comparing</button></div><p class="s">Comparing with ${esc(nice(S.list[S.cmp.i].ts))}, ${esc(gap(cur, S.list[S.cmp.i]))}. Zooming moves both photos together, so the same leaf stays in view. The camera stays still, so the Slider shows what changed in the same spot.</p>` : `<p class="s">${S.pickRef ? 'Tap the photo to compare with in the strip below.' : 'Pick a photo to see it next to this one.'}</p>`}`; }
    else if (k === 'check') sh.innerHTML = check();
    else if (k === 'note') { const l = plantsHere(), f = l.find(x => x.z.id === S.focus) || l[0];
      sh.innerHTML = l.length ? `<h3>Note on a plant’s timeline</h3><div class="gdp-row">${l.map(x => `<button data-k="nplant" data-v="${esc(x.p.id)}" aria-pressed="${x === f}">${esc(x.p.name)}</button>`).join('')}</div><textarea id="gdp-nt" maxlength="600" placeholder="What you see, for example: lower leaves yellowing, brown tips on two leaves"></textarea><div class="gdp-row"><button data-k="nsave" style="background:#eee;color:#111;border-color:#eee">Save note</button></div><p class="s">The note goes on ${esc(f.p.name)}’s timeline with today’s date, with a link back to this photo.</p>` : '<p class="s">No plant is recorded in this camera’s boxes.</p>';
      S.notePlant = f && f.p.id; }
    sh.querySelectorAll('input[type=range]').forEach(r => r.oninput = () => { S[r.dataset.r] = +r.value; if (r.dataset.r === 'mapA') { for (const L of Object.values(S.layers)) if (L.map) L.map.style.opacity = S.mapA; return; } filters(); build(); });
    tools(); requestAnimationFrame(apply);
  }
  function check() {
    const S = V, r = S.list[S.i], ref = S.cmp && S.list[S.cmp.i], zs = (S.o.cam.zones || []), z = zs.find(q => q.id === S.focus) || (zs.length === 1 ? zs[0] : null);
    const read = rec => z ? ((rec.zones || []).find(q => q.id === z.id) || {}) : {m: rec.all};
    const a = read(r), m = a.m, b = ref && read(ref), mb = b && b.m, pl = z && S.o.plantOf ? S.o.plantOf(z.id, r) : null;
    const who = z ? S.o.title(z) : 'the whole photo';
    let h = `<h3>Leaf check: ${esc(who)}</h3>`;
    if (!z && zs.length > 1) h += '<p class="s">Pick a plant above to read its box.</p>';
    if (!m) return h + '<p>No readings for this photo. Readings come from photos taken with the lights on, in a box drawn around a plant.</p>' + looks(null, pl);
    if (m.no_plant) return h + '<p>No leaves were found in this box in this photo.</p>' + looks(null, pl);
    if (m.pink) h += '<p>The light was too pink to read leaf color in this photo. True color helps you see it, but the numbers are left out.</p>';
    const row = (t, c, k) => { const v = m[k], w = mb && mb[k]; const d = v != null && w != null ? v - w : null; return `<tr><td><i style="background:${c}"></i>${t}</td><td><b>${pc(v)}</b></td>${mb ? `<td>${pc(w)}</td><td class="${d > .5 ? (k === 'green_pct' ? 'gdp-down' : 'gdp-up') : d < -.5 ? (k === 'green_pct' ? 'gdp-up' : 'gdp-down') : ''}">${d == null ? '' : (d > 0 ? '+' : '') + d.toFixed(1)}</td>` : ''}</tr>`; };
    if (!m.pink) h += `<table class="gdp-tbl"><tr><th>Share of leaves</th><th>This photo</th>${mb ? `<th>${esc(dayName(ref.ts))}</th><th>Change</th>` : ''}</tr>${row('Green', '#3cc83c', 'green_pct')}${row('Yellow', '#ffe600', 'yellow_pct')}${row('Brown', '#a0522d', 'brown_pct')}${row('Purple', '#aa3cc8', 'purple_pct')}</table>
      ${m.top_yellow_pct != null ? `<p>Yellow in the upper third <b>${pc(m.top_yellow_pct)}</b>, middle <b>${pc(m.middle_yellow_pct)}</b>, lower <b>${pc(m.bottom_yellow_pct)}</b>.</p>` : ''}`;
    if (a.ht != null) h += `<p>Height <b>${a.ht} in</b>${b && b.ht != null ? `, ${b.ht} in on ${esc(dayName(ref.ts))}` : ''}.</p>`;
    return h + hints(m, mb, ref, pl) + looks(m, pl);
  }
  function hints(m, mb, ref, pl) {
    if (m.pink) return ''; const o = [], y = m.yellow_pct || 0, lo = m.bottom_yellow_pct || 0, hi = m.top_yellow_pct || 0;
    if (mb && y - (mb.yellow_pct || 0) >= 2) o.push(`Yellow went up from ${pc(mb.yellow_pct)} to ${pc(y)} since ${dayName(ref.ts)}. Zoom in on the same leaves in both photos to see whether it is new.`);
    if (y >= 8) {
      if (lo >= 8 && lo > hi * 1.5) o.push('The yellow is mostly on the lower leaves. Older leaves yellowing first is often nitrogen or another nutrient the plant moves to new growth running low, or the lowest leaves aging out. Check EC and when the water was last changed.');
      else if (hi >= 8 && hi > lo * 1.5) o.push('The yellow is mostly on the newest growth. That often points to iron, sulfur or calcium not being taken up, which is often a pH outside the range. Check pH first.');
      else o.push('The yellow is spread through the plant. Check pH, how close the light is (pale top leaves can be bleaching), and the roots.');
    }
    if ((m.brown_pct || 0) >= 3) o.push('Brown areas: zoom in to see where. Brown tips and edges are often nutrient burn from EC too high, or very dry air. Spots in the middle of a leaf can be calcium, or a fungus if they have yellow rings. Crispy top leaves close to the light can be light or heat stress.');
    if ((m.purple_pct || 0) >= 5 && !(pl && pl.purple)) o.push('Purple on leaves or stems can come from cold nights, phosphorus running low, or the plant’s genetics. Compare with the night temperature on the Climate page.');
    return o.length ? `<h3 style="margin-top:12px">Worth checking</h3><ul>${o.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
  }
  const looks = () => `<details><summary style="color:#c7a6f5;cursor:pointer;min-height:36px;display:flex;align-items:center">What to look for when you zoom in</summary><ul>
      <li>Undersides and joints: tiny dots, eggs, webbing or silver streaks can be spider mites or thrips.</li>
      <li>Leaf edges: curling up or “tacoing” can be heat or too much light; leaves clawing down can be too much nitrogen or overwatering.</li>
      <li>Spots: yellow rings or white powder can be a fungus or powdery mildew; rust-colored spots can be calcium or magnesium.</li>
      <li>Where it starts: old, lower leaves first or new growth first narrows down the cause.</li>
      <li>In water systems, the roots: white and firm is healthy; brown and slimy can be root rot.</li></ul></details>
      <p class="s">These are things to check, not a diagnosis. Camera colors shift with the light, so compare photos taken at the same time of day.</p>`;

  /* ── the buttons ── */
  const ACT = {
    close: () => close(), prev: () => go(-1), next: () => go(1), fit: () => fit(), one: () => actual(),
    pick: b => { const S = V, i = +b.dataset.i; if (S.pickRef) { S.pickRef = false; if (i === S.i) return toast('Pick a different photo to compare with.'); S.cmp = {i, how: S.cmp ? S.cmp.how : 'slide', x: .5}; strip(); load(); sheet('compare', true); return; } S.i = i; load(); },
    zone: b => { const S = V; S.focus = b.dataset.z || null; chips(); build(); zoomTo((S.o.cam.zones || []).find(z => z.id === S.focus)); if (S.sheet === 'check' || S.sheet === 'note') sheet(S.sheet, true); },
    boxes: () => { V.boxes = !V.boxes; build(); },
    map: () => { const S = V; S.map = !S.map; if (S.map) { if (!window.Analyze) { S.map = false; return toast('The color map isn’t available here.'); } for (const p of S.panes) for (const L of p.layers) mapFor(L); } build(); if (S.sheet === 'adjust') sheet('adjust', true); if (S.map) toast('Green, yellow, brown and purple show what each part of a leaf was counted as. Everything else is darkened.'); },
    wb: () => { const S = V; S.wb = !S.wb; if (S.wb && !S.wbSet) for (const p of S.panes) for (const L of p.layers) gainsFor(L); filters(); build(); },
    wbpick: () => { const S = V; S.wbPick = !S.wbPick; sheet('adjust', true); if (S.wbPick) toast('Tap something white or light gray in the photo.'); },
    reset: () => { const S = V; S.bright = 0; S.contrast = 1; S.mapA = .85; S.wb = false; S.wbSet = false; for (const L of Object.values(S.layers)) L.gains = null; filters(); build(); sheet('adjust', true); },
    adjust: () => sheet('adjust'), compare: () => sheet('compare'), check: () => sheet('check'), note: () => sheet('note'),
    ref: b => { const S = V; S.cmp = {i: +b.dataset.i, how: S.cmp ? S.cmp.how : 'slide', x: .5}; S.pickRef = false; strip(); load(); sheet('compare', true); },
    refpick: () => { V.pickRef = !V.pickRef; sheet('compare', true); },
    how: b => { V.cmp.how = b.dataset.v; build(); sheet('compare', true); },
    nocmp: () => { const S = V; S.cmp = null; strip(); head(); build(); sheet('compare', true); },
    nplant: b => { const S = V; S.notePlant = b.dataset.v; S.$('.gdp-sheet').querySelectorAll('[data-k=nplant]').forEach(x => x.setAttribute('aria-pressed', x === b)); },
    nsave: async b => { const S = V, t = (S.$('#gdp-nt').value || '').trim(); if (!t) return toast('Type what you see first.'); const r = S.list[S.i], z = plantsHere().find(x => x.p.id === S.notePlant);
      b.disabled = true; try { await S.o.note(S.notePlant, t, {cam: S.o.cam.id, file: r.file, ts: r.ts, zone: z ? z.z.id : null}); if (V !== S) return; S.$('#gdp-nt').value = ''; toast('Saved on ' + (z ? z.p.name : 'the plant') + '’s timeline.'); } catch (e) { toast(e.message || 'That didn’t save.'); } finally { b.disabled = false; } }
  };
  window.GDP = {open, close};
})();
