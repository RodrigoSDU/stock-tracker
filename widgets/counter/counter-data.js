/*
 * Counter helpers (pure, no DOM; unit-tested in tests/counter.test.js).
 */

/** The counters, from `items` or the older single { label, count }. */
export function itemsOf(p) {
  if (Array.isArray(p.items) && p.items.length) return p.items;
  return [{ id: 'a', label: p.label ?? 'Count', count: Number(p.count) || 0 }];
}

/** Columns for n counters in a w×h tile: the arrangement closest to square cells. */
export function columnsFor(n, w, h) {
  let best = 1, bestScore = Infinity;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellAspect = (w / cols) / (h / rows);              // width ÷ height of one cell
    const score = Math.abs(Math.log(cellAspect / 1.6)) + (cols * rows - n) * 0.15;   // a bit wider than tall, few gaps
    if (score < bestScore) { bestScore = score; best = cols; }
  }
  return best;
}
