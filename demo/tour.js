/* GrowDouble demo: a short guided tour, and a "Demo" label on every screen. */
(function () {
  'use strict';
  const REPO = 'https://github.com/Twicetoasted/growdouble';
  const onGarden = !!document.getElementById('stage');
  const css = document.createElement('style');
  css.textContent = `
#gd-pill{position:fixed;z-index:60;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 16px);white-space:nowrap;display:flex;align-items:center;gap:2px;padding:3px 4px 3px 12px;border-radius:22px;background:var(--panel);color:var(--ink);border:1.5px solid var(--ink);font:600 14px/1.2 Archivo,system-ui,sans-serif;box-shadow:0 2px 10px #0003}
#stage #gd-pill{position:absolute;left:auto;right:12px;top:66px;bottom:auto;transform:none}
#gd-pill b{font-weight:800;margin-right:4px}#gd-pill button,#gd-pill a{min-height:36px;display:inline-flex;align-items:center;padding:0 10px;border:0;border-radius:18px;background:transparent;color:#7a3fc8;font:700 14px Archivo,system-ui,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
@media (prefers-color-scheme:dark){#gd-pill button,#gd-pill a{color:#c9a6ff}}
#gd-hole{position:fixed;z-index:70;border-radius:10px;box-shadow:0 0 0 3px var(--hot),0 0 0 100vmax #0007;pointer-events:none;transition:all .25s ease}
#gd-dim{position:fixed;inset:0;z-index:69;background:transparent}
#gd-card{position:fixed;z-index:71;width:min(360px,calc(100vw - 24px));padding:14px 16px 10px;border-radius:12px;background:var(--panel);color:var(--ink);border:1.5px solid var(--ink);box-shadow:0 8px 30px #0005;font:15px/1.45 Archivo,system-ui,sans-serif}
#gd-card h2{margin:0 0 6px;font-size:19px;line-height:1.2;font-weight:780}#gd-card p{margin:0 0 8px}#gd-card .n{font-size:13px;color:var(--soft);margin:0}
#gd-card .row{display:flex;gap:8px;align-items:center;margin-top:10px}#gd-card .row .sp{flex:1}
#gd-card button{min-height:44px;padding:0 14px;border:1.5px solid var(--ink);border-radius:6px;background:transparent;color:var(--ink);cursor:pointer;font:600 15px Archivo,system-ui,sans-serif}
#gd-card button.go{background:var(--ink);color:var(--panel)}#gd-card .x{position:absolute;top:6px;right:6px;min-height:36px;width:36px;padding:0;border:0;font-size:22px;line-height:1}
#gd-card ul{margin:4px 0 8px;padding-left:20px}#gd-card li{margin:0 0 6px}#gd-card a{color:#7a3fc8;font-weight:700}
@media (prefers-color-scheme:dark){#gd-card a{color:#c9a6ff}}`;
  document.head.append(css);

  const pill = document.createElement('div'); pill.id = 'gd-pill'; pill.setAttribute('role', 'note');
  pill.innerHTML = onGarden ? '<b>Demo</b><button type="button" id="gd-tour">Tour</button><a href="' + REPO + '#get-growdouble" target="_blank" rel="noopener">Get it</a>'
    : '<b>Demo</b><span>Sample camera</span><a href="index.html#tour">Back to the tour</a>';
  (document.getElementById('stage') || document.body).append(pill);
  if (!onGarden) return;

  const $ = s => document.querySelector(s), tab = id => () => { const b = document.getElementById(id); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); };
  const get = s => () => { const l = [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null || e.getClientRects().length); return l[0] || null; };
  const tent = () => [...document.querySelectorAll('#work section.res')].find(e => /Veg tent/.test(e.textContent)) || null;
  const STEPS = [
    {t: 'Welcome to the GrowDouble demo', b: '<p>This is the real app with a made-up garden: a grow room, a veg tent and a clone cabinet with two chambers, watched by three hygrometers and two cameras.</p><p>Try anything. Your changes stay in this tab and are gone when you reload.</p>', first: true},
    {el: get('#stage canvas'), t: 'Your garden in 3D', b: '<p>Drag to turn it, and pinch or scroll to zoom. Tap an area to go to it, then a cup or pot to open its plant.</p><p>Plants seen by a camera take their leaf color from its photos.</p>', pad: -40},
    {el: get('#clock'), t: 'A live clock', b: '<p>The time, and how fresh the readings are. Tap it to jump to the Climate tab.</p>'},
    {el: get('#b-flow'), t: 'Airflow', b: '<p>Blue mist shows where each humidifier blows and orange shows the heater. The AeroStream H05 stands outside the cabinet, and its hose feeds only the top chamber.</p><p>Tap it to switch between on, live and off.</p>'},
    {go: tab('t-plants'), el: get('#t-plants'), t: 'Plants', b: '<p>Every plant, where it sits, its stage and how old it is. Open one to log heights, notes, moves and stage changes.</p><p>Basil 2 is flagged: its lower leaves are turning yellow.</p>'},
    {go: tab('t-clim'), el: () => tent(), t: 'Climate', b: '<p>Each area’s air from its hygrometer, against the VPD target for its plants’ stage.</p><p>The hints say what to change. Here the veg tent is too dry with the lights on, and Basil 2’s yellowing leaves may be part of the same problem.</p>'},
    {go: tab('t-clim'), el: () => { const t = tent(); return t && t.querySelector('.sysb'); }, t: 'Settings that feed the hints', b: '<p>Enter what each humidifier and heater is set to, like a VPD or humidity target. The hints then tell you which setting to change and to what.</p>'},
    {go: async () => { tab('t-clim')(); await wait(200); const t = tent(), b = t && t.querySelector('button.line'); if (b) b.click(); }, el: get('#work .clim'), t: 'Climate charts', b: '<p>Temperature, humidity and VPD over a day or a week. Purple is lights off, and the green band is the target. Move along a chart to read any moment.</p><p>Leaf color from the cameras can go on the same chart.</p>'},
    {go: tab('t-cams'), el: get('#work .shot, #work .views, #work'), t: 'Cameras', b: '<p>Each camera takes a photo every hour while the lights are on, and measures leaf color in boxes drawn over each plant.</p><p>Tap a photo to open the camera, with all its photos, boxes and a leaf color chart.</p>'},
    {go: tab('t-care'), el: get('#t-care'), t: 'Care', b: '<p>Hints, alerts and reminders in one list: water changes, nutrient readings, dry air and yellowing leaves. With ntfy, they also reach your phone.</p>'},
    {go: tab('t-history'), el: get('#t-history'), t: 'History', b: '<p>Finished plants, with how they ended and what they gave.</p>'},
    {go: tab('t-setup'), el: get('#t-setup'), t: 'Setup', b: '<p>A ten-step setup guide for areas, plants, cameras, photo times, Wi-Fi, Google Drive, hygrometers, notifications, and heaters and humidifiers.</p><p>In the demo, cameras, Wi-Fi and Google Drive can’t be changed.</p>'},
    {go: tab('t-plants'), t: 'Get GrowDouble', b: '<ul><li><b>Android app:</b> download the APK from <a href="' + REPO + '/releases/latest" target="_blank" rel="noopener">the latest release</a>. It runs on its own and listens to hygrometers over Bluetooth.</li><li><b>Termux:</b> the long-running way on a spare phone. See <a href="' + REPO + '#readme" target="_blank" rel="noopener">the guide</a>.</li></ul><p>Your records and photos stay on your phone.</p>', last: true}
  ];

  let at = -1, hole = null, card = null, dim = null;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function find(s) { for (let i = 0; i < 20; i++) { const e = s.el && s.el(); if (e) return e; await wait(100); } return null; }
  function close() { at = -1; for (const e of [hole, card, dim]) e && e.remove(); hole = card = dim = null; removeEventListener('resize', place); document.removeEventListener('keydown', key); }
  function key(e) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(at + 1); else if (e.key === 'ArrowLeft' && at > 0) show(at - 1); }
  let target = null;
  function place() {
    if (!card) return; const vw = innerWidth, vh = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
    if (!target) { hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`; card.style.left = Math.max(m, (vw - cw) / 2) + 'px'; card.style.top = Math.max(m, (vh - ch) / 2) + 'px'; return; }
    const r = target.getBoundingClientRect(), s = STEPS[at], p = s.pad != null ? s.pad : 6;
    const x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), w = Math.min(vw - 8, r.right + p) - x, h = Math.min(vh - 8, r.bottom + p) - y;
    hole.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`;
    let top = y + h + m; if (top + ch > vh - m) top = y - ch - m; if (top < m) top = Math.min(vh - ch - m, Math.max(m, y + h / 2 - ch / 2));
    let left = Math.min(vw - cw - m, Math.max(m, x + w / 2 - cw / 2));
    if (h > vh * .55 && w > vw * .55) { top = vh - ch - m; }
    card.style.left = left + 'px'; card.style.top = Math.max(m, top) + 'px';
  }
  async function show(i) {
    if (i < 0 || i >= STEPS.length) return close();
    at = i; const s = STEPS[i];
    if (!card) {
      dim = document.createElement('div'); dim.id = 'gd-dim'; dim.onclick = close;
      hole = document.createElement('div'); hole.id = 'gd-hole';
      card = document.createElement('div'); card.id = 'gd-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'gd-ttl');
      document.body.append(dim, hole, card); addEventListener('resize', place); document.addEventListener('keydown', key);
    }
    if (s.go) { await s.go(); await wait(300); }
    target = s.el ? await find(s) : null; if (at !== i) return;
    if (target && target.scrollIntoView) { target.scrollIntoView({block: 'nearest', inline: 'nearest'}); await wait(150); }
    card.innerHTML = `<button type="button" class="x" aria-label="Close the tour">×</button><h2 id="gd-ttl">${s.t}</h2>${s.b}<div class="row">${s.first ? '<button type="button" data-k="close">Look around</button><span class="sp"></span><button type="button" class="go" data-k="next">Start the tour</button>'
      : `<p class="n">${i} of ${STEPS.length - 1}</p><span class="sp"></span><button type="button" data-k="back">Back</button><button type="button" class="go" data-k="${s.last ? 'close' : 'next'}">${s.last ? 'Done' : 'Next'}</button>`}</div>`;
    card.querySelector('.x').onclick = close;
    card.querySelectorAll('[data-k]').forEach(b => b.onclick = () => b.dataset.k === 'next' ? show(at + 1) : b.dataset.k === 'back' ? show(at - 1) : close());
    place(); (card.querySelector('.go') || card).focus({preventScroll: true});
  }
  window.GDTOUR = {show, close};
  document.getElementById('gd-tour').onclick = () => show(at >= 0 ? at : 0);
  /* open the welcome card on the first visit, or the tour's next step coming back from the camera page */
  const back = location.hash === '#tour';
  let seen = false; try { seen = sessionStorage.getItem('gd-tour') === '1'; sessionStorage.setItem('gd-tour', '1'); } catch (e) { /* storage blocked */ }
  if (back) history.replaceState(null, '', location.pathname);
  const start = () => setTimeout(() => show(back ? STEPS.findIndex(s => s.t === 'Care') : 0), 900);
  if (back || !seen) document.readyState === 'complete' ? start() : addEventListener('load', start);
})();
