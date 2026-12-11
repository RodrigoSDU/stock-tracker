/*
 * The portfolio as it stands now: the buys (lots) plus the latest prices.
 * Widgets and stat sources read snapshot() and re-render on subscribe().
 *
 * Prices are filled in by the price service (live prices, a later step)
 * through setQuotes(); until then every position shows its cost only.
 */

import { lots } from './store.js';
import { positions, totals } from './portfolio.js';

/** @type {Record<string, import('./portfolio.js').Quote>} */
let quotes = {};
const listeners = new Set();

export const getQuotes = () => quotes;

/** Replace (or, with merge, add to) the known prices, and tell everyone. */
export function setQuotes(next, { merge = false } = {}) {
  quotes = merge ? { ...quotes, ...next } : { ...next };
  for (const fn of [...listeners]) fn();
}

/** Positions (biggest first) and totals, from the current buys and prices. */
export function snapshot() {
  const list = positions(lots.all(), quotes);
  return { list, totals: totals(list) };
}

/** Call fn when the buys or the prices change; returns unsubscribe. */
export function subscribe(fn) {
  const off = lots.subscribe(() => fn());
  listeners.add(fn);
  return () => { off(); listeners.delete(fn); };
}

/**
 * Where prices stand, for messages in the widgets (set by prices.js):
 *   state: 'nokey' | 'loading' | 'ok' | 'error'
 *   message: for people (errors), unknown: symbols Finnhub doesn't know, fetchedAt: last success
 * @type {{ state: string, message: string, unknown: string[], fetchedAt: number }}
 */
let status = { state: 'nokey', message: '', unknown: [], fetchedAt: 0 };
export const getStatus = () => status;
export function setStatus(patch) {
  status = { ...status, ...patch };
  for (const fn of [...listeners]) fn();
}

/** Symbols you hold (for the price service). */
export const heldSymbols = () => [...new Set(lots.all().map((l) => l.symbol))].sort();
