'use strict';
/* Copies photos to Google Drive with rclone, and remembers which ones rclone has confirmed.
   The Google sign-in lives in rclone's own settings. This app never sees it. */
const {spawn} = require('child_process'), fs = require('fs'), path = require('path');
const RC = process.env.RCLONE || 'rclone', FOLDER = 'GrowDouble', BATCH = 40;
const env = {...process.env, RCLONE_ASK_PASSWORD: 'false'};
/* In the Android app, rclone is a plain Linux build. Android has no /etc/resolv.conf for it to look up names with,
   so it reaches Google through this server (see proxy in server.js), and it finds Android's certificates here. */
const APK = process.env.GROWDOUBLE_HOST === 'apk';
if (APK) Object.assign(env, {HTTPS_PROXY: `http://127.0.0.1:${+process.env.PORT || 8790}`, NO_PROXY: '127.0.0.1,localhost', SSL_CERT_DIR: '/apex/com.android.conscrypt/cacerts:/system/etc/security/cacerts'});
const GOOGLE = /^([a-z0-9-]+\.)*(googleapis\.com|google\.com|googleusercontent\.com)$/i;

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
  if (/failed to get token/i.test(e)) {
    if (/invalid_client|unauthorized_client/i.test(e)) return 'Google didn’t accept that client ID and secret. Copy both again from Google Cloud, and check its type is Desktop app.';
    if (/invalid_grant/i.test(e)) return 'The Google sign-in ran out of time. Start again.';
    return 'Couldn’t reach Google to finish signing in. Check this phone’s internet connection and start again.';
  }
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
/* one record backup to Drive, in the photos folder's Backups folder; backups there older than 60 days are removed */
async function backup(remote, file, folder = FOLDER) {
  const dest = `${remote}:${safe(folder)}/Backups`;
  const r = await run(['copyto', file, `${dest}/${path.basename(file)}`, '--retries', '2', '--contimeout', '20s', '--timeout', '60s', '--stats', '0'], 5 * 60000);
  if (r.code !== 0) return {ok: false, note: explain(r.err, remote)};
  await run(['delete', dest, '--min-age', '60d', '--include', 'records-*.json'], 2 * 60000);
  return {ok: true};
}
/* Connects Google Drive from inside the app: rclone opens a sign-in page on this phone and waits for Google to send it back.
   The client secret and Google's answer stay in rclone's own settings file; none of it is kept here or shown. */
const job = {state: 'idle', url: '', note: ''}; let jp = null;
const ID = /^[\w.-]{10,200}\.apps\.googleusercontent\.com$/, SECRET = /^[\w-]{10,200}$/;
async function connect(id, secret) {
  if (!ID.test(id)) return Object.assign(job, {state: 'failed', url: '', note: 'That client ID doesn’t look right. It ends in .apps.googleusercontent.com.'});
  if (!SECRET.test(secret)) return Object.assign(job, {state: 'failed', url: '', note: 'That client secret doesn’t look right. Copy it again from Google Cloud.'});
  if (jp) { jp.kill('SIGKILL'); jp = null; }
  await run(['config', 'delete', 'gdrive'], 20000);
  Object.assign(job, {state: 'starting', url: '', note: ''});
  return new Promise(ok => {
    let out = '', p;
    try { p = jp = spawn(RC, ['config', 'create', 'gdrive', 'drive', 'scope=drive.file', `client_id=${id}`, `client_secret=${secret}`], {stdio: ['ignore', 'pipe', 'pipe'], env}); }
    catch (e) { return ok(Object.assign(job, {state: 'failed', note: 'rclone could not start: ' + e.message})); }
    const seen = d => { out = (out + d).slice(-20000); const m = /http:\/\/127\.0\.0\.1:53682\/auth\?state=[\w-]+/.exec(out); if (m && !job.url) { Object.assign(job, {state: 'waiting', url: m[0]}); ok(job); } };
    p.stdout.on('data', seen); p.stderr.on('data', seen);
    const t = setTimeout(() => p.kill('SIGKILL'), 10 * 60000); t.unref();
    setTimeout(() => ok(job), 20000).unref();
    p.on('error', e => { Object.assign(job, {state: 'failed', note: 'rclone could not start: ' + e.message}); ok(job); });
    p.on('close', async code => {
      clearTimeout(t); if (jp === p) jp = null; else return;
      if (code === 0) { Object.assign(job, {state: 'done', url: '', note: ''}); await look(); }
      else {
        Object.assign(job, {state: 'failed', url: '', note: code === null ? 'The Google sign-in took more than 10 minutes. Start again.' : explain(out, 'gdrive')});
        await run(['config', 'delete', 'gdrive'], 20000); await look(); /* rclone keeps a half-made connection; it would look connected */
      }
      /* rclone prints the new settings, secret and token included: never keep them */
      console.log('Google Drive connection:', job.state, out.split('\n').filter(l => /error|fatal|failed/i.test(l) && !/client_secret|access_token|refresh_token|state=/i.test(l)).slice(-2).join(' | '));
      ok(job);
    });
  });
}
const connecting = () => ({state: job.state, url: job.url, note: job.note});
module.exports = {look, found, sent, send, safe, explain, backup, connect, connecting, FOLDER, APK, GOOGLE};
