/*
 * Minimal test harness. Works in the browser (tests/index.html) and in Node:
 *   node --experimental-default-type=module tests/run.js
 */

// In Node there is no localStorage: use an in-memory one.
if (typeof globalThis.localStorage === 'undefined') {
  const m = new Map();
  globalThis.localStorage = {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
  };
}

const tests = [];
export const test = (name, fn) => tests.push({ name, fn });

export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg);
}

export function eq(actual, expected, msg = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg}\n  expected ${b}\n  actual   ${a}`);
}

export async function run(report = console.log) {
  let passed = 0;
  const failures = [];
  for (const t of tests) {
    try { await t.fn(); passed++; report(`✓ ${t.name}`); }
    catch (err) { failures.push(t.name); report(`✗ ${t.name}\n  ${err.message}`); }
  }
  report(`\n${passed}/${tests.length} passed`);
  return failures.length === 0;
}
