import { test, eq } from '../../tests/harness.js';
import { marketOpen, refreshDue, parseQuote, quoteUrl, plausibleKey, OPEN_MINUTES, CLOSED_MINUTES } from '../lib/market.js';

const utc = (s) => new Date(s);

test('market: regular US hours in New York time', () => {
  eq(marketOpen(utc('2026-12-10T15:00:00Z')), true);     // Thu 10:00 EST
  eq(marketOpen(utc('2026-12-10T14:29:00Z')), false);    // 9:29
  eq(marketOpen(utc('2026-12-10T14:30:00Z')), true);     // 9:30
  eq(marketOpen(utc('2026-12-10T20:59:00Z')), true);     // 15:59
  eq(marketOpen(utc('2026-12-10T21:00:00Z')), false);    // 16:00
  eq(marketOpen(utc('2026-12-12T15:00:00Z')), false);    // Saturday
  eq(marketOpen(utc('2026-07-15T13:30:00Z')), true);     // 9:30 EDT (summer time)
  eq(marketOpen(utc('2026-07-15T20:00:00Z')), false);    // 16:00 EDT
});

test('market: when to fetch', () => {
  const now = 10_000_000_000;
  eq(refreshDue({ now, lastFetch: 0, open: false, missing: false }), true);                       // never fetched
  eq(refreshDue({ now, lastFetch: now - 60_000, open: true, missing: true }), true);              // a new stock
  eq(refreshDue({ now, lastFetch: now - (OPEN_MINUTES * 60_000 - 1), open: true, missing: false }), false);
  eq(refreshDue({ now, lastFetch: now - OPEN_MINUTES * 60_000, open: true, missing: false }), true);
  eq(refreshDue({ now, lastFetch: now - 30 * 60_000, open: false, missing: false }), false);        // closed: hourly
  eq(refreshDue({ now, lastFetch: now - CLOSED_MINUTES * 60_000, open: false, missing: false }), true);
});

test('market: Finnhub quotes', () => {
  eq(parseQuote({ c: 231.4, d: 3.3, dp: 1.45, h: 232, l: 228, o: 229, pc: 228.1, t: 1796913000 }), { price: 231.4, prevClose: 228.1, at: 1796913000000 });
  eq(parseQuote({ c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 }), null);              // unknown symbol
  eq(parseQuote({ error: 'Invalid API key.' }), null);
  eq(parseQuote(null), null);
  eq(parseQuote({ c: 5, pc: 0, t: 0 }, 42), { price: 5, prevClose: undefined, at: 42 });
  eq(quoteUrl('BRK.B', 'abc123'), 'https://finnhub.io/api/v1/quote?symbol=BRK.B&token=abc123');
  eq(new URL(quoteUrl('A&B', 'k=1')).searchParams.get('symbol'), 'A&B');                        // encoded, can't inject params
  eq([plausibleKey('c1a2b3c4d5e6f7g8h9i0'), plausibleKey(' c1a2b3c4d5e6f7g8h9i0 '), plausibleKey('short'), plausibleKey('has space inside key'), plausibleKey('')],
    [true, true, false, false, false]);
});
