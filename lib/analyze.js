/* Leaf colour and plant height from a photo. 
   Runs on the phone (Node) and in the browser (for the colour map).
   Colours use the OpenCV scale: hue 0-179, saturation and value 0-255. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Analyze = make(); })(this, function () {
'use strict';
const CLASSES = {green: [36, 90], yellow: [21, 35], brown: [5, 20], purple: [125, 173]};
const PAINT = {1: [60, 200, 60], 2: [255, 230, 0], 3: [140, 70, 30], 4: [170, 60, 200]};

function hsvOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); }
  if (h < 0) h += 360;
  return [h / 2, mx ? 255 * d / mx : 0, mx];
}

/* square grow (dilate) or shrink (erode), with running totals so it stays quick on a phone */
function morph(m, w, h, k, dilate) {
  const r = k >> 1, tmp = new Uint8Array(m.length), out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) {
    const o = y * w; let sum = 0;
    for (let x = 0; x < Math.min(r, w); x++) sum += m[o + x];
    for (let x = 0; x < w; x++) {
      if (x + r < w) sum += m[o + x + r];
      if (x - r - 1 >= 0) sum -= m[o + x - r - 1];
      const len = Math.min(w - 1, x + r) - Math.max(0, x - r) + 1;
      tmp[o + x] = dilate ? (sum > 0 ? 1 : 0) : (sum === len ? 1 : 0);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < Math.min(r, h); y++) sum += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      if (y + r < h) sum += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) sum -= tmp[(y - r - 1) * w + x];
      const len = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1;
      out[y * w + x] = dilate ? (sum > 0 ? 1 : 0) : (sum === len ? 1 : 0);
    }
  }
  return out;
}

function components(m, w, h) {
  const lab = new Int32Array(m.length), sizes = [0], stack = new Int32Array(m.length);
  let n = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || lab[i]) continue;
    n++; let top = 0, cnt = 0; stack[top++] = i; lab[i] = n;
    while (top) {
      const p = stack[--top]; cnt++; const x = p % w, y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx; if (m[q] && !lab[q]) { lab[q] = n; stack[top++] = q; }
      }
    }
    sizes.push(cnt);
  }
  return {lab, sizes};
}

const r1 = v => +v.toFixed(1), r2 = v => +v.toFixed(2);

/* img: {width, height, data} with 4 bytes a pixel. purple: this plant has naturally purple leaves.
   The purple range stops short of red, so a red tote lid isn't taken for a leaf. */
