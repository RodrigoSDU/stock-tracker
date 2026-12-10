import { test, eq } from './harness.js';
import { elapsedMs, remainingMs, isDone, start, pause, reset, finish, addTime, clock, spoken } from '../widgets/timer/timer-data.js';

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
