import { test, eq } from './harness.js';
import { itemsOf, columnsFor } from '../widgets/counter/counter-data.js';

test('counter: reads older single counters', () => {
  eq(itemsOf({ label: 'Coffee', count: 3 }), [{ id: 'a', label: 'Coffee', count: 3 }]);
  eq(itemsOf({}), [{ id: 'a', label: 'Count', count: 0 }]);
  eq(itemsOf({ label: 'Old', count: 9, items: [{ id: 'x', label: 'New', count: 1 }] }), [{ id: 'x', label: 'New', count: 1 }]);
  eq(itemsOf({ label: 'Old', count: 2, items: [] }), [{ id: 'a', label: 'Old', count: 2 }]);
});

test('counter: arranging several on a tile', () => {
  eq(columnsFor(1, 1, 1), 1);
  eq(columnsFor(2, 1, 1), 1);      // 1×1: stacked rows
  eq(columnsFor(3, 1, 2), 1);
  eq(columnsFor(2, 2, 1), 2);      // 2×1: side by side
  eq(columnsFor(4, 2, 2), 2);      // 2×2: a 2×2 grid
  eq(columnsFor(6, 4, 1), 3);      // a wide strip: 3 × 2 short rows
});
