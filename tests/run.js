/*
 * Runs every test file. Add new test files to the imports below.
 *   Browser: open tests/ on the local server.
 *   Node:    npm test   (or: node tests/run.js)
 */

import { run } from './harness.js';
import './grid.test.js';
import './backup.test.js';
import './storage.test.js';
import './data.test.js';
import './net.test.js';
import './time.test.js';
import './stat.test.js';
import './progress.test.js';
import './countdown.test.js';
import './timer.test.js';
import './counter.test.js';
import './clock.test.js';
import './link.test.js';
import './calendar.test.js';
import '../app/tests/index.js';   // the app's own unit tests

const out = typeof document !== 'undefined' ? document.getElementById('out') : null;
const ok = await run((line) => {
  console.log(line);
  if (out) out.textContent += `${line}\n`;
});
if (out) document.title = ok ? '✓ tests passed' : '✗ tests failed';
if (globalThis.process && !ok) globalThis.process.exitCode = 1;
