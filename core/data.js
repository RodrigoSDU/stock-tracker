/*
 * Shared data collections: lists of records that any number of widgets can
 * read and change, saved under "<id>:data/<name>".
 *
 *   import { collection } from '../../core/data.js';
 *   const todos = collection('todos');
 *
 *   todos.add({ text: 'Buy milk', done: false });   // → { id: 'k3x9…', text, done }
 *   todos.update(id, { done: true });
 *   todos.remove(id);
 *   todos.all();                                    // frozen array, in order
 *   ctx.onDestroy(todos.subscribe((items) => render(items)));
 *
 * - Every call to collection('todos') returns the same object, so widgets
 *   stay in sync automatically.
 * - Items are plain JSON objects with a string `id`. They (and the list) are
 *   frozen: change them through update(), never in place.
 * - Saves are debounced and flushed when the page is hidden.
 * - Changing an item's shape later? Pass { version, migrations } (same as storage.read).
 * - Collections are app data: they're in backups and stay when a widget is deleted.
 * - Creating one at the top of a module is fine: it reads storage on first use.
 */

import { createPersistedStore } from './store.js';
import { storageReady } from './storage.js';

const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,60}$/i;

/** @type {Map<string, Collection>} */
const collections = new Map();

const makeId = () =>
  (globalThis.crypto?.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14));

/** Keep only objects with a unique string id; freeze them. */
function clean(list) {
  if (!Array.isArray(list)) return Object.freeze([]);
  const seen = new Set();
  const out = [];
  for (const it of list) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
    if (typeof it.id !== 'string' || !it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(Object.isFrozen(it) ? it : Object.freeze({ ...it }));
  }
  return Object.freeze(out);
}

/**
 * @typedef {Record<string, any> & { id: string }} Item
 * @typedef {object} Collection
 * @property {string} name
 * @property {() => readonly Item[]} all
 * @property {(id: string) => Item | undefined} get
 * @property {(fn: (item: Item) => boolean) => Item[]} filter
 * @property {number} size
 * @property {(item: Record<string, any>, opts?: { at?: number }) => Item} add   at: index (default: end)
 * @property {(id: string, patch: Record<string, any> | ((item: Item) => Record<string, any>)) => Item | null} update
 * @property {(id: string) => boolean} remove
 * @property {(id: string, toIndex: number) => void} move
 * @property {(items: Record<string, any>[]) => void} replace
 * @property {() => void} clear
 * @property {(fn: (items: readonly Item[], prev: readonly Item[]) => void) => () => void} subscribe   returns unsubscribe
 */

/**
 * Get (or create) a collection.
 * @param {string} name   letters, digits, "-" or "_"
 * @param {{ version?: number, migrations?: Record<number, (data: any) => any> }} [opts]
 * @returns {Collection}
 */
export function collection(name, { version = 1, migrations } = {}) {
  if (!NAME_PATTERN.test(name)) throw new Error(`collection(): invalid name "${name}"`);
  const existing = collections.get(name);
  if (existing) return existing;

  // Opened on first use, not here: widget modules create their collections
  // at import time, before the app has set its storage prefix (initStorage).
  // Reading then would find nothing, and the first save would overwrite the
  // real data.
  /** @type {ReturnType<typeof createPersistedStore> | null} */
  let opened = null;
  const store = () => {
    if (!opened) {
      if (!storageReady()) throw new Error(`collection("${name}") used before the app started`);
      opened = createPersistedStore(`data/${name}`, [], { version, migrations });
      opened.set(clean(opened.get()));
    }
    return opened;
  };

  const list = () => store().get();
  const set = (items) => store().set(Object.freeze(items));
  const indexOf = (id) => list().findIndex((i) => i.id === id);

  /** @type {Collection} */
  const c = {
    name,
    all: list,
    get: (id) => list().find((i) => i.id === id),
    filter: (fn) => list().filter(fn),
    get size() { return list().length; },

    add(item, { at } = {}) {
      const id = item?.id ?? makeId();
      if (typeof id !== 'string' || !id) throw new Error('collection.add(): id must be a non-empty string');
      if (indexOf(id) >= 0) throw new Error(`collection.add(): id "${id}" already exists in "${name}"`);
      const it = Object.freeze({ ...item, id });
      const next = [...list()];
      next.splice(at ?? next.length, 0, it);
      set(next);
      return it;
    },

    update(id, patch) {
      const i = indexOf(id);
      if (i < 0) return null;
      const cur = list()[i];
      const changes = typeof patch === 'function' ? patch(cur) : patch;
      const it = Object.freeze({ ...cur, ...changes, id });
      const next = [...list()];
      next[i] = it;
      set(next);
      return it;
    },

    remove(id) {
      if (indexOf(id) < 0) return false;
      set(list().filter((i) => i.id !== id));
      return true;
    },

    move(id, toIndex) {
      const from = indexOf(id);
      if (from < 0) return;
      const next = [...list()];
      const [it] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, it);
      set(next);
    },

    replace: (items) => store().set(clean(items)),
    clear: () => set([]),
    subscribe: (fn) => store().subscribe(fn),
  };

  collections.set(name, c);
  return c;
}
