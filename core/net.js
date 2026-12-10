/*
 * Network helper for widgets that load data from an API.
 *
 *   import { getJSON } from '../../core/net.js';
 *   const { data, stale } = await getJSON(url, { cacheFor: 60_000, persist: true });
 *
 * - Checks the page's Content-Security-Policy first: a site that isn't listed
 *   in connect-src fails with a clear message instead of a vague network error.
 * - Same request already in flight? Callers share it.
 * - cacheFor: reuse a response for this many ms. persist: also keep it in
 *   storage, so it survives reloads and can be shown offline.
 * - On failure, falls back to the last cached response (stale: true) if there is one.
 * - Retries network errors, timeouts, 429 and 5xx with backoff; not other 4xx.
 * - Never sends cookies or a referrer.
 *
 * Errors are NetError with .kind: 'blocked' | 'offline' | 'network' | 'timeout' | 'http' | 'parse'
 * (.status for 'http'). Show `err.message` to the user; it's written for people.
 *
 * Persisted responses live under "<id>:net/…", count towards the ~5 MB quota,
 * and are left out of backups. Keep them small (≤ 250 KB each is enforced).
 */

import { read, write, listKeys, remove } from './storage.js';

export class NetError extends Error {
  /** @param {'blocked'|'offline'|'network'|'timeout'|'http'|'parse'} kind */
  constructor(kind, message, { status = 0, url = '' } = {}) {
    super(message);
    this.name = 'NetError';
    this.kind = kind;
    this.status = status;
    this.url = url;
  }
}

const MAX_PERSIST_CHARS = 250_000;
/** @type {Map<string, { data: any, at: number }>} */
const memory = new Map();
/** @type {Map<string, Promise<any>>} */
const inflight = new Map();

/** Short stable key for a URL (FNV-1a), safe for storage key names. */
function hashKey(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `net/${(h >>> 0).toString(36)}`;
}

function readPersisted(url) {
  const entry = read(hashKey(url), null);
  return entry && entry.url === url && typeof entry.at === 'number' ? entry : null;
}

function writePersisted(url, entry) {
  const json = JSON.stringify(entry.data);
  if (json.length > MAX_PERSIST_CHARS) {
    console.warn(`[net] response too large to persist (${json.length} chars): ${url}`);
    return;
  }
  write(hashKey(url), { url, at: entry.at, data: entry.data });
}

/* ── Content-Security-Policy check ─────────────────────────────────────── */

function cspSources() {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  if (!meta) return null;
  const directives = Object.fromEntries((meta.getAttribute('content') || '').split(';')
    .map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k.toLowerCase(), v]));
  return directives['connect-src'] || directives['default-src'] || null;
}

/** Does a CSP source expression (e.g. 'self', https:, https://*.example.com) allow this URL? */
export function cspAllows(source, url, selfOrigin) {
  const s = source.toLowerCase();
  if (s === "'self'") return url.origin === selfOrigin;
  if (s === '*') return true;
  if (s === "'none'") return false;
  if (/^[a-z][a-z0-9+.-]*:$/.test(s)) return url.protocol === s;
  const m = s.match(/^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:]+)(?::(\d+|\*))?/);
  if (!m) return false;
  const [, scheme, wildcard, host, port] = m;
  if (scheme && `${scheme}:` !== url.protocol) return false;
  if (!scheme && url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (port && port !== '*' && port !== (url.port || (url.protocol === 'https:' ? '443' : '80'))) return false;
  return wildcard ? url.hostname.endsWith(`.${host}`) : url.hostname === host;
}

function checkCSP(url) {
  const sources = cspSources();
  if (!sources) return;
  const u = new URL(url, location.href);
  if (sources.some((s) => cspAllows(s, u, location.origin))) return;
  throw new NetError('blocked',
    `Blocked by the app's security policy. Add ${u.origin} to connect-src in index.html.`, { url });
}

/* ── Fetching ──────────────────────────────────────────────────────────── */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOnce(url, { timeout, headers }) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new NetError('offline', 'You’re offline.', { url });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let res;
  try {
    res = await fetch(url, { headers, signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (err) {
    if (controller.signal.aborted) throw new NetError('timeout', 'The server took too long to answer.', { url });
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new NetError(offline ? 'offline' : 'network', offline ? 'You’re offline.' : 'Couldn’t reach the server.', { url });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const msg = res.status === 429 ? 'Too many requests. Try again in a minute.'
      : res.status === 401 || res.status === 403 ? 'Access denied. Check the API key.'
      : res.status === 404 ? 'Not found.'
      : `The server answered with an error (${res.status}).`;
    throw new NetError('http', msg, { status: res.status, url });
  }
  try {
    return await res.json();
  } catch {
    throw new NetError('parse', 'The server sent something that isn’t valid JSON.', { url });
  }
}

const retryable = (err) => err.kind === 'network' || err.kind === 'timeout' ||
  (err.kind === 'http' && (err.status === 429 || err.status >= 500));

async function fetchWithRetry(url, opts) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchOnce(url, opts);
    } catch (err) {
      if (attempt >= opts.retries || !retryable(err)) throw err;
      await sleep(opts.backoff * 2 ** attempt * (0.75 + Math.random() * 0.5));
    }
  }
}

/**
 * Fetch JSON with caching, retries and a stale fallback.
 * @param {string} url
 * @param {{ cacheFor?: number, persist?: boolean, timeout?: number, retries?: number, backoff?: number,
 *   headers?: Record<string, string>, fallbackToStale?: boolean }} [opts]
 * @returns {Promise<{ data: any, fromCache: boolean, stale: boolean, fetchedAt: number, error?: NetError }>}
 */
export async function getJSON(url, {
  cacheFor = 0, persist = false, timeout = 10_000, retries = 2, backoff = 600, headers, fallbackToStale = true,
} = {}) {
  const key = String(url);
  const cached = memory.get(key) ?? (persist ? readPersisted(key) : null);
  if (cached && Date.now() - cached.at < cacheFor) {
    return { data: cached.data, fromCache: true, stale: false, fetchedAt: cached.at };
  }
  checkCSP(key);
  if (inflight.has(key)) return inflight.get(key);

  const p = (async () => {
    try {
      const data = await fetchWithRetry(key, { timeout, retries, backoff, headers });
      const entry = { data, at: Date.now() };
      memory.set(key, entry);
      if (persist) writePersisted(key, entry);
      return { data, fromCache: false, stale: false, fetchedAt: entry.at };
    } catch (err) {
      if (fallbackToStale && cached) {
        return { data: cached.data, fromCache: true, stale: true, fetchedAt: cached.at, error: err };
      }
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

/** Forget cached responses (memory and storage). */
export function clearNetCache() {
  memory.clear();
  for (const k of listKeys()) if (k.startsWith('net/')) remove(k);
}
