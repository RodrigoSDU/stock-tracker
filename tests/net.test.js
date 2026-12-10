import { test, eq, assert } from './harness.js';
import { initStorage } from '../core/storage.js';
import { getJSON, cspAllows, clearNetCache, NetError } from '../core/net.js';

const realFetch = globalThis.fetch;
let calls = 0;

/** Replace fetch with a scripted fake: each call takes the next response. */
function fakeFetch(...responses) {
  calls = 0;
  globalThis.fetch = /** @type {any} */ (async (_url, opts) => {
    const r = responses[Math.min(calls++, responses.length - 1)];
    if (r === 'hang') {
      return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    }
    if (r === 'fail') throw new TypeError('Failed to fetch');
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  });
}
const ok = (body) => ({ status: 200, body });
const restore = () => { globalThis.fetch = realFetch; };

test('net: fetches JSON and caches for cacheFor', async () => {
  initStorage('zz-test-net');
  clearNetCache();
  fakeFetch(ok({ v: 1 }), ok({ v: 2 }));
  const a = await getJSON('https://api.test/a', { cacheFor: 60_000 });
  const b = await getJSON('https://api.test/a', { cacheFor: 60_000 });
  eq([a.data.v, a.fromCache, b.data.v, b.fromCache, calls], [1, false, 1, true, 1]);
  restore();
});

test('net: concurrent requests share one fetch', async () => {
  clearNetCache();
  fakeFetch(ok({ v: 1 }));
  const [a, b] = await Promise.all([getJSON('https://api.test/b'), getJSON('https://api.test/b')]);
  eq([a.data.v, b.data.v, calls], [1, 1, 1]);
  restore();
});

test('net: retries 5xx and network errors, then succeeds', async () => {
  clearNetCache();
  fakeFetch({ status: 503 }, 'fail', ok({ v: 3 }));
  const r = await getJSON('https://api.test/c', { retries: 2, backoff: 1 });
  eq([r.data.v, calls], [3, 3]);
  restore();
});

test('net: does not retry a 404, throws a readable NetError', async () => {
  clearNetCache();
  fakeFetch({ status: 404 });
  try {
    await getJSON('https://api.test/d', { retries: 3, backoff: 1 });
    assert(false, 'should throw');
  } catch (err) {
    assert(err instanceof NetError);
    eq([err.kind, err.status, calls], ['http', 404, 1]);
  }
  restore();
});

test('net: falls back to the last good response when a refresh fails', async () => {
  clearNetCache();
  fakeFetch(ok({ v: 'good' }), { status: 500 });
  await getJSON('https://api.test/e');
  const r = await getJSON('https://api.test/e', { retries: 0 });
  eq([r.data.v, r.stale, r.error?.kind], ['good', true, 'http']);
  restore();
});

test('net: times out', async () => {
  clearNetCache();
  fakeFetch('hang');
  try {
    await getJSON('https://api.test/f', { timeout: 20, retries: 0 });
    assert(false, 'should throw');
  } catch (err) {
    eq(err.kind, 'timeout');
  }
  restore();
});

test('net: persist writes a net/ key (left out of backups)', async () => {
  clearNetCache();
  fakeFetch(ok({ v: 9 }));
  await getJSON('https://api.test/g?x=1&y=2', { persist: true });
  let found = false;
  for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith('zz-test-net:net/')) found = true;
  assert(found, 'no persisted key');
  clearNetCache();
  restore();
});

test('net: CSP source matching', () => {
  const self = 'https://me.github.io';
  const u = (s) => new URL(s);
  assert(cspAllows("'self'", u('https://me.github.io/x'), self));
  assert(!cspAllows("'self'", u('https://api.com/x'), self));
  assert(cspAllows('https://api.com', u('https://api.com/v1?q=1'), self));
  assert(!cspAllows('https://api.com', u('https://evil.com/'), self));
  assert(!cspAllows('https://api.com', u('http://api.com/'), self));
  assert(cspAllows('*.api.com', u('https://eu.api.com/'), self));
  assert(!cspAllows('*.api.com', u('https://api.com/'), self));
  assert(cspAllows('https:', u('https://anything.org/'), self));
  assert(!cspAllows("'none'", u('https://me.github.io/'), self));
});
