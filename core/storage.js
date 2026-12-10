/*
 * Prefixed, versioned localStorage.
 *
 * Every key is stored as  "<appId>:<key>"  →  JSON {"v": <version>, "data": <value>}
 *
 * The prefix matters: all apps on <user>.github.io share one localStorage
 * (see the note at the top of app.config.js). Never call localStorage
 * directly anywhere else; always go through this module.
 */

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

let prefix = null;
let writesLocked = false;
let errorHandler = (err) => console.error('[storage]', err);

export function initStorage(appId) {
  if (typeof appId !== 'string' || !ID_PATTERN.test(appId)) {
    throw new Error(`app.config.js: invalid id "${appId}". Use lowercase letters, digits, "-" or "_".`);
  }
  prefix = `${appId}:`;
}

/** True once initStorage() has run (the app's key prefix is known). */
export const storageReady = () => prefix !== null;

export function onStorageError(fn) { errorHandler = fn; }

/** Stop all writes (used right before a reload after import/reset, so in-memory state can't overwrite the new data). */
export function lockWrites() { writesLocked = true; }

function fullKey(key) {
  if (prefix === null) throw new Error('storage used before initStorage()');
  return prefix + key;
}

const copy = (v) => (v === undefined ? v : structuredClone(v));

/**
 * Read a value. Older versions are upgraded with `migrations`:
 * an object mapping each target version to a function, e.g. { 2: (dataV1) => dataV2 }.
 */
export function read(key, fallback, { version = 1, migrations = {} } = {}) {
  const env = readEnvelope(key);
  if (!env) return copy(fallback);
  let { v, data } = env;
  if (v > version) {
    console.warn(`[storage] "${key}" is version ${v}, newer than this code (${version}). Using it as-is.`);
    return data;
  }
  if (v < version) {
    try {
      while (v < version) {
        v += 1;
        if (migrations[v]) data = migrations[v](data);
      }
      write(key, data, version);
    } catch (err) {
      errorHandler(err);
      return copy(fallback);
    }
  }
  return data;
}

export function write(key, data, version = 1) {
  if (writesLocked) return false;
  try {
    localStorage.setItem(fullKey(key), JSON.stringify({ v: version, data }));
    return true;
  } catch (err) {
    errorHandler(err);
    return false;
  }
}

export function remove(key) {
  if (writesLocked) return;
  try { localStorage.removeItem(fullKey(key)); } catch (err) { errorHandler(err); }
}

/** All of this app's keys, without the prefix. */
export function listKeys() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) out.push(k.slice(prefix.length));
    }
  } catch (err) { errorHandler(err); }
  return out;
}

/**
 * Rough size of localStorage contents, counted in characters (≈ bytes for JSON text).
 * `all` includes every app on this origin, because they share one quota.
 * @returns {{ app: number, all: number, keys: { key: string, size: number }[] }}
 */
export function usage() {
  let app = 0, all = 0;
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const size = k.length + (localStorage.getItem(k) || '').length;
      all += size;
      if (k.startsWith(prefix)) { app += size; keys.push({ key: k.slice(prefix.length), size }); }
    }
  } catch (err) { errorHandler(err); }
  keys.sort((a, b) => b.size - a.size);
  return { app, all, keys };
}

/** Approximate localStorage quota per origin (browsers allow ~5 MB). */
export const STORAGE_LIMIT = 5_000_000;

/** Remove every key belonging to this app (and only this app). */
export function clearAll() {
  for (const k of listKeys()) remove(k);
}

/** The raw {v, data} envelope, or null if missing or unreadable. */
export function readEnvelope(key) {
  let raw;
  try { raw = localStorage.getItem(fullKey(key)); } catch (err) { errorHandler(err); return null; }
  if (raw == null) return null;
  try {
    const env = JSON.parse(raw);
    if (env && typeof env === 'object' && typeof env.v === 'number' && 'data' in env) return env;
  } catch { /* fall through */ }
  console.warn(`[storage] "${key}" is unreadable; ignoring it.`);
  return null;
}

export function writeEnvelope(key, env) {
  if (writesLocked) return false;
  try {
    localStorage.setItem(fullKey(key), JSON.stringify(env));
    return true;
  } catch (err) {
    errorHandler(err);
    return false;
  }
}

/**
 * A namespaced view of storage, e.g. scoped('w/abc') → keys "w/abc/<key>".
 * Widgets get one per instance (ctx.storage) and one per type (ctx.shared).
 */
export function scoped(ns) {
  const k = (key) => `${ns}/${key}`;
  return {
    get: (key, fallback, opts) => read(k(key), fallback, opts),
    set: (key, value, version) => write(k(key), value, version),
    remove: (key) => remove(k(key)),
    clear: () => { for (const key of listKeys()) if (key.startsWith(`${ns}/`)) remove(key); },
  };
}
