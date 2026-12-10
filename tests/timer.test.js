import { test, eq } from './harness.js';
import {
  elapsedMs, remainingMs, isDone, start, pause, reset, finish, addTime, clock, spoken,
  durationSec, nextPhase, advance, skip, restartCycle, phaseName,
} from '../widgets/timer/timer-data.js';

const T0 = 1_000_000;
const timer = (extra = {}) => ({ mode: 'timer', duration: 300, elapsed: 0, startedAt: 0, ...extra });

test('timer: start, pause and resume add up', () => {
  let p = timer();
  p = { ...p, ...start(p, T0) };
  eq(remainingMs(p, T0 + 60_000), 240_000);
  p = { ...p, ...pause(p, T0 + 60_000) };
  eq([p.elapsed, p.startedAt], [60_000, 0]);
  eq(remainingMs(p, T0 + 999_999), 240_000);          // paused: time doesn't move
  p = { ...p, ...start(p, T0 + 100_000) };
  eq(elapsedMs(p, T0 + 130_000), 90_000);
  eq(start(p, T0 + 1), {});                            // already running
  eq(pause(timer(), T0), {});                          // already paused
  eq(reset(), { elapsed: 0, startedAt: 0 });
});

test('timer: runs out, even while nobody watches', () => {
  const p = timer({ startedAt: T0 });
  eq(isDone(p, T0 + 299_000), false);
  eq(isDone(p, T0 + 3_600_000), true);                 // came back an hour later
  eq(remainingMs(p, T0 + 3_600_000), 0);
  eq(finish(p), { elapsed: 300_000, startedAt: 0 });
  eq(isDone({ ...p, mode: 'stopwatch' }, T0 + 3_600_000), false);
});

test('timer: adding time', () => {
  eq(addTime(timer({ startedAt: T0 }), 60, T0 + 1000), { duration: 360 });
  const done = timer({ elapsed: 300_000 });
  const p = { ...done, ...addTime(done, 60, T0) };      // ran out: one more minute left
  eq(remainingMs(p, T0), 60_000);
});

test('timer: clock text', () => {
  eq(clock(299_001, true), '5:00');
  eq(clock(299_001), '4:59');
  eq(clock(1, true), '0:01');
  eq(clock(0, true), '0:00');
  eq(clock(3_723_000), '1:02:03');
  eq([spoken(300), spoken(5400), spoken(45), spoken(0)], ['5 min', '1 h 30 min', '45 s', '0 s']);
});

/* ── Pomodoro ── */

const pomo = (extra = {}) => ({
  mode: 'pomodoro', duration: 300, elapsed: 0, startedAt: 0,
  phase: 'focus', round: 1, focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoNext: false, ...extra,
});
const MIN = 60_000;

test('pomodoro: phase lengths, keeping the timer duration apart', () => {
  eq([durationSec(pomo()), durationSec(pomo({ phase: 'short' })), durationSec(pomo({ phase: 'long' }))], [1500, 300, 900]);
  eq(durationSec(pomo({ mode: 'timer' })), 300);
  eq(durationSec(pomo({ focusMin: 0.5 })), 30);
});

test('pomodoro: the cycle', () => {
  eq(nextPhase(pomo()), { phase: 'short', round: 1 });
  eq(nextPhase(pomo({ phase: 'short', round: 1 })), { phase: 'focus', round: 2 });
  eq(nextPhase(pomo({ round: 4 })), { phase: 'long', round: 4 });
  eq(nextPhase(pomo({ phase: 'long', round: 4 })), { phase: 'focus', round: 1 });
  eq(nextPhase(pomo({ longEvery: 1 })), { phase: 'long', round: 1 });
  eq([phaseName(pomo({ round: 2 })), phaseName(pomo({ phase: 'short' })), phaseName(pomo({ phase: 'long' }))], ['Focus 2/4', 'Break', 'Long break']);
  eq(restartCycle(), { phase: 'focus', round: 1, elapsed: 0, startedAt: 0 });
});

test('pomodoro: a finished phase waits, or runs on with autoNext', () => {
  const running = pomo({ startedAt: T0 });
  eq(advance(running, T0 + 10 * MIN), {});                                  // not done yet
  eq(advance(running, T0 + 26 * MIN), { phase: 'short', round: 1, elapsed: 0, startedAt: 0 });
  // autoNext: the break started when focus ended, 1 min ago
  const auto = { ...running, autoNext: true };
  const a = advance(auto, T0 + 26 * MIN);
  eq(a, { phase: 'short', round: 1, elapsed: 0, startedAt: T0 + 25 * MIN });
  eq(remainingMs({ ...auto, ...a }, T0 + 26 * MIN), 4 * MIN);
  // closed for 40 min: focus (25) + break (5) passed, 10 min into focus 2
  const b = advance(auto, T0 + 40 * MIN);
  eq([b.phase, b.round, remainingMs({ ...auto, ...b }, T0 + 40 * MIN)], ['focus', 2, 15 * MIN]);
});

test('pomodoro: skipping', () => {
  eq(skip(pomo({ startedAt: T0 }), T0 + MIN), { phase: 'short', round: 1, elapsed: 0, startedAt: T0 + MIN });
  eq(skip(pomo({ phase: 'short' }), T0), { phase: 'focus', round: 2, elapsed: 0, startedAt: 0 });
});
