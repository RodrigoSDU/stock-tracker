/*
 * Portfolio maths (pure, no DOM; unit-tested in app/tests/portfolio.test.js).
 *
 * The data is a list of buys ("lots"), entered by hand:
 *   { id, symbol: 'AAPL', shares: 10, price: 182.5, date: '2026-03-02' | '', note: '', total?: 1825 }
 * `total` is set when the buy was entered as a total amount: it's the exact
 * cost, and `price` is worked out from it (total ÷ shares).
 * Positions are always worked out from the lots, never stored.
 *
 * Money: prices and shares are plain numbers (fractional shares and
 * sub-cent prices exist); every total is rounded to whole cents, so sums
 * of many lots don't drift.
 *
 * Quotes (from the price service, later): { AAPL: { price, prevClose, at } }.
 */

const MAX_SHARES = 1e9;
const MAX_PRICE = 1e7;

/** Dollars → a number rounded to whole cents. */
export const cents = (n) => Math.round(n * 100) / 100;

/**
 * A US ticker, upper-cased: "aapl" → "AAPL", "brk.b" → "BRK.B", "BF-B" → "BF-B".
 * Returns null when it can't be one.
 */
export function normalizeSymbol(input) {
  const s = String(input ?? '').trim().toUpperCase().replace(/^\$/, '');
  return /^[A-Z]{1,5}([.-][A-Z]{1,2})?$/.test(s) ? s : null;
}

/** "1,234.5" / "$12.30" / "0.25" → a number; null if not a valid amount. */
function parseAmount(input, { allowZero }) {
  const s = String(input ?? '').trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) return null;
  return n;
}

/** Share count: more than 0, up to 6 decimals (fractional shares). */
export function parseShares(input) {
  const n = parseAmount(input, { allowZero: false });
  if (n === null || n > MAX_SHARES) return null;
  return Math.round(n * 1e6) / 1e6;
}

/** Buy price per share in dollars: 0 or more (a gift or a grant can cost 0), up to 4 decimals. */
export function parsePrice(input) {
  const n = parseAmount(input, { allowZero: true });
  if (n === null || n > MAX_PRICE) return null;
  return Math.round(n * 1e4) / 1e4;
}

const MAX_TOTAL = 1e11;

/** Total paid in dollars: 0 or more, rounded to cents. */
export function parseTotal(input) {
  const n = parseAmount(input, { allowZero: true });
  if (n === null || n > MAX_TOTAL) return null;
  return cents(n);
}

/** What a buy cost: the total entered, or shares × price. */
export const lotCost = (l) => (Number.isFinite(l.total) ? l.total : l.shares * l.price);

/**
 * Check a buy from the form. Returns { lot } or { errors: { field: message } }.
 * @param {{ symbol?: any, shares?: any, price?: any, date?: any, note?: any, mode?: string }} input
 *   mode 'total': `price` holds the total paid for all the shares
 * @param {string} [today]  'YYYY-MM-DD', to refuse buys in the future
 */
export function validateLot(input, today) {
  const errors = {};
  const symbol = normalizeSymbol(input.symbol);
  if (!symbol) errors.symbol = 'Enter a US ticker, like AAPL or BRK.B';
  const shares = parseShares(input.shares);
  if (shares === null) errors.shares = 'Enter a number of shares above 0';
  const byTotal = input.mode === 'total';
  const total = byTotal ? parseTotal(input.price) : null;
  let price = byTotal ? null : parsePrice(input.price);
  if (byTotal && total === null) errors.price = 'Enter the total you paid';
  else if (!byTotal && price === null) errors.price = 'Enter the price you paid per share';
  if (byTotal && total !== null && shares) price = Math.round((total / shares) * 1e6) / 1e6;
  const date = String(input.date ?? '').trim();
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Use a date like 2026-03-02';
  else if (date && today && date > today) errors.date = 'The buy date can’t be in the future';
  if (Object.keys(errors).length) return { errors };
  return { lot: { symbol, shares, price, date, note: String(input.note ?? '').trim().slice(0, 200), total: byTotal ? total : null } };
}

/**
 * @typedef {{ price: number, prevClose?: number, at?: number }} Quote
 * @typedef {{
 *   symbol: string, shares: number, cost: number, avgCost: number, lots: any[],
 *   price: number | null, value: number | null, gain: number | null, gainPct: number | null,
 *   dayChange: number | null, dayPct: number | null, quoteAt: number | null,
 * }} Position
 */

/**
 * One position per symbol, biggest first (by value when priced, else by cost).
 * @param {readonly any[]} lots
 * @param {Record<string, Quote>} [quotes]
 * @returns {Position[]}
 */
