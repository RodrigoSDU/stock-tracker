import { test, eq, assert } from './harness.js';
import { every, periodMs } from '../core/time.js';
import { clampItem } from '../core/grid.js';

test('time: periods', () => {
  eq([periodMs('second'), periodMs('minute'), periodMs('hour'), periodMs(500)], [1000, 60000, 3600000, 500]);
  let threw = 0;
  for (const bad of ['day', 10, NaN]) { try { periodMs(bad); } catch { threw++; } }
  eq(threw, 3);
});

test('time: subscribers share a timer and stop cleanly', async () => {
  let a = 0, b = 0;
  const stopA = every(250, () => a++);
  const stopB = every(250, () => b++);
  await new Promise((r) => setTimeout(r, 620));
  stopA();
  const aAt = a;
  await new Promise((r) => setTimeout(r, 300));
  stopB();
  assert(aAt >= 1 && b >= 2, `a=${aAt} b=${b}`);
  eq(a, aAt);
});

test('grid: full-width limits always span the columns', () => {
  const full = { minW: Infinity, maxW: Infinity };
  eq(clampItem({ id: 'a', x: 2, y: 0, w: 1, h: 1 }, 4, full), { id: 'a', x: 0, y: 0, w: 4, h: 1 });
  eq(clampItem({ id: 'a', x: 0, y: 0, w: 4, h: 1 }, 7, full).w, 7);
});
