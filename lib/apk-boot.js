'use strict';
/* The Android app starts the server through this file, so the log shows how far Node got and how it ended. */
const fs = require('fs');
const say = s => { try { fs.writeSync(2, s + '\n'); } catch (e) { /* nowhere left to write */ } };
say(`Node ${process.version} is running JavaScript on ${process.arch}`);
process.on('exit', code => say(`Node is ending with code ${code}`));
try { require('../server.js'); } catch (e) { say('The server could not load: ' + (e && e.stack || e)); process.exitCode = 1; }
