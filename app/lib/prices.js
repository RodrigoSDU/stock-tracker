/*
 * Live prices from Finnhub (https://finnhub.io), with the user's own free key.
 *
 * Safety:
 * - The key is an app setting marked secret: stored on this device only,
 *   never in backups, never in this repository. It is sent only to
 *   finnhub.io, in the quote URL (Finnhub's way; its CORS rules don't
 *   allow the header alternative), with no cookies and no referrer.
 * - Only ticker symbols are sent (holdings and watchlist). Share counts and
 *   prices never leave the device.
 * - finnhub.io is the only outside address the app may talk to (connect-src
 *   in index.html).
 *
 * Schedule: checked every minute while the page is visible (core/time.js
 * pauses while hidden); fetches every 5 minutes while the US market is open,
 * hourly while it's closed, and right away for a newly added stock or a new
 * key. The header's refresh button forces a fetch.
 *
 * The last prices are kept in app storage, so they show (with their time)
 * after a reload or offline.
 */

import { prefs } from '../../core/state.js';
import { scoped } from '../../core/storage.js';
import { every } from '../../core/time.js';
import { getJSON } from '../../core/net.js';
import { setQuotes, getQuotes, setStatus, getStatus, heldSymbols, subscribe } from './live.js';
import { marketOpen, refreshDue, parseQuote, quoteUrl } from './market.js';
import { watchlist, watchedSymbols } from './watchlist.js';

/** Every ticker that needs a price: holdings, then the watchlist. */
export const wantedSymbols = () => [...new Set([...heldSymbols(), ...watchedSymbols()])];

export const KEY_SETTING = 'finnhubKey';
const CONCURRENCY = 3;

const store = scoped('app');
const keyOf = () => String(prefs.get().app?.[KEY_SETTING] ?? '').trim();

let running = null;   // the fetch in progress (one at a time)
let lastAttempt = 0;  // when prices were last fetched (or tried)

/**
 * Fetch one quote. Throws NetError (with a message for people) on failure.
 * @param {string} symbol @param {string} key
 */
export async function fetchQuote(symbol, key) {
  const { data, fetchedAt } = await getJSON(quoteUrl(symbol, key), { retries: 1, timeout: 8000, fallbackToStale: false });
  if (data && typeof data.error === 'string') throw Object.assign(new Error(data.error), { kind: 'api' });
  return parseQuote(data, fetchedAt);
}

/** Error text for the widgets. */
function describe(err) {
  if (err?.status === 401 || /invalid api key/i.test(err?.message || '')) return 'Finnhub didn’t accept the key. Check it in Settings.';
  if (err?.status === 403) return 'This key can’t get these prices (Finnhub’s free plan covers US stocks).';
  if (err?.status === 429) return 'Too many price requests for now. Trying again in a few minutes.';
  if (err?.kind === 'offline') return 'You’re offline: showing the last prices.';
  return 'Couldn’t get prices right now. Trying again in a few minutes.';
}

/**
 * Fetch prices for every held stock (or only the missing ones).
 * @param {{ force?: boolean, onlyMissing?: boolean }} [opts]
 */
export function refreshPrices({ force = false, onlyMissing = false } = {}) {
  if (running) return running;
  const key = keyOf();
  const held = wantedSymbols();
  if (!key) { setStatus({ state: 'nokey', message: '' }); return Promise.resolve(); }
  if (!held.length) return Promise.resolve();
  const have = getQuotes();
  const symbols = onlyMissing && !force ? held.filter((s) => !have[s]) : held;
  if (!symbols.length) return Promise.resolve();

  running = (async () => {
    setStatus({ state: 'loading', message: '' });
    const got = {};
    const unknown = [];
    let failure = null;
    const queue = [...symbols];
    const worker = async () => {
      while (queue.length && !failure) {
        const sym = queue.shift();
        try {
          const q = await fetchQuote(sym, key);
          if (q) got[sym] = q; else unknown.push(sym);
        } catch (err) {
          failure = err;   // stop: a bad key or the rate limit affects every request
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, symbols.length) }, worker));

    const now = Date.now();
    if (Object.keys(got).length) {
      // Keep only stocks still held or watched; add what came in.
      const kept = Object.fromEntries(Object.entries({ ...getQuotes(), ...got }).filter(([s]) => held.includes(s)));
      setQuotes(kept);
      store.set('quotes', { quotes: kept, fetchedAt: now });
    }
    const prevUnknown = getStatus().unknown.filter((s) => held.includes(s) && !got[s] && !symbols.includes(s));
    if (failure) setStatus({ state: 'error', message: describe(failure), unknown: [...prevUnknown, ...unknown] });
    else setStatus({ state: 'ok', message: '', unknown: [...prevUnknown, ...unknown], fetchedAt: now });
    lastAttempt = now;
  })().finally(() => { running = null; });
  return running;
}

/** Start the price service (once, from app setup). */
export function startPrices() {
  // Last known prices first, so values show at once (and offline).
  const saved = store.get('quotes', null);
  if (saved?.quotes && typeof saved.quotes === 'object') {
    setQuotes(saved.quotes);
    setStatus({ fetchedAt: saved.fetchedAt || 0 });
    lastAttempt = saved.fetchedAt || 0;
  }
  setStatus({ state: keyOf() ? 'ok' : 'nokey' });

  const tick = () => {
    if (!keyOf()) return;
    const held = wantedSymbols();
    const have = getQuotes();
    const unknown = getStatus().unknown;
    const missing = held.some((s) => !have[s] && !unknown.includes(s));
    const due = refreshDue({ now: Date.now(), lastFetch: lastAttempt, open: marketOpen(), missing: false });
    if (due) refreshPrices();
    else if (missing && getStatus().state !== 'error') refreshPrices({ onlyMissing: true });   // just added: only the new stock
  };

  // A new or changed key: fetch now. Removed: stop (the last prices stay).
  let lastKey = keyOf();
  prefs.subscribe(() => {
    const k = keyOf();
    if (k === lastKey) return;
    lastKey = k;
    if (k) { setStatus({ unknown: [] }); refreshPrices({ force: true }); } else setStatus({ state: 'nokey', message: '' });
  });

  // A stock added (or removed), here or on the watchlist: fetch what's missing soon.
  let lastHeld = wantedSymbols().join();
  const onChange = () => {
    const now = wantedSymbols().join();
    if (now === lastHeld) return;
    lastHeld = now;
    queueMicrotask(tick);
  };
  subscribe(onChange);
  watchlist.subscribe(onChange);

  every('minute', tick);
  setTimeout(tick, 300);   // shortly after startup
}
