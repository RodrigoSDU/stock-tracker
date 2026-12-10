/*
 * Countdown logic without the DOM (unit-tested in tests/countdown.test.js).
 * Dates are local: date 'YYYY-MM-DD', time 'HH:MM' or '' for all day.
 */

const DAY = 86_400_000;

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s) => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();   // m: 0-based
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Local date for a year, keeping the month and clamping the day (Feb 29 → Feb 28). */
function inYear(y, m, d, hh, mm) {
  return new Date(y, m, Math.min(d, daysIn(y, m)), hh, mm);
}

/**
 * The moment counted to. With `yearly`, the next time it comes round:
 * an all-day date stays "today" for the whole day, then moves on.
 * @returns {Date | null}
 */
export function targetDate(date, time, yearly, now = new Date()) {
  if (!isDate(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = isTime(time) ? time.split(':').map(Number) : [0, 0];
  let t = inYear(y, m - 1, d, hh, mm);
  if (!yearly) return t;
  t = inYear(now.getFullYear(), m - 1, d, hh, mm);
  const passed = isTime(time) ? t < now : startOfDay(t) < startOfDay(now);
  return passed ? inYear(now.getFullYear() + 1, m - 1, d, hh, mm) : t;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pad = (n) => String(n).padStart(2, '0');

/**
 * What to show.
 * value/unit: the big figure ("12" + "days", "5 h 20 min", "Today").
 * state: 'future' | 'now' | 'past'.  tick: how often it needs redrawing.
 * @returns {{ value: string, unit: string, state: 'future' | 'now' | 'past', tick: 'second' | 'minute', spoken: string } | null}
 */
export function describe(date, time, yearly, now = new Date()) {
  const t = targetDate(date, time, yearly, now);
  if (!t) return null;

  // All day: whole calendar days (Math.round absorbs daylight-saving hours).
  if (!isTime(time)) {
    const days = Math.round((startOfDay(t).getTime() - startOfDay(now).getTime()) / DAY);
    if (days === 0) return { value: 'Today', unit: '', state: 'now', tick: 'minute', spoken: 'Today' };
    if (days === 1) return { value: 'Tomorrow', unit: '', state: 'future', tick: 'minute', spoken: 'Tomorrow' };
    if (days === -1) return { value: 'Yesterday', unit: '', state: 'past', tick: 'minute', spoken: 'Yesterday' };
    const n = Math.abs(days);
    return days > 0
      ? { value: String(n), unit: n === 1 ? 'day' : 'days', state: 'future', tick: 'minute', spoken: `${plural(n, 'day')} to go` }
      : { value: String(n), unit: n === 1 ? 'day ago' : 'days ago', state: 'past', tick: 'minute', spoken: `${plural(n, 'day')} ago` };
  }

  const ms = t.getTime() - now.getTime();
  const abs = Math.abs(ms);
  if (ms <= 0 && abs < 60_000) return { value: 'Now', unit: '', state: 'now', tick: 'second', spoken: 'Now' };

  const d = Math.floor(abs / DAY);
  const h = Math.floor((abs % DAY) / 3_600_000);
  const m = Math.floor((abs % 3_600_000) / 60_000);
  const s = Math.floor((abs % 60_000) / 1000);

  if (ms < 0) {
    const ago = d >= 1 ? plural(d, 'day') : h >= 1 ? plural(h, 'hour') : plural(m, 'minute');
    const [value, ...rest] = ago.split(' ');
    return { value, unit: `${rest.join(' ')} ago`, state: 'past', tick: 'minute', spoken: `${ago} ago` };
  }
  if (d >= 2) return { value: String(d), unit: 'days', state: 'future', tick: 'minute', spoken: `${d} days to go` };
  if (d === 1) return { value: `1 d ${h} h`, unit: '', state: 'future', tick: 'minute', spoken: `1 day ${plural(h, 'hour')} to go` };
  if (h >= 1) return { value: `${h} h ${m} min`, unit: '', state: 'future', tick: 'minute', spoken: `${plural(h, 'hour')} ${plural(m, 'minute')} to go` };
  // Last hour: minutes and seconds, redrawn every second.
  return { value: `${m}:${pad(s)}`, unit: '', state: 'future', tick: 'second', spoken: `${plural(m, 'minute')} ${plural(s, 'second')} to go` };
}

/** A date `days` from now as 'YYYY-MM-DD' (for defaults). */
export function dateIn(days, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
