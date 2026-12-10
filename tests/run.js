/*
 * Runs every test file. Add new test files to the imports below.
 *   Browser: open tests/ on the local server.
 *   Node:    npm test   (or: node tests/run.js)
 */

import { run } from './harness.js';
import './grid.test.js';
import './storage.test.js';

const out = typeof document !== 'undefined' ? document.getElementById('out') : null;
const ok = await run((line) => {
  console.log(line);
  if (out) out.textContent += `${line}\n`;
});
if (out) document.title = ok ? '✓ tests passed' : '✗ tests failed';
if (globalThis.process && !ok) globalThis.process.exitCode = 1;
