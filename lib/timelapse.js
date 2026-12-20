'use strict';
/* Turns saved photos into an MP4 or GIF. One at a time, and it carries on if you leave the page. */
const fs = require('fs'), path = require('path'), {spawn} = require('child_process');
const cam = require('./camera'), {analyze, PAINT} = require('./analyze');
const FF = process.env.FFMPEG || 'ffmpeg', BASE = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y'];

let job = null, proc = null;
const status = () => job && {cam: job.cam, state: job.state, done: job.done, total: job.total, note: job.note, file: job.file};

/* one photo a day: the one closest to noon */
function daily(rows) {
  const best = {};
  for (const r of rows) { const d = r.ts.slice(0, 10), off = Math.abs(+r.ts.slice(11, 13) * 60 + +r.ts.slice(14, 16) - 720); if (!best[d] || off < best[d].off) best[d] = {r, off}; }
  return Object.keys(best).sort().map(d => best[d].r);
}

/* colour map over each plant box, or the whole photo when there are no boxes */
function paint(img, zones, isPurple) {
  const out = Buffer.from(img.data);
  for (const z of zones.length ? zones : [{x: 0, y: 0, w: 1, h: 1}]) {
    const a = analyze(cam.crop(img, z), {purple: isPurple(z)}), x0 = Math.round(z.x * img.width), y0 = Math.round(z.y * img.height);
    const w = Math.min(img.width - x0, Math.round(z.w * img.width)), h = Math.min(img.height - y0, Math.round(z.h * img.height));
    for (let y = 0; y < h; y++) { const ay = Math.min(a.h - 1, (y * a.h / h) | 0); for (let x = 0; x < w; x++) {
      const i = ay * a.w + Math.min(a.w - 1, (x * a.w / w) | 0), p = ((y0 + y) * img.width + x0 + x) * 4, c = a.mask[i] && PAINT[a.cls[i]];
      for (let j = 0; j < 3; j++) out[p + j] = c ? c[j] : img.data[p + j] * .3;
    } }
  }
  return out;
}
function beside(a, b, w, h) { const o = Buffer.alloc(w * h * 8), s = w * 4; for (let y = 0; y < h; y++) { a.copy(o, y * s * 2, y * s, y * s + s); b.copy(o, y * s * 2 + s, y * s, y * s + s); } return o; }

/* feed: called with ffmpeg's input when the frames are drawn here rather than read from files */
function encode(args, j, feed) {
  return new Promise((ok, no) => {
    const p = proc = spawn(FF, args, {stdio: [feed ? 'pipe' : 'ignore', 'pipe', 'pipe']}); let err = '', bad = null;
    p.stderr.on('data', d => { err = (err + d).slice(-4000); });
    p.stdout.on('data', d => { const m = /frame=\s*(\d+)/g; let k, n = 0; while ((k = m.exec(d))) n = +k[1]; if (n && !feed) j.done = Math.min(j.total, n); });
    p.on('error', e => no(Object.assign(new Error('ffmpeg could not start. Check it with: ffmpeg -version'), {log: e.message})));
    p.on('close', c => { if (proc === p) proc = null; if (j.stop) return no(new Error('Stopped.')); if (bad || c !== 0) return no(bad || Object.assign(new Error('The timelapse could not be made.'), {log: err})); ok(); });
    if (feed) { p.stdin.on('error', () => {}); feed(p.stdin, p).then(() => p.stdin.end(), e => { bad = e; p.kill('SIGKILL'); }); }
  });
}
const push = (s, p, b) => new Promise((ok, no) => { if (p.exitCode !== null || s.destroyed) return no(new Error('The timelapse could not be made.')); if (s.write(b)) return ok(); const end = () => { s.off('drain', go); no(new Error('The timelapse could not be made.')); }, go = () => { p.off('close', end); ok(); }; s.once('drain', go); p.once('close', end); });

/* o: {cam, name, dir, rows, zones, isPurple, pick, show, fmt, fps, out, stamp} */
async function make(o, finished) {
  const j = job = {cam: o.cam, state: 'working', done: 0, total: 0, note: '', file: null, stop: false};
  const name = `${o.cam}-${o.stamp}.${o.fmt}`, dest = path.join(o.out, name), part = dest + '.part', list = path.join(o.out, 'list.txt');
  try {
    const rows = (o.pick === 'day' ? daily(o.rows) : o.rows); j.total = rows.length;
    const gif = o.fmt === 'gif', side = o.show === 'side', wide = gif ? (side ? 960 : 640) : (side ? 1920 : 1280), scale = `scale='trunc(min(${wide},iw)/2)*2':-2:flags=lanczos`;
    const tail = enc => gif ? ['-vf', `fps=${o.fps},${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0', '-f', 'gif']
      : ['-vf', `fps=${o.fps},${scale}`, '-c:v', enc, ...(enc === 'libx264' ? ['-preset', 'veryfast', '-crf', '23'] : ['-q:v', '4']), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4'];
    let run;
    if (o.show === 'photo') {
      const q = r => `file '${path.join(o.dir, r.file).replace(/'/g, "'\\''")}'`;
      /* every photo gets an equal turn; the last is named twice because ffmpeg ignores the final duration */
      fs.writeFileSync(list, rows.map(r => `${q(r)}\nduration ${(1 / o.fps).toFixed(5)}`).join('\n') + `\n${q(rows[rows.length - 1])}\n`);
      run = enc => encode([...BASE, '-f', 'concat', '-safe', '0', '-i', list, ...tail(enc), '-frames:v', String(rows.length), '-progress', 'pipe:1', '-nostats', part], j);
    } else {
      const first = await cam.pixels(path.join(o.dir, rows[0].file)), w = first.width, h = first.height;
      run = enc => encode([...BASE, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${side ? w * 2 : w}x${h}`, '-r', String(o.fps), '-i', 'pipe:0', ...tail(enc), part].filter(a => a !== '-nostdin'), j, async (s, p) => {
        j.done = 0;
        for (const r of rows) {
          if (j.stop) return;
          const img = await cam.pixels(path.join(o.dir, r.file)).catch(() => null); j.done++;
          if (!img || img.width !== w || img.height !== h) { j.skipped = (j.skipped || 0) + 1; continue; }
          const map = paint(img, o.zones, o.isPurple); await push(s, p, side ? beside(img.data, map, w, h) : map);
        }
      });
    }
    await run('libx264').catch(e => { if (gif || j.stop || !/libx264|encoder/i.test(e.log || '')) throw e; return run('mpeg4'); });
    fs.renameSync(part, dest);
    const n = rows.length - (j.skipped || 0), item = {file: name, cam: o.cam, ts: o.ts, n, secs: +(n / o.fps).toFixed(1), fmt: o.fmt, show: o.show, size: fs.statSync(dest).size};
    finished(item); Object.assign(j, {state: 'done', file: name, done: j.total});
  } catch (e) {
    fs.rmSync(part, {force: true}); Object.assign(j, {state: j.stop ? 'stopped' : 'failed', note: e.message});
    if (!j.stop) console.log('Timelapse:', e.message, e.log || '');
  } finally { fs.rmSync(list, {force: true}); }
}
const stop = () => { if (job && job.state === 'working') { job.stop = true; if (proc) proc.kill('SIGKILL'); } };
module.exports = {make, stop, status, daily};
