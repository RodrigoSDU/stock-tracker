/*
 * Timer logic without the DOM (unit-tested in tests/timer.test.js).
 *
 * The state is timestamps, not ticks, so it stays right while the app is
 * closed or the widget is off screen:
 *   elapsed     ms counted before the current run
 *   startedAt   when the current run started (epoch ms), 0 when paused
 *   running = startedAt > 0
 * Each action returns a props patch.
 */

/** Milliseconds counted so far. */
export const elapsedMs = (p, now = Date.now()) => (p.elapsed || 0) + (p.startedAt ? Math.max(0, now - p.startedAt) : 0);

/** Timer mode: milliseconds left (never below 0). */
export const remainingMs = (p, now = Date.now()) => Math.max(0, p.duration * 1000 - elapsedMs(p, now));

export const isRunning = (p) => !!p.startedAt;

/** Timer mode only: it has run out. */
export const isDone = (p, now = Date.now()) => p.mode === 'timer' && remainingMs(p, now) === 0;

export const start = (p, now = Date.now()) => (isRunning(p) ? {} : { startedAt: now });
export const pause = (p, now = Date.now()) => (isRunning(p) ? { elapsed: elapsedMs(p, now), startedAt: 0 } : {});
export const reset = () => ({ elapsed: 0, startedAt: 0 });
/** Stop at exactly the duration (when a timer runs out). */
export const finish = (p) => ({ elapsed: p.duration * 1000, startedAt: 0 });

/**
 * Add time to a timer. If it had run out, it starts again with just that
 * amount left (and keeps running if it was).
 */
export function addTime(p, seconds, now = Date.now()) {
  if (isDone(p, now)) return { duration: p.duration, elapsed: Math.max(0, p.duration - seconds) * 1000, startedAt: 0 };
  return { duration: p.duration + seconds };
}

/**
 * "4:59", "1:02:03". Timers round up (it shows 0:01 until the very end),
 * stopwatches round down.
 */
export function clock(ms, roundUp = false) {
  const total = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "5 min", "1 h 30 min", "45 s": for labels and screen readers. */
export function spoken(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.round(seconds % 60);
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ') || '0 s';
}
