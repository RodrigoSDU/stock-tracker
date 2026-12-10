/*
 * Shared, clock-aligned timers.
 *
 *   const stop = every('minute', (now) => render(now));
 *
 * - Everyone asking for the same period shares ONE timer.
 * - Ticks land on clock boundaries (every minute at :00 seconds, etc.), so
 *   several clocks never drift apart.
 * - Paused while the page is hidden; when it comes back, every subscriber
 *   runs once immediately to catch up, then the schedule resumes.
 *
 * Inside widgets prefer ctx.every(): it also pauses while the widget is off
 * screen and stops automatically when the widget is removed.
 *
 * Periods: 'second' | 'minute' | 'hour' | a number of milliseconds (≥ 250).
 */

const UNITS = { second: 1000, minute: 60_000, hour: 3_600_000 };

/** @type {Map<number, { fns: Set<(now: Date) => void>, timer: any }>} */
const groups = new Map();

export function periodMs(period) {
  const ms = typeof period === 'number' ? period : UNITS[period];
  if (!Number.isFinite(ms) || ms < 250) throw new Error(`every(): unknown or too short period "${period}"`);
  return ms;
}

/**
 * Call `fn(now)` every `period`. Returns a function that stops it.
 * @param {'second' | 'minute' | 'hour' | number} period
 * @param {(now: Date) => void} fn
 */
export function every(period, fn) {
  const ms = periodMs(period);
  let g = groups.get(ms);
  if (!g) {
    g = { fns: new Set(), timer: 0 };
    groups.set(ms, g);
    schedule(ms, g);
  }
  g.fns.add(fn);
  return () => {
    g.fns.delete(fn);
    if (!g.fns.size) {
      clearTimeout(g.timer);
      groups.delete(ms);
    }
  };
}

function schedule(ms, g) {
  clearTimeout(g.timer);
  if (typeof document !== 'undefined' && document.hidden) return;
  const delay = ms - (Date.now() % ms) + 2; // just after the boundary
  g.timer = setTimeout(() => {
    run(g);
    schedule(ms, g);
  }, delay);
}

function run(g) {
  const now = new Date();
  for (const fn of [...g.fns]) {
    try { fn(now); } catch (err) { console.error('[every]', err); }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    for (const [ms, g] of groups) {
      if (document.hidden) clearTimeout(g.timer);
      else { run(g); schedule(ms, g); }
    }
  });
}