function analyze(img, {purple = false} = {}) {
  const {width: w, height: h, data} = img, N = w * h;
  const H = new Float32Array(N), S = new Float32Array(N), V = new Float32Array(N);
  let sr = 0, sg = 0, sb = 0, ss = 0;
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    sr += r; sg += g; sb += b;
    const [hh, s, v] = hsvOf(r, g, b); H[i] = hh; S[i] = s; V[i] = v; ss += s;
  }
  const m = {brightness: r1((sr + sg + sb) / 3 / N), saturation: r1(ss / N), pink: (sr + sb) / 2 > 1.6 * sg && sg > 0};
  const core = new Uint8Array(N), leafish = new Uint8Array(N), yg = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const hh = H[i], s = S[i], v = V[i], pl = purple && hh >= 135 && hh <= 173 && s >= 55 && v >= 25;
    core[i] = (hh >= 30 && hh <= 90 && s >= 60 && v >= 40) || pl ? 1 : 0;
    leafish[i] = (((hh >= 5 && hh <= 90) || (hh >= 125 && hh <= 170)) && s >= 50 && v >= 35) || pl ? 1 : 0;
    yg[i] = (hh >= 21 && hh <= 90 && s >= 50 && v >= 35) || pl ? 1 : 0;
  }
  const opened = morph(morph(core, w, h, 3, false), w, h, 3, true);
  const k = Math.max(15, Math.round(Math.min(w, h) * 0.04)) | 1;
  const near = morph(opened, w, h, k, true);
  const yc = components(yg, w, h), touch = new Uint8Array(yc.sizes.length);
  for (let i = 0; i < N; i++) if (near[i] && yc.lab[i]) touch[yc.lab[i]] = 1;
  let mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) mask[i] = (leafish[i] && near[i]) || touch[yc.lab[i]] ? 1 : 0;
  mask = morph(morph(mask, w, h, 5, true), w, h, 5, false);
  const mc = components(mask, w, h), minA = N * 0.0005;
  let px = 0;
  for (let i = 0; i < N; i++) { if (mask[i] && mc.sizes[mc.lab[i]] < minA) mask[i] = 0; if (mask[i]) px++; }
  m.plant_area_pct = r2(100 * px / N);
  const cls = new Uint8Array(N);
  if (px < N * 0.002) { m.no_plant = true; return {m, cls, mask, w, h, top: null}; }
  const names = Object.keys(CLASSES), cnt = {green: 0, yellow: 0, brown: 0, purple: 0}, rowPx = new Int32Array(h);
  let gs = 0, gv = 0, gh = 0, top = h, bot = 0;
  for (let i = 0; i < N; i++) {
    if (!mask[i]) continue;
    const y = (i / w) | 0; rowPx[y]++; if (y < top) top = y; if (y > bot) bot = y;
    for (let j = 0; j < 4; j++) { const lo = CLASSES[names[j]][0], hi = j === 3 && !purple ? 170 : CLASSES[names[j]][1]; if (H[i] >= lo && H[i] <= hi) { cls[i] = j + 1; cnt[names[j]]++; } }
    if (cls[i] === 1) { gs += S[i]; gv += V[i]; gh += H[i]; }
  }
  for (const n of names) m[n + '_pct'] = r2(100 * cnt[n] / px);
  if (cnt.green) { m.green_saturation = r1(gs / cnt.green); m.green_value = r1(gv / cnt.green); m.green_hue = r1(2 * gh / cnt.green); }
  const edges = [0, 1, 2, 3].map(z => Math.round(top + (bot + 1 - top) * z / 3));
  ['top', 'middle', 'bottom'].forEach((zone, z) => {
    let n = 0; const c = [0, 0, 0, 0, 0];
    for (let y = edges[z]; y < edges[z + 1]; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue; n++; c[cls[i]]++; }
    m[zone + '_yellow_pct'] = n ? r2(100 * c[2] / n) : 0;
    m[zone + '_brown_pct'] = n ? r2(100 * c[3] / n) : 0;
  });
  /* highest leaf: the row where the first 0.3% of plant pixels have been passed, so stray specks don't count */
  let acc = 0, ty = top; for (let y = top; y <= bot; y++) { acc += rowPx[y]; if (acc >= px * 0.003) { ty = y; break; } }
  return {m, cls, mask, w, h, top: ty / h, touches: top <= Math.max(1, h * 0.01)};
}

/* marks: [{y, in}] where y is the height in the photo (0 top, 1 bottom) and in is inches above the net cup.
   Between marks it interpolates, which also copes with lens bend. Past the last mark it allows 15% of the marked range. */
function inches(marks, y) {
  const a = (marks || []).filter(k => Number.isFinite(k.y) && Number.isFinite(k.in)).sort((p, q) => q.y - p.y);
  if (a.length < 2 || y == null) return null;
  for (let i = 1; i < a.length; i++) if (a[i].in <= a[i - 1].in || a[i].y === a[i - 1].y) return null;
  let i = 1; while (i < a.length - 1 && y < a[i].y) i++;
  const p = a[i - 1], q = a[i], v = p.in + (p.y - y) / (p.y - q.y) * (q.in - p.in), lo = a[0].in, hi = a[a.length - 1].in;
  if (v > hi + (hi - lo) * 0.15) return null;
  return v < 0 ? 0 : Math.round(v * 4) / 4;
}

return {analyze, inches, morph, components, CLASSES, PAINT};
});
