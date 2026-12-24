/* GrowDouble's 3D plants: cannabis and sweet potato drawn the way they grow.
   Leaves are flat cards cut out by textures drawn here in code, with toothed edges, a midrib and veins, so a fan leaf
   costs about 150 triangles and every leaf of one kind is drawn in one go (instancing), which keeps phones smooth.
   Sizes are in inches. Everything is shaped from what the app knows: the plant's stage, its height, days in flower,
   and the leaf color readings from its camera (yellow and brown low, middle and high on the plant). */
(function () {
  'use strict';
  window.GDFlora = function (T) {
    const can = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };

    /* ── textures: light grey leaves that the plant's own color tints ── */
    /* one cannabis leaflet: narrow, widest below the middle, saw teeth that point to the tip, a pale midrib and veins running forward */
    const leaflet = can(128, 512, (g, W, H) => {
      const cx = W / 2, b = H - 2, tip = 3, L = b - tip;
      const half = t => 54 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, .72))), .9) * (t < .04 ? t / .04 : 1);
      const edge = (t, s) => { const ph = (t * 15) % 1, w = half(t) * (1 - .14 * (1 - ph)); return [cx + s * w, b - L * t]; };
      g.beginPath(); g.moveTo(cx, b); for (let i = 0; i <= 160; i++) g.lineTo(...edge(i / 160, 1)); for (let i = 160; i >= 0; i--) g.lineTo(...edge(i / 160, -1)); g.closePath();
      const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#9c9c9c'); gr.addColorStop(.5, '#dedede'); gr.addColorStop(1, '#9c9c9c'); g.fillStyle = gr; g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.6;
      for (let t = .06; t < .92; t += .05) { const y = b - L * t, w = half(Math.min(1, t + .07)) * .92; for (const s of [1, -1]) { g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + s * w * .5, y - L * .03, cx + s * w, y - L * .075); g.stroke(); } }
      g.restore();
      g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(cx - 3.2, b + 2); g.lineTo(cx + 3.2, b + 2); g.lineTo(cx + .6, tip + 30); g.lineTo(cx - .6, tip + 30); g.fill();
      g.fillStyle = '#e4e4e4'; g.fillRect(cx - 3, b - 8, 6, 10);
    });
    /* a sweet potato leaf: heart shaped with two rounded lobes beside the stalk, or deeply lobed; veins fan out from the stalk */
    const heartPath = g => { g.beginPath(); g.moveTo(128, 190); g.bezierCurveTo(150, 252, 250, 238, 246, 150); g.bezierCurveTo(242, 82, 172, 42, 128, 5); g.bezierCurveTo(84, 42, 14, 82, 10, 150); g.bezierCurveTo(6, 238, 106, 252, 128, 190); g.closePath(); };
    const veins = (g, ends) => { g.strokeStyle = 'rgba(255,255,255,.55)'; for (const [x, y, w] of ends) { g.lineWidth = w; g.beginPath(); g.moveTo(128, 190); g.quadraticCurveTo((128 + x) / 2 + (x - 128) * .1, (190 + y) / 2 - 10, x, y); g.stroke(); } };
    const shade = g => { const gr = g.createRadialGradient(128, 150, 10, 128, 140, 150); gr.addColorStop(0, '#e2e2e2'); gr.addColorStop(1, '#8f8f8f'); return gr; };
    const heart = can(256, 256, g => { heartPath(g); g.fillStyle = shade(g); g.fill(); g.save(); heartPath(g); g.clip(); veins(g, [[128, 14, 3.4], [62, 58, 2.2], [194, 58, 2.2], [26, 140, 2], [230, 140, 2], [44, 222, 1.6], [212, 222, 1.6]]); g.restore(); g.fillStyle = '#e8e8e8'; g.fillRect(124, 186, 8, 14); });
    const LOBES = [[0, 1], [.85, .78], [-.85, .78], [1.75, .55], [-1.75, .55]];
    const lobedPath = (g, k) => { for (const [a, r] of LOBES) { g.save(); g.translate(128, 190); g.rotate(a); g.beginPath(); g.ellipse(0, -88 * r * k, 30 * r * k + 6, 92 * r * k, 0, 0, 2 * Math.PI); g.restore(); g.fill(); } };
    const lobed = can(256, 256, g => { g.fillStyle = shade(g); lobedPath(g, 1); g.globalCompositeOperation = 'source-atop'; veins(g, LOBES.map(([a, r]) => [128 + Math.sin(a) * 170 * r, 190 - Math.cos(a) * 170 * r, a ? 2 : 3.4])); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#e8e8e8'; g.fillRect(124, 186, 8, 14); });
    /* the frost on buds: resin glands as fine white specks */
    const frost = can(64, 64, (g, W) => { g.fillStyle = '#c8cdbf'; g.fillRect(0, 0, W, W); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${.35 + r() * .6})`; g.beginPath(); g.arc(r() * W, r() * W, .5 + r() * 1.1, 0, 7); g.fill(); } });
    frost.wrapS = frost.wrapT = T.RepeatWrapping;
    /* clay pebbles: a pale baked surface with small dark pores */
    const pores = can(64, 64, (g, W) => { g.fillStyle = '#d9d2cb'; g.fillRect(0, 0, W, W); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(70,45,30,${.15 + r() * .35})`; g.beginPath(); g.arc(r() * W, r() * W, .4 + r() * 1.4, 0, 7); g.fill(); } });
    pores.wrapS = pores.wrapT = T.RepeatWrapping;

    /* ── shapes ── */
    /* a card along +z from 0 to 1, width a, folded up along its middle (V), drooping toward the tip */
    function card(a, rows, fold, droop, z0) {
      const v = [], uv = [], ix = []; z0 = z0 || 0;
      for (let i = 0; i <= rows; i++) { const t = i / rows, y = -droop * t * t; for (let c = 0; c < 3; c++) { v.push((c - 1) * a / 2, y + (c === 1 ? 0 : fold * a), z0 + t); uv.push(c / 2, t); } }
      for (let i = 0; i < rows; i++) for (let c = 0; c < 2; c++) { const p = i * 3 + c; ix.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); }
      return {v, uv, ix};
    }
    /* a curved sheet for broad leaves: cupped across, tip drooping, the stalk joining at (0, 0, 0) */
    function sheet(z0, cup, droop) {
      const v = [], uv = [], ix = [], n = 4;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = j / n, t = i / n, x = u - .5, z = z0 + t; v.push(x, -cup * x * x * 4 - droop * Math.max(0, z) * Math.max(0, z), z); uv.push(u, t); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = i * (n + 1) + j; ix.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
      return {v, uv, ix};
    }
    const M4 = new T.Matrix4(), E = new T.Euler(), Q = new T.Quaternion(), V = new T.Vector3(), S3 = new T.Vector3();
    function merge(parts) {
      const v = [], uv = [], ix = [];
      for (const [p, m] of parts) { const b = v.length / 3; for (let i = 0; i < p.v.length; i += 3) { V.set(p.v[i], p.v[i + 1], p.v[i + 2]).applyMatrix4(m); v.push(V.x, V.y, V.z); } uv.push(...p.uv); for (const i of p.ix) ix.push(b + i); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
    }
    const at = (x, y, z, rx, ry, rz, s) => new T.Matrix4().compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')).clone(), new T.Vector3(s, s, s));
    /* a fan leaf with n leaflets: a petiole 0.28 long, then the leaflets spread from its end, the side ones shorter and drooping more. Points +z, length 1 */
    const LAY = {1: [[0, 1]], 3: [[0, 1], [.62, .68]], 5: [[0, 1], [.46, .82], [1.0, .48]], 7: [[0, 1], [.36, .9], [.74, .66], [1.16, .36]], 9: [[0, 1], [.3, .93], [.6, .78], [.95, .55], [1.32, .3]]};
    function fanLeaf(n) {
      const pet = n === 1 ? .12 : .28, Lc = 1 - pet, parts = [];
      const stalk = card(.03, 1, 0, 0); stalk.uv = stalk.uv.map((u, i) => i % 2 ? .006 : .5);
      parts.push([stalk, new T.Matrix4().makeScale(1, 1, pet)], [stalk, new T.Matrix4().makeRotationZ(Math.PI / 2).multiply(new T.Matrix4().makeScale(1, 1, pet))]);
      for (const [a, l] of LAY[n]) for (const s of a ? [1, -1] : [1]) {
        const c = card(.25, 4, .22, .1 + .22 * a, 0);
        parts.push([c, new T.Matrix4().makeTranslation(0, .006, pet).multiply(at(0, 0, 0, .06 + .16 * a, s * a, 0, Lc * l))]);
      }
      return merge(parts);
    }
    const G = {fan1: fanLeaf(1), fan3: fanLeaf(3), fan5: fanLeaf(5), fan7: fanLeaf(7), fan9: fanLeaf(9)};
    G.heart = merge([[sheet(-.258, .05, .1), new T.Matrix4()]]);
    G.lobed = G.heart;
    G.cot = merge([[sheet(-.2, .04, 0), new T.Matrix4().makeScale(1, 1, .7)]]);
    G.stem = new T.CylinderGeometry(.62, 1, 1, 6, 1, true);
    G.calyx = new T.IcosahedronGeometry(1, 0);
    G.pistil = new T.CylinderGeometry(.012, .03, 1, 3, 1, true).translate(0, .5, 0);
    G.pebble = new T.IcosahedronGeometry(1, 1);

    /* ── materials: white, so each leaf takes its own color ── */
    const std = o => new T.MeshStandardMaterial(Object.assign({color: 0xffffff, metalness: 0}, o));
    const cut = (map, o) => { const m = std(Object.assign({map, alphaTest: .45, side: 2, roughness: .62}, o)), d = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, map, alphaTest: .45}); return [m, d]; };
    const [leafM, leafD] = cut(leaflet), [heartM, heartD] = cut(heart, {roughness: .5}), [lobedM, lobedD] = cut(lobed, {roughness: .5});
    const KINDS = {
      fan1: {g: G.fan1, m: leafM, d: leafD}, fan3: {g: G.fan3, m: leafM, d: leafD}, fan5: {g: G.fan5, m: leafM, d: leafD}, fan7: {g: G.fan7, m: leafM, d: leafD}, fan9: {g: G.fan9, m: leafM, d: leafD},
      heart: {g: G.heart, m: heartM, d: heartD}, lobed: {g: G.lobed, m: lobedM, d: lobedD}, cot: {g: G.cot, m: heartM, d: heartD},
      stem: {g: G.stem, m: std({roughness: .78})}, pebble: {g: G.pebble, m: std({map: pores, roughness: .95})}, calyx: {g: G.calyx, m: std({map: frost, roughness: .42})}, pistil: {g: G.pistil, m: std({roughness: .7, side: 2})}
    };
    const hsl = (h, s, l) => new T.Color().setHSL(h, s, l).convertSRGBToLinear();

    /* ── placing things ── */
    function kit(add, R) {
      const up = new T.Vector3(0, 1, 0), d = new T.Vector3();
      const stick = (a, b, r, c) => { d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = d.length(); if (l < .01) return; d.normalize(); Q.setFromUnitVectors(up, d); add('stem', new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q, S3.set(r, l, r)), c); };
      /* a leaf at p, pointing along angle a in the ground plane (x = cos a, z = sin a), tipped down by pitch (up when negative) */
      const leaf = (k, p, a, pitch, roll, s, c) => add(k, at(p[0], p[1], p[2], pitch, Math.PI / 2 - a, roll, s), c);
      const blob = (k, p, s, c, stretch) => add(k, new T.Matrix4().compose(new T.Vector3(...p), Q.setFromEuler(E.set(R() * 6, R() * 6, R() * 6)).clone(), new T.Vector3(s * .75, s * (stretch || 1.15), s * .75)), c);
      const hair = (p, dir, l, c) => { d.set(...dir).normalize(); Q.setFromUnitVectors(up, d); add('pistil', new T.Matrix4().compose(new T.Vector3(...p), Q, S3.set(1, l, 1)), c); };
      return {stick, leaf, blob, hair};
    }
    const along = (pts, f) => { const n = pts.length - 1, i = Math.min(n - 1, Math.floor(f * n)), t = f * n - i, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

    /* ── cannabis ──
       Seedling: two round seed leaves, then single and three-leaflet leaves. Clone: a short cut stem with a few leaves.
       Vegetative: a main stem with leaves in opposite pairs, each pair turned a quarter turn from the last, switching to one leaf
       per node high up on big plants; leaves grow from one leaflet at the first node to 7 or 9; a side branch in each leaf joint,
       longest low down, so the plant is a cone. Flowering: buds of calyxes with white hairs that turn orange as the weeks go by,
       small frosty sugar leaves, a long top cola and fewer big leaves near the top.
       o: {p, x, y0, z, H, R, add, room, thin, hue(k, base) → [yellow share, brown share], days (in flower)} */
    function cannabis(o) {
      const {p, x, y0, z, R, add, room, thin, hue} = o, H = Math.max(.6, o.H), st = p.stage, fl = st === 'flower' || st === 'fruit', K = kit(add, R);
      const tint = (k, sugar) => { const [ys, bs] = hue(k, .03 + .1 * (1 - k)), q = R(); if (q > 1 - bs) return hsl(.075 + R() * .02, .5, .2 + R() * .07); const yl = p.flag || q < ys; return yl ? hsl(.13 + R() * .03, .55, .34 + R() * .06) : hsl(.27 + R() * .03, sugar ? .3 : .5 + R() * .12, (sugar ? .34 : .13 + .07 * k) + R() * .045); };
      const stemC = k => hsl(.2 + .07 * k, .3 + .2 * k, .2 + .1 * k);
      if (st === 'seed') {
        K.stick([x, y0, z], [x, y0 + H, z], .045, stemC(1)); const a0 = R() * 6;
        for (const s of [0, 1]) K.leaf('cot', [x, y0 + H * .55, z], a0 + s * Math.PI, -.05, 0, .45 + H * .12, hsl(.24, .45, .3));
        if (H > 1) for (const s of [0, 1]) K.leaf('fan1', [x, y0 + H, z], a0 + Math.PI / 2 + s * Math.PI, -.45, 0, .7 + H * .3, tint(1));
        if (H > 2.2) for (const s of [0, 1]) K.leaf('fan3', [x, y0 + H * .98, z], a0 + s * Math.PI, -.7, 0, .5 + H * .2, tint(1));
        return;
      }
      const clone = st === 'clone', nN = clone ? Math.max(2, Math.min(4, Math.round(H / 1.6))) : Math.max(3, Math.min(24, Math.round(H / 2.3)));
      const Lmax = Math.min(10, 2.5 + H * .26, room * 1.25) * Math.pow(thin, -.25), W = Math.min(H * .38, 14, room * 1.4), r0 = .07 + H * .006;
      let px = x, pz = z, prev = [x, y0, z], ph = R() * 6;
      const colas = [];
      for (let k = 0; k <= nN; k++) {
        const t = k / nN, y = y0 + H * (.03 + .94 * Math.pow(t, 1.05)); px += (R() - .5) * .22; pz += (R() - .5) * .22; const pt = [px, y, pz];
        K.stick(prev, pt, r0 * (1 - .7 * t) + .025, stemC(t)); prev = pt; if (!k) continue;
        const top = k >= nN - 1, alt = !clone && t > .6 && H > 16; ph += alt ? 2.4 + (R() - .5) * .3 : Math.PI / 2 + (R() - .5) * .25;
        const n = clone ? (k === 1 ? 3 : 5) : k === 1 ? 1 : k === 2 ? 3 : k === 3 ? 5 : H > 20 && k > 4 && !top ? 9 : 7;
        let L = Lmax * (.36 + .64 * Math.sin(Math.PI * Math.min(1, Math.pow(t * 1.05 + .05, .8)))) * (top ? .55 : 1) * (clone ? .75 : 1) * (.9 + .2 * R());
        if (fl && t > .7) L *= .62;
        const pitch = t < .3 ? .12 + R() * .28 : -.12 - .45 * t + R() * .2;
        for (const s of alt ? [0] : [0, Math.PI]) K.leaf('fan' + n, pt, ph + s, pitch, (R() - .5) * .45, L, tint(t));
        if (clone || top || k < 2 || H < 8) continue;
        for (const s of alt ? [0] : [0, Math.PI]) {
          if (thin < .5 && R() > thin * 1.6) continue;
          const a = ph + s + (R() - .5) * .4, bl = W * Math.pow(1 - t, .55) * (.65 + .35 * R()); if (bl < 1.2) continue;
          const ca = Math.cos(a), sa = Math.sin(a), hz = bl * .72, vt = bl * (.55 + .3 * R() + .2 * t);
          const mid = [pt[0] + ca * hz * .6, pt[1] + vt * .3, pt[2] + sa * hz * .6], end = [pt[0] + ca * hz, Math.min(y0 + H * .99, pt[1] + vt), pt[2] + sa * hz], pts = [pt, mid, end];
          const br = .03 + .03 * (1 - t) * H / 30; K.stick(pt, mid, br, stemC(t)); K.stick(mid, end, br * .8, stemC(t + .2));
          const m = Math.max(1, Math.round(bl / 1.8 * thin));
          for (let j = 1; j <= m; j++) { const q = along(pts, j / (m + 1)), sz = Lmax * (.42 + .22 * R()) * (1 - .3 * t) * (fl ? .8 : 1); for (const sd of [1, -1]) K.leaf(bl > 5 ? 'fan7' : 'fan5', q, a + sd * (1.15 + R() * .4), -.1 - R() * .3, (R() - .5) * .4, sz, tint(t)); if (fl && bl > 4 && j === m) colas.push([q, .5 + bl * .05, .28 + bl * .02]); }
          if (fl) colas.push([end, .8 + bl * .2, .35 + bl * .045]);
          else for (let i = 0; i < 3; i++) K.leaf(i ? 'fan3' : 'fan5', end, a + i * 2.1, -.95 - R() * .35, 0, Lmax * .26, tint(Math.min(1, t + .2)));
        }
      }
      if (fl) colas.push([prev, 1.5 + H * .16, .7 + H * .022]);
      else for (let i = 0; i < 4; i++) K.leaf(i < 2 ? 'fan5' : 'fan3', prev, ph + i * Math.PI / 2 + R() * .4, -1.05 - R() * .3, 0, Lmax * .3 * (1 - i * .12), tint(1));
      /* buds: a spindle of calyxes; hairs white early, orange later; frosty sugar leaves poke out */
      const days = o.days || 0, ripe = Math.max(0, Math.min(1, (days - 21) / 35));
      for (const [b, len, rad] of colas) {
        /* a dark core so the cola reads as one solid bud, then calyxes packed over it, tapering to a point */
        const lx = (R() - .5) * .12, lz = (R() - .5) * .12;
        add('calyx', new T.Matrix4().compose(new T.Vector3(b[0] + lx * len / 2, b[1] + len * .45, b[2] + lz * len / 2), Q.identity(), S3.set(rad * .55, len * .52, rad * .55)), hsl(.24, .35, .2 + .06 * ripe));
        const nC = Math.max(8, Math.round(Math.min(140, 14 + len * 20) * Math.max(.35, thin)));
        for (let i = 0; i < nC; i++) { const f = Math.pow(i / nC, .9), h = len * f, rr = rad * (1 - .6 * f) * (.55 + .45 * Math.sqrt(R())), a = i * 2.399 + R() * .3;
          const q = [b[0] + Math.cos(a) * rr * .62 + lx * h, b[1] + h, b[2] + Math.sin(a) * rr * .62 + lz * h];
          K.blob('calyx', q, rad * (.17 + .09 * R()) * (1 - .3 * f), hsl(.22 + R() * .035, .3 + .12 * R() - .12 * ripe, .36 + .12 * R() + .06 * ripe), 1.55);
          if (R() < .65) K.hair(q, [Math.cos(a) * 1.2 + (R() - .5) * .6, .6 + R() * .9, Math.sin(a) * 1.2 + (R() - .5) * .6], rad * (.35 + .3 * R()), R() < ripe ? hsl(.06 + R() * .03, .7, .4) : hsl(.12, .12, .85));
          if (i % 5 === 2) K.leaf('fan1', q, a, -.45 - R() * .45, (R() - .5) * .5, rad * (1.2 + .6 * R()), tint(.9, true)); }
        K.blob('calyx', [b[0] + lx * len, b[1] + len, b[2] + lz * len], rad * .22, hsl(.23, .32, .42), 1.8);
      }
    }

    /* ── sweet potato ──
       A slip: an upright cutting with a few leaves on long stalks. Older: vines that climb a little, arch over and trail down past
       the edge of the container, a leaf on a long stalk at every node turned up to the light, small folded leaves at each growing tip.
       Green leaves by default (most sweet potatoes); purple when the variety says so; lobed leaves when the variety is a lobed one. */
    function potato(o) {
      /* H: how long the vines are (a sweet potato's "height" is its vine length); they only climb as high as the light allows */
      const {p, x, y0, z, R, add, room, hue} = o, lim = o.lim || [x - room, x + room, z - room, z + room], H = Math.max(1, o.len || o.H), top = Math.max(2, o.head || 99), K = kit(add, R), txt = (p.variety || '') + ' ' + (p.name || '');
      const purple = /purple|blackie|ornamental|caroline|illusion|ragtime|midnight/i.test(txt), lk = /lobe|blackie|ragtime|illusion|maple|okinawa/i.test(txt) ? 'lobed' : 'heart';
      const tint = k => { const [ys, bs] = hue(k, 0), q = R(); if (q < ys) return hsl(.14 + R() * .03, .55, .36 + R() * .06); if (q < ys + bs) return hsl(.075, .5, .22 + R() * .06);
        return purple ? hsl(.87 + R() * .06, .35 + R() * .15, .14 + .05 * R()) : k > .92 ? hsl(.08 + R() * .1, .35, .24) : hsl(.26 + R() * .04, .5 + R() * .12, .16 + R() * .06); };
      const vineC = t => purple ? hsl(.9, .35, .16) : hsl(.95 - .7 * t, .25 + .1 * t, .22 + .06 * t), petC = () => purple ? hsl(.9, .3, .2) : hsl(.25, .35, .32);
      const ls = Math.min(4.5, 1.6 + H * .12);
      const node = (pt, a, t) => { const pl = ls * (.5 + .35 * R()) * (t > .9 ? .5 : 1), pe = [pt[0] + Math.cos(a) * pl * .7, pt[1] + pl * .62, pt[2] + Math.sin(a) * pl * .7]; K.stick(pt, pe, .022, petC()); K.leaf(lk, pe, a + (R() - .5) * .4, -.05 + R() * .3, (R() - .5) * .4, ls * (.55 + .45 * Math.sin(Math.PI * Math.min(.9, .2 + t))) * (.85 + .3 * R()), tint(t)); };
      if (H < 5) { let prev = [x, y0, z]; const Hs = Math.min(H, top); const n = Math.max(2, Math.round(H / 1.2)); for (let i = 1; i <= n; i++) { const t = i / n, pt = [x + (R() - .5) * .3, y0 + Hs * t, z + (R() - .5) * .3]; K.stick(prev, pt, .06, vineC(t)); prev = pt; node(pt, i * 2.4 + R(), t); } return; }
      const nV = Math.min(6, 2 + Math.round(H / 9)); let a = R() * 6;
      for (let v = 0; v < nV; v++) {
        a += 2.399 + (R() - .5) * .5;
        const Lv = Math.max(5, H * (.6 + .5 * R())), hv = Math.min(3.5, 1 + H * .08, top * .5) * (.6 + .4 * R()), want = Lv * .85, drop = Lv > 12 ? Math.min(7, Lv * .22) : 0;
        /* walk outward; at a wall the vine slides along it instead of going through, as vines do in a tight space */
        const n = Math.max(4, Math.round(Lv / 1.7)), step = want / n, m = .6, lid = o.lid; let prev = [x, y0, z], cx = x, cz = z, dir = a;
        for (let i = 1; i <= n; i++) {
          const t = i / n; dir += (R() - .5) * .35;
          const sl = lid && Math.max(Math.abs(cx) - lid[0], Math.abs(cz) - lid[1]) > 0 ? .35 : 1; let nx = cx + Math.cos(dir) * step * sl, nz = cz + Math.sin(dir) * step * sl;
          if (nx < lim[0] + m || nx > lim[1] - m) { nx = Math.max(lim[0] + m, Math.min(lim[1] - m, nx)); dir = Math.sin(dir) >= 0 ? Math.PI / 2 : -Math.PI / 2; }
          if (nz < lim[2] + m || nz > lim[3] - m) { nz = Math.max(lim[2] + m, Math.min(lim[3] - m, nz)); dir = Math.cos(dir) >= 0 ? 0 : Math.PI; }
          cx = nx; cz = nz;
          /* past the edge of the lid the vine drapes down the side of the container */
          const out = lid ? Math.max(0, Math.abs(cx) - lid[0], Math.abs(cz) - lid[1]) : 0;
          let y = y0 + .4 + hv * Math.sin(Math.PI / 2 * Math.min(1, t / .25)) * (1 - .6 * t) - (t > .7 ? (t - .7) / .3 * drop * .3 : 0);
          if (out > 0) { y = Math.max(y0 - lid[2] * .9, Math.min(y, y0 + .4) - out * 2.2); }
          const pt = [cx, y, cz];
          K.stick(prev, pt, .045 * (1 - .4 * t) + .02, vineC(t)); prev = pt;
          node(pt, dir + (i % 2 ? 1 : -1) * (1 + R() * .5), t);
        }
        for (let i = 0; i < 2; i++) K.leaf(lk, prev, a + (i ? .6 : -.6), -1 - R() * .3, 0, ls * .32, tint(1));
      }
    }
    /* clay pebbles packed into a net cup: a lower layer seen through the gaps, a full top layer at the rim, and a low mound in the middle.
       Every pebble in the garden is one instance of the same small shape, so hundreds of them still draw in a single call. */
    function pebbles(o) {
      const {x, y0, z, rad, R, add} = o, s = Math.max(.14, Math.min(.26, rad * .13)), out = rad - s * .7;
      const put = (px, py, pz, sz, dark) => add('pebble', new T.Matrix4().compose(new T.Vector3(px, py, pz),
        Q.setFromEuler(E.set(R() * 6, R() * 6, R() * 6)).clone(),
        new T.Vector3(sz * (.88 + R() * .26), sz * (.8 + R() * .18), sz * (.88 + R() * .26))),
        hsl(.045 + R() * .03, .42 + R() * .2, (dark ? .22 : .33) + R() * .12));
      /* two staggered hexagonal layers, each pebble nudged a little so the rows don't show */
      for (let L = 0; L < 2; L++) {
        const g = s * 1.82, rows = Math.ceil(out / (g * .866)) + 1, y = y0 - .12 + L * s * 1.25, sh = L ? g / 2 : 0;
        for (let j = -rows; j <= rows; j++) for (let i = -rows; i <= rows; i++) {
          let px = (i + (j & 1 ? .5 : 0)) * g + sh, pz = j * g * .866 + (L ? g * .29 : 0);
          px += (R() - .5) * s * .5; pz += (R() - .5) * s * .5;
          const r = Math.hypot(px, pz); if (r > out) continue;
          put(x + px, y + (R() - .5) * s * .3 + (L ? (1 - r / rad) * s * .9 : 0), z + pz, s * (.85 + R() * .35), !L);
        }
      }
      /* a few more heaped around the stem */
      const n = Math.round(rad * 4);
      for (let i = 0; i < n; i++) { const a = R() * 6.283, r = s * 1.2 + R() * rad * .45;
        put(x + Math.cos(a) * r, y0 - .12 + s * 2.2 + (1 - r / rad) * s * .6, z + Math.sin(a) * r, s * (.8 + R() * .3), false); }
    }
    return {KINDS, cannabis, potato, pebbles, geos: Object.values(G)};
  };
})();
