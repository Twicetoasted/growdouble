'use strict';
/* Takes one photo from a camera with ffmpeg and reads it back as pixels. */
const {spawn} = require('child_process'), fs = require('fs');
const {decoderSaidSo, streaked, unfilled} = require('./damage');

let bin = process.env.FFMPEG || 'ffmpeg', major = null;
const PRIVATE = /^rtsps:\/\/(?:[^@/]*@)?(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1)/i;

function run(args, ms, wantOut) {
  return new Promise((ok, no) => {
    const p = spawn(bin, args, {stdio: ['ignore', wantOut ? 'pipe' : 'ignore', 'pipe']});
    let err = '', done = false; const out = [];
    const end = (f, v) => { if (done) return; done = true; clearTimeout(t); f(v); };
    const t = setTimeout(() => { p.kill('SIGKILL'); end(no, Object.assign(new Error('timeout'), {log: err, timedOut: true})); }, ms);
    p.stderr.on('data', d => { err = (err + d).slice(-20000); });
    if (wantOut) p.stdout.on('data', d => out.push(d));
    p.on('error', e => end(no, Object.assign(e, {log: err})));
    p.on('close', c => c === 0 ? end(ok, wantOut ? Buffer.concat(out) : err) : end(no, Object.assign(new Error('ffmpeg stopped'), {log: err})));
  });
}

async function version() {
  if (major !== null) return major;
  const out = await run(['-version'], 8000, true).catch(() => { throw new Error('ffmpeg is missing. In Termux, run: pkg install ffmpeg'); });
  return major = parseInt((String(out).match(/version n?(\d+)/) || [])[1]) || 0;
}

function address(c) {
  if (!c.user) return c.url;
  return c.url.replace(/^([a-z]+:\/\/)(?:[^@/]*@)?/i, (_, s) => s + encodeURIComponent(c.user) + ':' + encodeURIComponent(c.pass || '') + '@');
}

