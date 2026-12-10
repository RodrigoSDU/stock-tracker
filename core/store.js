/*
 * Tiny state containers. No framework: get / set / subscribe.
 */

import { read, write } from './storage.js';

export function createStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    /** Replace the state (or pass a function of the old state). Subscribers run only if it changed. */
    set(next) {
      const prev = state;
      state = typeof next === 'function' ? next(prev) : next;
      if (state !== prev) for (const fn of [...subs]) fn(state, prev);
    },
    /** Shallow-merge into the state. */
    patch(partial) { this.set({ ...state, ...partial }); },
    /** Returns an unsubscribe function. */
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

const pendingFlushes = new Set();

/** Write every debounced store now (called when the page is hidden or closed). */
export function flushAll() {
  for (const flush of [...pendingFlushes]) flush();
}

if (typeof document !== 'undefined') { // (absent when tests run in Node)
  addEventListener('pagehide', flushAll);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
}

/**
 * A store saved to storage under `key`, with writes debounced by `delay` ms.
 * With `merge: true` the saved object is merged over `defaults`, so new settings added later get default values.
 * @param {string} key @param {any} defaults
 * @param {{ version?: number, migrations?: Record<number, (d: any) => any>, delay?: number, merge?: boolean }} [opts]
 */
export function createPersistedStore(key, defaults, { version = 1, migrations, delay = 250, merge = false } = {}) {
  const saved = read(key, defaults, { version, migrations });
  const initial = merge && saved && typeof saved === 'object' ? { ...defaults, ...saved } : saved;
  const store = createStore(initial);

  let timer = null;
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    pendingFlushes.delete(flush);
    write(key, store.get(), version);
  };

  store.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
    pendingFlushes.add(flush);
  });

  store.flush = flush;
  return store;
}
