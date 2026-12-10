import { test, eq } from './harness.js';
import { periodKey, previousKey, streak, ringColor } from '../widgets/progress/progress-data.js';

// Thursday 10 Dec 2026, local time
const thu = new Date(2026, 11, 10, 15, 30);

test('progress: period keys (weeks start on Monday)', () => {
  eq(periodKey(thu, 'day'), '2026-12-10');
  eq(periodKey(thu, 'week'), '2026-12-07');
  eq(periodKey(new Date(2026, 11, 13), 'week'), '2026-12-07');   // Sunday → same week
  eq(periodKey(new Date(2026, 11, 14), 'week'), '2026-12-14');   // Monday → new week
  eq(periodKey(new Date(2027, 0, 1), 'week'), '2026-12-28');     // across the year
  eq(periodKey(thu, 'month'), '2026-12');
  eq(periodKey(thu, 'none'), '');
});

test('progress: previous period keys', () => {
  eq(previousKey('2026-12-01', 'day'), '2026-11-30');
  eq(previousKey('2027-01-04', 'week'), '2026-12-28');
  eq(previousKey('2027-01', 'month'), '2026-12');
  eq(previousKey('2026-03-01', 'day'), '2026-02-28');
  eq(previousKey('', 'day'), '');
});

test('progress: streaks count back and break on misses and gaps', () => {
  const met = (key) => ({ key, value: 8, goal: 8 });
  const miss = (key) => ({ key, value: 3, goal: 8 });
  const past = [met('2026-12-09'), met('2026-12-08'), miss('2026-12-07'), met('2026-12-06')];
  eq(streak(past, '2026-12-10', true, 'day'), 3);
  eq(streak(past, '2026-12-10', false, 'day'), 2);              // today not met yet: still counts the run
  eq(streak([met('2026-12-08')], '2026-12-10', true, 'day'), 1);  // the 9th is missing: gap
  eq(streak([], '2026-12-10', false, 'day'), 0);
  eq(streak(past, '', true, 'none'), 0);
});

test('progress: ring colour blends toward green', () => {
  eq(ringColor(0, 8), 'var(--chart-1)');
  eq(ringColor(4, 8), 'color-mix(in oklch, var(--green) 50%, var(--chart-1))');
  eq(ringColor(8, 8), 'var(--green)');
  eq(ringColor(12, 8), 'var(--green)');
  eq(ringColor(3, 0), 'var(--chart-1)');
});
