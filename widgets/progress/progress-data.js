/*
 * Progress widget logic without the DOM (unit-tested in tests/progress.test.js).
 * Periods are identified by a key in local time:
 *   day   '2026-12-10'
 *   week  '2026-12-07'   the Monday the week starts on
 *   month '2026-12'
 *   none  ''             never resets
 */

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** @param {Date} date @param {'day' | 'week' | 'month' | 'none'} period */
export function periodKey(date, period) {
  if (period === 'day') return dayKey(date);
  if (period === 'week') {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
    return dayKey(monday);
  }
  if (period === 'month') return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  return '';
}

/** Parse a key back to the local date its period starts on. */
function startOf(key) {
  const [y, m, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The key of the period just before `key`. */
export function previousKey(key, period) {
  if (!key || period === 'none') return '';
  const s = startOf(key);
  if (period === 'day') return periodKey(new Date(s.getFullYear(), s.getMonth(), s.getDate() - 1), period);
  if (period === 'week') return periodKey(new Date(s.getFullYear(), s.getMonth(), s.getDate() - 7), period);
  return periodKey(new Date(s.getFullYear(), s.getMonth() - 1, 1), period);
}

/**
 * Goals met in a row, counting back from the current period. A period with
 * no record (the app wasn't opened) breaks the streak.
 * @param {{ key: string, value: number, goal: number }[]} past   newest first
 * @param {string} currentKey @param {boolean} currentMet @param {string} period
 */
export function streak(past, currentKey, currentMet, period) {
  if (period === 'none') return 0;
  const byKey = new Map(past.map((p) => [p.key, p]));
  let n = currentMet ? 1 : 0;
  for (let k = previousKey(currentKey, period); ; k = previousKey(k, period)) {
    const p = byKey.get(k);
    if (!p || !(p.value >= p.goal)) break;
    n++;
  }
  return n;
}

/** Human label for a period key ("Today", "Dec 9", "Week of Dec 7", "Nov 2026"). */
export function periodLabel(key, period, now = new Date()) {
  if (!key) return '';
  const s = startOf(key);
  if (period === 'day') {
    if (key === periodKey(now, 'day')) return 'Today';
    if (key === previousKey(periodKey(now, 'day'), 'day')) return 'Yesterday';
    return s.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }
  if (period === 'week') return `Week of ${s.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  return s.toLocaleDateString([], { month: 'short', year: 'numeric' });
}

/** Number shown to people: whole numbers as-is, otherwise up to 2 decimals. */
export const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '–');

/**
 * Ring colour: blends from blue (--chart-1) to green as progress grows, so it
 * turns green gradually instead of switching at 100%. Mixed in OKLCH, which
 * passes through teal instead of a muddy grey.
 * @param {number} value @param {number} goal
 */
export function ringColor(value, goal) {
  const p = goal > 0 ? Math.min(Math.max(value / goal, 0), 1) : 0;
  const green = Math.round(p * 100);
  if (green >= 100) return 'var(--green)';
  if (green <= 0) return 'var(--chart-1)';
  return `color-mix(in oklch, var(--green) ${green}%, var(--chart-1))`;
}
