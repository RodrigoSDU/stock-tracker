/*
 * The watchlist: tickers you follow without owning them.
 *   { id, symbol }   in order added; stays on this device and is in backups.
 * The price service fetches these along with your holdings (only the ticker
 * symbols are sent to Finnhub, as for holdings).
 */

import { collection } from '../../core/data.js';
import { normalizeSymbol } from './portfolio.js';

export const watchlist = collection('watchlist');

/** Keeps the price requests well inside Finnhub's free limit (60 a minute). */
export const MAX_WATCH = 20;

export const watchedSymbols = () => watchlist.all().map((w) => w.symbol);

/**
 * Check a ticker for the watchlist (pure).
 * @returns {{ symbol: string } | { error: string }}
 */
export function checkWatch(input, current) {
  const symbol = normalizeSymbol(input);
  if (!symbol) return { error: 'Enter a US ticker, like AAPL or BRK.B' };
  if (current.includes(symbol)) return { error: `${symbol} is already on the watchlist` };
  if (current.length >= MAX_WATCH) return { error: `The watchlist holds up to ${MAX_WATCH} tickers` };
  return { symbol };
}

/** Add a ticker; returns an error message or ''. */
export function addWatch(input) {
  const r = checkWatch(input, watchedSymbols());
  if ('error' in r) return r.error;
  watchlist.add({ symbol: r.symbol });
  return '';
}

export function removeWatch(symbol) {
  const it = watchlist.all().find((w) => w.symbol === symbol);
  if (it) watchlist.remove(it.id);
}
