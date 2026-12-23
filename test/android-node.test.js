'use strict';
/* The Android app's Node (nodejs-mobile) is built without full Unicode tables. Code the server loads must not need them,
   or the app's own server stops as soon as it starts. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
test('server code needs no Unicode tables', () => {
  const root = path.join(__dirname, '..'), files = ['server.js', ...fs.readdirSync(path.join(root, 'lib')).filter(f => f.endsWith('.js')).map(f => 'lib/' + f)];
  for (const f of files) {
    const s = fs.readFileSync(path.join(root, f), 'utf8').split('\n').filter(l => !/^\s*(\/\*|\*|\/\/)/.test(l)).join('\n');
    assert.ok(!/\\[pP]\{/.test(s), `${f} uses \\p{...} in a regular expression`);
    assert.ok(!/\bIntl\.|\.toLocale(Date|Time)?String\(|\.localeCompare\(/.test(s), `${f} uses Intl or locale formatting`);
  }
});