export function positions(lots, quotes = {}) {
  /** @type {Map<string, any[]>} */
  const bySymbol = new Map();
  for (const lot of lots) {
    if (!lot?.symbol || !(lot.shares > 0)) continue;
    if (!bySymbol.has(lot.symbol)) bySymbol.set(lot.symbol, []);
    bySymbol.get(lot.symbol).push(lot);
  }
  const out = [...bySymbol].map(([symbol, list]) => {
    const shares = Math.round(list.reduce((s, l) => s + l.shares, 0) * 1e6) / 1e6;
    const cost = cents(list.reduce((s, l) => s + lotCost(l), 0));
    const q = quotes[symbol];
    const price = q && Number.isFinite(q.price) && q.price > 0 ? q.price : null;
    const value = price === null ? null : cents(shares * price);
    const gain = value === null ? null : cents(value - cost);
    const prev = q && Number.isFinite(q.prevClose) && q.prevClose > 0 ? q.prevClose : null;
    const dayChange = price === null || prev === null ? null : cents(shares * (price - prev));
    return {
      symbol, shares, cost,
      avgCost: shares ? cost / shares : 0,
      lots: [...list].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')),   // oldest first, undated last
      price, value, gain,
      gainPct: gain === null || !cost ? null : gain / cost,
      dayChange,
      dayPct: dayChange === null ? null : (price - prev) / prev,
      quoteAt: q?.at ?? null,
    };
  });
  return out.sort((a, b) => (b.value ?? b.cost) - (a.value ?? a.cost) || a.symbol.localeCompare(b.symbol));
}

/**
 * Portfolio totals. Value and gains only count priced positions; `priced`
 * says how many had a price, so the UI can say "3 of 4 priced".
 * @param {Position[]} list
 */
export function totals(list) {
  const priced = list.filter((p) => p.value !== null);
  const cost = cents(list.reduce((s, p) => s + p.cost, 0));
  const pricedCost = cents(priced.reduce((s, p) => s + p.cost, 0));
  const value = priced.length ? cents(priced.reduce((s, p) => s + p.value, 0)) : null;
  const gain = value === null ? null : cents(value - pricedCost);
  const withDay = priced.filter((p) => p.dayChange !== null);
  const dayChange = withDay.length ? cents(withDay.reduce((s, p) => s + p.dayChange, 0)) : null;
  const dayBase = withDay.reduce((s, p) => s + (p.value - p.dayChange), 0);
  return {
    positions: list.length, priced: priced.length,
    cost, value, gain,
    gainPct: gain === null || !pricedCost ? null : gain / pricedCost,
    dayChange,
    dayPct: dayChange === null || !dayBase ? null : dayChange / dayBase,
  };
}

/* ── Formatting ───────────────────────────────────────────────────────── */

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdWhole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usdCompact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });

/**
 * "$1,234.56"; `signed` adds "+" to gains; `compact` gives "$1.2M" for big
 * numbers; `whole` drops the cents ("$1,235", for small print).
 */
export function money(n, { signed = false, compact = false, whole = false } = {}) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const text = (compact && Math.abs(n) >= 100_000 ? usdCompact : whole ? usdWhole : usd).format(Math.abs(n));
  return `${n < 0 ? '−' : signed && n > 0 ? '+' : ''}${text}`;
}

/** Price per share: at least 2 decimals, up to 4 for cheap stocks ("$0.0125"). */
export function sharePrice(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 });
}

/** "+3.21%", "−0.50%". */
export function percent(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const text = Math.abs(n * 100).toFixed(2);
  return `${n < 0 && text !== '0.00' ? '−' : n > 0 && text !== '0.00' ? '+' : ''}${text}%`;
}

/** "10", "2.5", "0.123456". */
export const shareCount = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 6 });

/** 'up' | 'down' | 'flat' for colouring a change (amounts are already rounded to cents). */
export const direction = (n) => (n === null || n === undefined || !Number.isFinite(n) || n === 0 ? 'flat' : n > 0 ? 'up' : 'down');

/* ── Allocation ───────────────────────────────────────────────────────── */

/**
 * Parts of the portfolio for a donut. By value when asked and every stock
 * has a price, by cost otherwise (mixing the two would mislead).
 * Parts follow `order` (symbols in the order they were first added), so
 * each stock keeps its colour as sizes change.
 * @param {Position[]} list
 * @param {readonly string[]} order  symbols, first-added first (duplicates fine)
 * @param {'value' | 'cost'} [want]
 */
export function allocation(list, order, want = 'value') {
  const basis = want === 'value' && list.length && list.every((p) => p.value !== null) ? 'value' : 'cost';
  const rank = new Map();
  for (const s of order) if (!rank.has(s)) rank.set(s, rank.size);
  const parts = list
    .map((p) => ({ label: p.symbol, value: basis === 'value' ? p.value : p.cost }))
    .filter((p) => p.value > 0)
    .sort((a, b) => (rank.get(a.label) ?? Infinity) - (rank.get(b.label) ?? Infinity) || a.label.localeCompare(b.label));
  return { basis, parts, total: cents(parts.reduce((s, p) => s + p.value, 0)) };
}