function redact(s, c) {
  let t = String(s).replace(/([a-z]+:\/\/)[^\s'"]*/gi, '$1[camera address]').replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[camera address]');
  if (c && c.pass) t = t.split(c.pass).join('***').split(encodeURIComponent(c.pass)).join('***');
  return t;
}

/* plain-language reason for a failed photo */
function explain(log, timedOut) {
  const l = String(log).toLowerCase();
  if (/401|unauthorized/.test(l)) return 'The camera refused the username or password. Use the camera’s RTSP login, not your account with the maker. It is usually set in the camera’s app, under Advanced settings.';
  if (/404|not found/.test(l)) return 'The camera doesn’t know this address. Copy it again from the camera’s app.';
  if (/connection refused/.test(l)) return 'The camera refused the connection. Check that RTSP is still on in the camera’s app and that the number after the colon is right.';
  if (/no route|unreachable|host is down|timed out/.test(l) || (timedOut && !/stream #0/.test(l))) return 'No answer from the camera. Check that this phone is on the same Wi-Fi and that the camera’s address hasn’t changed.';
  if (/tls|ssl|handshake|certificate/.test(l)) return 'The secure connection failed. Turn RTSP off and on in the camera’s app, then copy the new address.';
  if (/stream #0/.test(l)) return 'The camera connected but sent no picture in time. Close its live view in the camera’s app and try again.';
  return 'The camera could not be read.';
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const inputArgs = (c, v) => {
  const a = [];
  if (/^rtsps?:/i.test(c.url)) {
    a.push('-rtsp_transport', 'tcp'); if (v >= 5) a.push('-timeout', '20000000');
    /* Wyze cameras sign their own certificate, which ffmpeg 8 and later reject. The check is skipped
       only for addresses on the home network, as in the original Plant Cam. */
    if (v >= 8 && PRIVATE.test(c.url)) a.push('-tls_verify', '0');
    a.push('-threads', '1', '-skip_frame', 'nokey');
  }
  return [...a, '-i', address(c)];
};
/* one try. skip: pass over the first complete picture, which is the one most often damaged while the video starts up */
async function shoot(input, skip, full) {
  const log = await run(['-hide_banner', '-nostdin', '-loglevel', 'level+info', ...input, '-vf', `showinfo=checksum=0${skip ? ',select=gte(n\\,1)' : ''}`, '-frames:v', '1', '-q:v', '3', '-y', full], 45000);
  if (!fs.existsSync(full)) throw Object.assign(new Error('no picture'), {log, none: true});
  const img = await pixels(full), blank = unfilled(img);
  return {hurt: blank || decoderSaidSo(log, skip), blank, img};
}
/* takes a photo, and takes it again if it arrives damaged. lenient: the last few all seemed damaged, so this camera
   may just be one that always reports errors; then a picture that looks whole is kept. */
async function grab(c, full, thumb, lenient) {
  const v = await version(), input = inputArgs(c, v), video = /^rtsps?:/i.test(c.url); let retakes = 0;
  for (let k = 0; ; k++) {
    let r = null; const skip = video && k < 2;
    try { r = await shoot(input, skip, full); }
    catch (e) {
      /* some cameras send complete pictures too rarely to wait for a second one */
      if (skip && (e.none || e.timedOut && /stream #0/i.test(e.log || ''))) { k = 1; continue; }
      fs.rmSync(full, {force: true});
      const x = new Error(e.log === undefined ? e.message : explain(e.log, e.timedOut)); x.log = redact(String(e.log || e.message).trim().split('\n').slice(-6).join('\n'), c); throw x;
    }
    if (!r.hurt || (lenient && k >= 2 && !r.blank && !streaked(r.img))) break;
    retakes++;
    if (k >= 2) { fs.rmSync(full, {force: true}); throw Object.assign(new Error('The picture arrived damaged each time, so it wasn’t saved. The Wi-Fi signal at the camera may be weak.'), {damaged: true}); }
    await wait(1500);
  }
  await run(['-hide_banner', '-nostdin', '-loglevel', 'error', '-i', full, '-vf', 'scale=320:-2', '-q:v', '5', '-y', thumb], 20000);
  return retakes;
}

/* decode a saved photo to pixels, at most 1280 wide */
async function pixels(file) {
  const out = await run(['-hide_banner', '-nostdin', '-loglevel', 'error', '-i', file, '-vf', "scale='min(1280,iw)':-2", '-f', 'image2pipe', '-c:v', 'pam', '-pix_fmt', 'rgba', '-'], 30000, true);
  const end = out.indexOf('ENDHDR\n') + 7, head = out.subarray(0, end).toString('latin1');
  const width = +/WIDTH (\d+)/.exec(head)[1], height = +/HEIGHT (\d+)/.exec(head)[1];
  const data = out.subarray(end);
  if (data.length < width * height * 4) throw new Error('The photo file is damaged.');
  return {width, height, data};
}

function crop(img, z) {
  const x0 = Math.max(0, Math.min(img.width - 8, Math.round(z.x * img.width))), y0 = Math.max(0, Math.min(img.height - 8, Math.round(z.y * img.height)));
  const w = Math.max(8, Math.min(img.width - x0, Math.round(z.w * img.width))), h = Math.max(8, Math.min(img.height - y0, Math.round(z.h * img.height)));
  const step = Math.max(1, Math.ceil(Math.max(w, h) / 640)), W = Math.floor(w / step), H = Math.floor(h / step), out = new Uint8ClampedArray(W * H * 4);
  /* average blocks when shrinking, so thin leaves aren't lost */
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) { const p = ((y0 + y * step + j) * img.width + x0 + x * step + i) * 4; r += img.data[p]; g += img.data[p + 1]; b += img.data[p + 2]; }
    const q = (y * W + x) * 4, n = step * step; out[q] = r / n; out[q + 1] = g / n; out[q + 2] = b / n; out[q + 3] = 255;
  }
  return {width: W, height: H, data: out};
}

module.exports = {grab, shoot, pixels, crop, version, explain, redact, address};
