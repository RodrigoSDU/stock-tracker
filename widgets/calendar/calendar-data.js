/*
 * Mini calendar logic without the DOM (unit-tested in tests/calendar.test.js).
 * Days are local 'YYYY-MM-DD' keys; months are 0-based like Date.
 */

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

/**
 * First day of the week: 1 = Monday, 0 = Sunday. 'auto' asks the browser for
 * the region's convention (Intl weekInfo) and falls back to Monday.
 * @param {'auto' | 'mon' | 'sun'} pref
 */
export function weekStart(pref, locale = globalThis.navigator?.language) {
  if (pref === 'mon') return 1;
  if (pref === 'sun') return 0;
  try {
    const loc = /** @type {any} */ (new Intl.Locale(locale || 'en'));
    const info = typeof loc.getWeekInfo === 'function' ? loc.getWeekInfo() : loc.weekInfo;
    if (info?.firstDay) return info.firstDay % 7;   // Intl: 1 = Monday … 7 = Sunday
  } catch { /* old browser */ }
  return 1;
}

/**
 * Weekday names in display order, e.g. ['M', 'T', …] ('narrow') or ['Mon', …] ('short').
 * @param {number} start @param {'narrow' | 'short' | 'long'} [style] @param {string} [locale]
 */
export function weekdayNames(start, style = 'narrow', locale = undefined) {
  // 4 Jan 2026 is a Sunday: add the weekday number to it.
  return Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + ((start + i) % 7)).toLocaleDateString(locale, { weekday: style }));
}

/**
 * The cells of a month view: whole weeks covering the month.
 * @returns {{ key: string, day: number, inMonth: boolean }[]}
 */
export function monthGrid(year, month, start) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() - start + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(year, month, 1 - lead + i);
    return { key: dayKey(d), day: d.getDate(), inMonth: d.getMonth() === month };
  });
}

/** The 7 days of the week containing `date`. */
export function weekOf(date, start) {
  const back = (date.getDay() - start + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - back + i);
    return { key: dayKey(d), day: d.getDate(), inMonth: true };
  });
}

/** Move a { year, month } by n months. */
export function shiftMonth({ year, month }, n) {
  const d = new Date(year, month + n, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/* ── Sources: apps can put events on the calendar ───────────────────────── */

/**
 * @typedef {{ date: string, title: string }} CalendarEvent
 * @typedef {{ label?: string, events: (from: string, to: string) => CalendarEvent[], subscribe?: (onChange: () => void) => (() => void) }} CalendarSource
 */

/** @type {Map<string, CalendarSource>} */
const sources = new Map();

/**
 * Show app data on calendars: dots on days with events, and the list in the
 * full-screen view. Call it in app.config.js setup().
 *   registerCalendarSource('tasks', {
 *     label: 'Tasks',
 *     events: (from, to) => tasks.filter((t) => t.due >= from && t.due <= to).map((t) => ({ date: t.due, title: t.title })),
 *     subscribe: (fn) => tasks.subscribe(fn),
 *   });
 * @param {string} key @param {CalendarSource} source
 */
export function registerCalendarSource(key, source) {
  if (typeof key !== 'string' || !key || typeof source?.events !== 'function') {
    throw new Error('registerCalendarSource(key, { label, events(from, to), subscribe? })');
  }
  sources.set(key, { ...source, label: source.label || key });
}
export const listCalendarSources = () => [...sources];

/**
 * Events between two day keys (inclusive) from the given sources, grouped by day.
 * A source that throws is skipped, so one bug doesn't blank the calendar.
 * @returns {Map<string, (CalendarEvent & { source: string })[]>}
 */
export function eventsByDay(from, to, keys = [...sources.keys()]) {
  const out = new Map();
  for (const key of keys) {
    const src = sources.get(key);
    if (!src) continue;
    let list = [];
    try { list = src.events(from, to) || []; } catch (err) { console.error(`[calendar] source "${key}"`, err); }
    for (const e of list) {
      if (!e || typeof e.date !== 'string' || e.date < from || e.date > to) continue;
      if (!out.has(e.date)) out.set(e.date, []);
      out.get(e.date).push({ date: e.date, title: String(e.title ?? ''), source: key });
    }
  }
  return out;
}
