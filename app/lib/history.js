/*
 * Value history maths (pure, no DOM; unit-tested in app/tests/history.test.js).
 *
 * The app can't look up past prices (Finnhub's free plan has no price
 * history), so it builds its own: one snapshot per trading day, taken while
 * the app is open and every stock has a price.
 *   { id: '2026-12-10', value: 12345.67, cost: 10000 }
 * The day is the New York date of the prices, so a weekend visit updates
 * Friday's point instead of adding a flat Saturday one.
 */

const NY_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** 'YYYY-MM-DD' in New York for a time in ms. */
export const tradingDay = (ms) => NY_DAY.format(new Date(ms));

/**
 * Today's snapshot, or null when it can't be taken honestly
 * (no stocks, or some stocks have no price yet).
 * @param {{ positions: number, priced: number, value: number | null, cost: number }} totals
 * @param {{ quoteAt: number | null }[]} list
 */
export function snapshotFor(totals, list) {
  if (!totals.positions || totals.priced < totals.positions || totals.value === null) return null;
  const at = Math.max(...list.map((p) => p.quoteAt || 0));
  if (!at) return null;
  return { id: tradingDay(at), value: totals.value, cost: totals.cost };
}

/** Is a stored point a valid snapshot? (Storage can hold anything.) */
export const validPoint = (p) => !!p && /^\d{4}-\d{2}-\d{2}$/.test(p.id) && Number.isFinite(p.value) && Number.isFinite(p.cost);

/** The chart's ranges. */
export const RANGES = [
  { value: '1m', label: '1M', months: 1 },
  { value: '3m', label: '3M', months: 3 },
  { value: '1y', label: '1Y', months: 12 },
  { value: 'all', label: 'All', months: 0 },
];

/** First day ('YYYY-MM-DD') of a range ending on `today`; '' for all. */
export function rangeStart(range, today) {
  const months = RANGES.find((r) => r.value === range)?.months ?? 0;
  if (!months) return '';
  const [y, m, d] = today.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1 - months, d));
  if (start.getUTCDate() !== d) start.setUTCDate(0);   // 31 Mar − 1 month → 28/29 Feb, not 3 Mar
  return start.toISOString().slice(0, 10);
}

/** Valid points in a range, oldest first. */
export function pointsIn(points, range, today) {
  const from = rangeStart(range, today);
  return points.filter((p) => validPoint(p) && p.id >= from && p.id <= today).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Change over a run of points. The value change includes money you added
 * (new buys); the gain change leaves it out, so it's what the market did.
 * @param {{ value: number, cost: number }[]} pts  oldest first
 */
export function periodChange(pts) {
  if (pts.length < 2) return null;
  const a = pts[0], b = pts.at(-1);
  const round = (n) => Math.round(n * 100) / 100;
  return {
    value: round(b.value - a.value),
    added: round(b.cost - a.cost),
    gain: round((b.value - b.cost) - (a.value - a.cost)),
  };
}

/** '2026-12-10' → 'Dec 10, 2026' (the date is a day, not a moment: no time zone shift). */
export function dayLabel(id, { year = true } = {}) {
  const [y, m, d] = id.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
}
