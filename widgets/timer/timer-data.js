/*
 * Timer logic without the DOM (unit-tested in tests/timer.test.js).
 *
 * The state is timestamps, not ticks, so it stays right while the app is
 * closed or the widget is off screen:
 *   elapsed     ms counted before the current run
 *   startedAt   when the current run started (epoch ms), 0 when paused
 *   running = startedAt > 0
 * Each action returns a props patch.
 *
 * Pomodoro mode cycles focus → short break → … → long break, using
 *   phase       'focus' | 'short' | 'long'
 *   round       which focus round of the cycle (1 … longEvery)
 *   focusMin, shortMin, longMin, longEvery, autoNext   (settings)
 * The phase's length replaces `duration`, which keeps the plain timer's own.
 */

/** Seconds the current run lasts: the timer's duration, or the Pomodoro phase's length. */
export function durationSec(p) {
  if (p.mode !== 'pomodoro') return p.duration;
  const min = p.phase === 'short' ? p.shortMin : p.phase === 'long' ? p.longMin : p.focusMin;
  return Math.max(1, Math.round((Number(min) || 1) * 60));
}

/** Milliseconds counted so far. */
export const elapsedMs = (p, now = Date.now()) => (p.elapsed || 0) + (p.startedAt ? Math.max(0, now - p.startedAt) : 0);

/** Timer mode: milliseconds left (never below 0). */
export const remainingMs = (p, now = Date.now()) => Math.max(0, durationSec(p) * 1000 - elapsedMs(p, now));

export const isRunning = (p) => !!p.startedAt;

/** Counts down (timer and Pomodoro) rather than up (stopwatch). */
export const countsDown = (p) => p.mode !== 'stopwatch';

/** Timer and Pomodoro: it has run out. */
export const isDone = (p, now = Date.now()) => countsDown(p) && remainingMs(p, now) === 0;

export const start = (p, now = Date.now()) => (isRunning(p) ? {} : { startedAt: now });
export const pause = (p, now = Date.now()) => (isRunning(p) ? { elapsed: elapsedMs(p, now), startedAt: 0 } : {});
export const reset = () => ({ elapsed: 0, startedAt: 0 });
/** Stop at exactly the duration (when a timer runs out). */
export const finish = (p) => ({ elapsed: durationSec(p) * 1000, startedAt: 0 });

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

/* ── Pomodoro ──────────────────────────────────────────────────────────── */

/** The phase after this one: a break after focus (long every `longEvery` rounds), focus after a break. */
export function nextPhase(p) {
  const every = Math.max(1, p.longEvery || 4);
  if (p.phase === 'short' || p.phase === 'long') return { phase: 'focus', round: p.phase === 'long' ? 1 : Math.min(every, (p.round || 1) + 1) };
  return { phase: (p.round || 1) >= every ? 'long' : 'short', round: p.round || 1 };
}

/**
 * Move on from a finished phase. With autoNext the next phase keeps running
 * from when the last one ended, so it catches up after the app was closed
 * (several phases if need be); without, it waits at the start of the next.
 * Returns a props patch ({} if the phase hasn't ended).
 */
export function advance(p, now = Date.now()) {
  if (p.mode !== 'pomodoro' || !isDone(p, now)) return {};
  let cur = { ...p };
  for (let guard = 0; guard < 1000 && isDone(cur, now); guard++) {
    const endedAt = isRunning(cur) ? cur.startedAt + durationSec(cur) * 1000 - (cur.elapsed || 0) : now;
    cur = { ...cur, ...nextPhase(cur), elapsed: 0, startedAt: p.autoNext && isRunning(cur) ? endedAt : 0 };
  }
  return { phase: cur.phase, round: cur.round, elapsed: cur.elapsed, startedAt: cur.startedAt };
}

/** Skip the rest of this phase (stays running if it was). */
export function skip(p, now = Date.now()) {
  return { ...nextPhase(p), elapsed: 0, startedAt: isRunning(p) ? now : 0 };
}

/** Back to the first focus round. */
export const restartCycle = () => ({ phase: 'focus', round: 1, ...reset() });

/** "Focus 2/4", "Break", "Long break". */
export function phaseName(p) {
  if (p.phase === 'short') return 'Break';
  if (p.phase === 'long') return 'Long break';
  return `Focus ${p.round || 1}/${Math.max(1, p.longEvery || 4)}`;
}
