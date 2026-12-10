import { test, eq, assert } from './harness.js';
import { initStorage, read, write, listKeys, clearAll, scoped } from '../core/storage.js';
import { validateBackup } from '../core/backup-validate.js';

// Tests only touch keys starting with "zz-test-", so they are safe to run
// in a browser that also holds real app data. Never call localStorage.clear() here.
const P = 'zz-test-';
function wipe() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && k.startsWith(P)) localStorage.removeItem(k);
  }
}

test('storage: keys are prefixed with the app id', () => {
  wipe();
  initStorage(`${P}app`);
  write('layout', { widgets: [] });
  assert(localStorage.getItem(`${P}app:layout`) !== null);
  eq(read('layout', null), { widgets: [] });
  wipe();
});

test('storage: apps with different ids do not see each other', () => {
  wipe();
  localStorage.setItem(`${P}other:layout`, JSON.stringify({ v: 1, data: 'theirs' }));
  initStorage(`${P}mine`);
  eq(read('layout', 'fallback'), 'fallback');
  eq(listKeys(), []);
  write('x', 1);
  clearAll();
  assert(localStorage.getItem(`${P}other:layout`) !== null, "clearAll removed another app's key");
  wipe();
});

test('storage: migrations upgrade old data and save it', () => {
  wipe();
  initStorage(`${P}mig`);
  localStorage.setItem(`${P}mig:prefs`, JSON.stringify({ v: 1, data: { cols: 4 } }));
  const data = read('prefs', {}, { version: 3, migrations: { 2: (d) => ({ columns: d.cols }), 3: (d) => ({ ...d, theme: 'dark' }) } });
  eq(data, { columns: 4, theme: 'dark' });
  eq(JSON.parse(localStorage.getItem(`${P}mig:prefs`)).v, 3);
  wipe();
});

test('storage: corrupt values fall back', () => {
  wipe();
  initStorage(`${P}bad`);
  localStorage.setItem(`${P}bad:a`, '{not json');
  localStorage.setItem(`${P}bad:b`, JSON.stringify({ hello: 1 }));
  eq(read('a', 42), 42);
  eq(read('b', 42), 42);
  wipe();
});

test('storage: scoped namespaces and clear', () => {
  wipe();
  initStorage(`${P}sc`);
  const s = scoped('w/abc');
  s.set('history', [1, 2]);
  write('w/abcd/x', 1); // a similar prefix must survive
  eq(s.get('history', []), [1, 2]);
  s.clear();
  eq(s.get('history', []), []);
  eq(read('w/abcd/x', null), 1);
  wipe();
});

test('backup: validation', () => {
  const ok = { app: 'a', format: 1, data: { layout: { v: 1, data: { widgets: [] } } } };
  eq(validateBackup(ok), null);
  assert(validateBackup(null));
  assert(validateBackup({ ...ok, format: 2 }));
  assert(validateBackup({ ...ok, data: { 'bad key!': { v: 1, data: 1 } } }));
  assert(validateBackup({ ...ok, data: { x: { data: 1 } } }));
  assert(validateBackup({ ...ok, data: { layout: { v: 1, data: { widgets: 'no' } } } }));
});
