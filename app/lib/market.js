/*
 * Market-hours and quote helpers (pure, no DOM; unit-tested in app/tests/market.test.js).
 */

/** Regular US trading hours, New York time: Monday–Friday 9:30–16:00. Holidays aren't known. */
export function marketOpen(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false;
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return minutes >= 9 * 60 + 30 && minutes < 16 * 60;
}

/** Minutes between refreshes: often while the market is open, rarely when it's closed. */
export const OPEN_MINUTES = 5;
export const CLOSED_MINUTES = 60;

/**
 * Should prices be fetched now?
 * @param {{ now: number, lastFetch: number, open: boolean, missing: boolean }} s
 *   missing: a held stock has no price yet (just added)
 */
export function refreshDue({ now, lastFetch, open, missing }) {
  if (missing || !lastFetch) return true;
  return now - lastFetch >= (open ? OPEN_MINUTES : CLOSED_MINUTES) * 60_000;
}

/**
 * Turn a Finnhub /quote answer into a Quote, or null if Finnhub doesn't know
 * the symbol (it answers with zeros then).
 *   { c: current, pc: previous close, t: time of the price (s), d, dp, h, l, o }
 * @returns {{ price: number, prevClose: number | undefined, at: number } | null}
 */
export function parseQuote(json, fetchedAt = Date.now()) {
  if (!json || typeof json !== 'object') return null;
  const price = Number(json.c);
  if (!Number.isFinite(price) || price <= 0) return null;
  const prev = Number(json.pc);
  const t = Number(json.t);
  return {
    price,
    prevClose: Number.isFinite(prev) && prev > 0 ? prev : undefined,
    at: Number.isFinite(t) && t > 0 ? t * 1000 : fetchedAt,
  };
}

/** The quote URL for one symbol. The key goes only to finnhub.io. */
export function quoteUrl(symbol, key) {
  const u = new URL('https://finnhub.io/api/v1/quote');
  u.searchParams.set('symbol', symbol);
  u.searchParams.set('token', key);
  return u.href;
}

/** A Finnhub key looks like 20 letters and digits; reject obvious paste mistakes. */
export const plausibleKey = (key) => /^[A-Za-z0-9_-]{10,64}$/.test(String(key ?? '').trim());
