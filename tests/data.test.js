import { test, eq, assert } from './harness.js';
import { initStorage } from '../core/storage.js';
import { flushAll } from '../core/store.js';
import { collection } from '../core/data.js';

const P = 'zz-test-data';
const wipe = () => {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && k.startsWith('zz-test-')) localStorage.removeItem(k);
  }
};

test('data: add / get / update / remove keep order and ids', () => {
  wipe();
  initStorage(P);
  const c = collection('todos-a');
  const a = c.add({ text: 'a' });
  const b = c.add({ text: 'b' });
  const z = c.add({ text: 'z' }, { at: 0 });
  assert(typeof a.id === 'string' && a.id.length > 0);
  eq(c.all().map((i) => i.text), ['z', 'a', 'b']);
  eq(c.update(b.id, { done: true }).done, true);
  eq(c.update(b.id, (it) => ({ text: it.text + '!' })).text, 'b!');
  eq(c.update('nope', { x: 1 }), null);
  assert(c.remove(z.id) && !c.remove(z.id));
  eq(c.size, 2);
  eq(c.get(a.id).text, 'a');
});

test('data: same name returns the same collection; subscribers get changes', () => {
  initStorage(P);
  const c1 = collection('shared');
  const c2 = collection('shared');
  assert(c1 === c2);
  let seen = 0;
  const off = c2.subscribe((items) => { seen = items.length; });
  c1.add({ v: 1 });
  eq(seen, 1);
  off();
  c1.add({ v: 2 });
  eq(seen, 1);
});

test('data: items are frozen', () => {
  initStorage(P);
  const c = collection('frozen');
  const it = c.add({ v: 1 });
  let threw = false;
  try { /** @type {any} */ (it).v = 2; } catch { threw = true; }
  assert(threw && c.get(it.id).v === 1);
  assert(Object.isFrozen(c.all()));
});

test('data: move and duplicate ids', () => {
  initStorage(P);
  const c = collection('moves');
  const [a, b, d] = [c.add({ n: 'a' }), c.add({ n: 'b' }), c.add({ n: 'd' })];
  c.move(d.id, 0);
  eq(c.all().map((i) => i.n), ['d', 'a', 'b']);
  c.move(d.id, 99);
  eq(c.all().map((i) => i.n), ['a', 'b', 'd']);
  let threw = false;
  try { c.add({ id: a.id }); } catch { threw = true; }
  assert(threw, 'duplicate id accepted');
  void b;
});

test('data: saved under data/<name> and cleaned on load', () => {
  wipe();
  initStorage(P);
  localStorage.setItem(`${P}:data/loaded`, JSON.stringify({ v: 1, data: [
    { id: 'x', ok: 1 }, { id: 'x', dup: 1 }, { noid: 1 }, null, 'junk', { id: 'y' },
  ] }));
  const c = collection('loaded');
  eq(c.all().map((i) => i.id), ['x', 'y']);
  c.add({ id: 'z' });
  flushAll();
  const saved = JSON.parse(localStorage.getItem(`${P}:data/loaded`));
  eq(saved.data.map((i) => i.id), ['x', 'y', 'z']);
  wipe();
});

test('data: migrations upgrade stored items', () => {
  wipe();
  initStorage(P);
  localStorage.setItem(`${P}:data/migrated`, JSON.stringify({ v: 1, data: [{ id: 'a', title: 'Old' }] }));
  const c = collection('migrated', { version: 2, migrations: { 2: (list) => list.map((i) => ({ id: i.id, text: i.title })) } });
  eq(c.get('a'), { id: 'a', text: 'Old' });
  wipe();
});

test('data: invalid names are rejected', () => {
  let threw = false;
  try { collection('bad name!'); } catch { threw = true; }
  assert(threw);
});

test('data: a collection made before the app starts reads the saved data', () => {
  // Widget modules create collections at import time, before initStorage(),
  // and the prefix can change (test ids). It must read the right keys.
  wipe();
  localStorage.setItem('zz-test-data-late:data/early', JSON.stringify({ v: 1, data: [{ id: 'x1', text: 'kept' }] }));
  const c = collection('early');           // prefix is still the previous test's
  initStorage('zz-test-data-late');
  eq(c.all().map((i) => i.text), ['kept']);
  c.add({ text: 'new' });
  flushAll();
  eq(JSON.parse(localStorage.getItem('zz-test-data-late:data/early')).data.map((i) => i.text), ['kept', 'new']);
});
