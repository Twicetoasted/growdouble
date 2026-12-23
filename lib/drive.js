'use strict';
/* Copies photos to Google Drive with rclone, and remembers which ones rclone has confirmed.
   The Google sign-in lives in rclone's own settings. This app never sees it. */
const {spawn} = require('child_process'), fs = require('fs'), path = require('path');
const RC = process.env.RCLONE || 'rclone', FOLDER = 'GrowDouble', BATCH = 40;
const env = {...process.env, RCLONE_ASK_PASSWORD: 'false'};

function run(args, ms) {
  return new Promise(ok => {
    let p, out = '', err = '', done = false; const end = r => { if (done) return; done = true; clearTimeout(t); ok(r); };
    const t = setTimeout(() => { if (p) p.kill('SIGKILL'); end({code: -1, out, err: err + '\ntimed out'}); }, ms);
    try { p = spawn(RC, args, {stdio: ['ignore', 'pipe', 'pipe'], env}); } catch (e) { return end({code: -2, out, err: e.message}); }
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-8000); });
    p.on('error', e => end({code: -2, out, err: e.message})); p.on('close', code => end({code, out, err}));
  });
}

/* is rclone here, and which Google Drive connections does it have? */
const found = {tool: null, remotes: []};
async function look() {
  const r = await run(['listremotes', '--long'], 20000);
  found.tool = r.code !== -2; found.remotes = r.code === 0 ? r.out.split('\n').map(l => /^([^:]+):\s+drive\s*$/.exec(l.trim())).filter(Boolean).map(m => m[1].trim()).filter(n => /^[\w .+@-]+$/.test(n) && !n.startsWith('-')) : [];
  return found;
}

function explain(err, remote) {
  const e = String(err);
  if (/invalid_grant|couldn't fetch token|token expired|unauthorized|empty token|401/i.test(e)) return `The Google sign-in has expired. Run: rclone config reconnect "${remote}:"`;
  if (/invalid_client|deleted_client|disabled_client|org_internal|access_denied/i.test(e)) return 'Google turned down rclone’s app ID. It needs your own Google client ID. The README explains how.';
  if (/storageQuotaExceeded|quota.*storage/i.test(e)) return 'Your Google Drive is full.';
  if (/rateLimitExceeded|userRateLimit|quota exceeded/i.test(e)) return 'Google is limiting uploads right now. It will try again.';
  if (/no such host|network is unreachable|i\/o timeout|timed out|connection refused|no route|dial tcp|lookup /i.test(e)) return 'No internet connection. It will try again.';
  if (/didn't find section|not found in config/i.test(e)) return 'That Google Drive connection is no longer in rclone.';
  return 'The upload didn’t work. GrowDouble’s log has the details.';
}

/* files rclone has confirmed, one per line: photo, then when */
const sets = {};
const listFile = dir => path.join(dir, 'uploaded.txt');
function sent(dir) {
  if (sets[dir]) return sets[dir];
  let t = ''; try { t = fs.readFileSync(listFile(dir), 'utf8'); } catch { /* none yet */ }
  return sets[dir] = new Map(t.split('\n').filter(Boolean).map(l => l.split('\t')));
}
/* Keeps letters of any language. No \p{...} here: the Android app's Node is built without full Unicode tables and can't read it. */
const safe = n => String(n).replace(/[\u0000-\u001f\u007f/\\:*?"<>|#%&{}$!'@+`=~^[\];,]+/g, '-').replace(/^[. ]+|[. ]+$/g, '') || 'Camera';

/* rclone compares checksums with Drive before it reports success, so only then is a photo marked as uploaded */
async function send(remote, name, dir, files, now, folder = FOLDER) {
  const list = path.join(dir, 'uploading.txt'), todo = files.filter(f => fs.existsSync(path.join(dir, f))).slice(0, BATCH); if (!todo.length) return {ok: true, n: 0};
  fs.writeFileSync(list, todo.join('\n') + '\n');
  const r = await run(['copy', dir, `${remote}:${safe(folder)}/${safe(name)}`, '--files-from-raw', list, '--no-traverse', '--retries', '2', '--contimeout', '20s', '--timeout', '60s', '--transfers', '2', '--stats', '0'], 15 * 60000);
  fs.rmSync(list, {force: true});
  if (r.code !== 0) return {ok: false, note: explain(r.err, remote), log: r.err.trim().split('\n').slice(-4).join('\n')};
  const ts = now(), m = sent(dir); fs.appendFileSync(listFile(dir), todo.map(f => `${f}\t${ts}\n`).join('')); todo.forEach(f => m.set(f, ts));
  return {ok: true, n: todo.length};
}
module.exports = {look, found, sent, send, safe, explain, FOLDER};
