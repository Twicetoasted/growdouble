'use strict';
/* Spots the streaked pictures a camera gives when part of its video is lost on the way over Wi-Fi.
   ffmpeg fills the missing part by smearing the last good row downwards, and says so in its messages. */

/* messages about the frame that was kept: those after the skipped keyframe and before the kept one */
const ERRORS = /\[(?:h264|hevc)[^\]]*\] \[(?:error|fatal)\]|error while decoding|concealing \d+|corrupt(?:ed)? (?:decoded frame|macroblock|input packet)|cabac_?.{0,20}failed|invalid level prefix|missing reference picture|could not find ref with poc|decode_slice_header error|non-existing pps|no frame!/i;
function decoderSaidSo(log, skipped) {
  const t = String(log), mark = k => { const m = new RegExp('showinfo[^\\n]*n: *' + k + ' ').exec(t); return m ? m.index : -1; };
  const a = skipped ? mark(0) : -1, b = mark(skipped ? 1 : 0);
  if (skipped && a < 0) return ERRORS.test(t);
  if (skipped) return ERRORS.test(t.slice(a, b < 0 ? undefined : b));
  /* ffmpeg also reads ahead when it opens the stream, so for a first frame any error may be about it */
  return ERRORS.test(t.slice(0, b < 0 ? undefined : b));
}

/* a smeared row changes a lot from left to right but not at all from the row above.
   Ordinary pictures, poles and tent corners included, have few such points; a smear is full of them, over many rows. */
function streaked(img) {
  const {width: w, height: h, data: d} = img, g = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
  let run = 0, miss = 0, best = 0, start = 0;
  for (let y = 4; y < h; y++) {
    let tex = 0, same = 0; const o = y * w;
    for (let x = 4; x < w - 4; x += 2) { const i = o + x; if (Math.abs(g[i + 4] - g[i - 4]) >= 4) { tex++; if (Math.abs(g[i] - g[i - w * 4]) <= 2) same++; } }
    const n = (w - 8) / 2;
    if (tex > n * .1 && same > tex * .88) { if (!run) start = y; run += miss + 1; miss = 0; /* poles and folds run from the top; a smear starts part way down */ if (start > h * .03) best = Math.max(best, run); }
    else if (++miss > 3) { run = 0; miss = 0; }
  }
  return best / h > .06;
}
/* newer (H.265) video doesn't smear or complain: the missing part is left solid green or grey, down to the bottom edge */
function unfilled(img) {
  const {width: w, height: h, data: d} = img; let rows = 0;
  for (let y = h - 2; y >= 0; y--) {
    let green = 0, grey = 0, n = 0;
    for (let x = 0; x < w; x += 3) { const p = (y * w + x) * 4, r = d[p], g = d[p + 1], b = d[p + 2]; n++; if (r < 22 && b < 22 && g > 112 && g < 160) green++; else if (Math.abs(r - 128) < 4 && Math.abs(g - 128) < 4 && Math.abs(b - 128) < 4) grey++; }
    if (green < n * .97 && grey < n * .995) break; rows++;
  }
  return rows / h > .015;
}
module.exports = {decoderSaidSo, streaked, unfilled};
