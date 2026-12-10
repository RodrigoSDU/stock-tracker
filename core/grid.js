/*
 * Grid math. Pure functions, no DOM; tested in tests/.
 *
 * An item is { id, x, y, w, h, ... } in grid cells. x is the column (0-based),
 * y is the row (0-based, unbounded downwards).
 */

export const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Row just below the lowest item (0 for an empty layout). */
export const bottom = (items) => items.reduce((m, i) => Math.max(m, i.y + i.h), 0);

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/**
 * Remove overlaps by pushing the LOWER widget down.
 *
 * Items are placed top to bottom (ties go to `priorityId`, the widget being
 * dragged or resized). Each one moves down just enough to clear everything
 * placed before it. Widgets only ever move down, never up, so gaps the user
 * leaves on purpose stay.
 *
 * Returns new item objects in the same order as the input.
 */
export function resolve(items, priorityId = null) {
  const order = items
    .map((it) => ({ ...it }))
    .sort((a, b) =>
      a.y - b.y ||
      (a.id === priorityId ? -1 : b.id === priorityId ? 1 : 0) ||
      a.x - b.x);

  const placed = [];
  for (const it of order) {
    for (;;) {
      let pushTo = -1;
      for (const p of placed) if (overlaps(p, it)) pushTo = Math.max(pushTo, p.y + p.h);
      if (pushTo < 0) break;
      it.y = pushTo;
    }
    placed.push(it);
  }

  const byId = new Map(placed.map((p) => [p.id, p]));
  return items.map((it) => byId.get(it.id));
}

/**
 * Keep an item inside the grid and within its size limits.
 * limits: { minW, maxW, minH, maxH } (missing = unbounded). Width never exceeds `cols`.
 */
export function clampItem(item, cols, limits = {}) {
  const { minW = 1, maxW = Infinity, minH = 1, maxH = Infinity } = limits;
  const w = clamp(item.w, Math.min(minW, cols), Math.min(maxW, cols));
  const h = clamp(item.h, minH, maxH);
  const x = clamp(item.x, 0, cols - w);
  const y = Math.max(0, item.y);
  return { ...item, x, y, w, h };
}

/** First free spot for a w×h item, scanning rows from `fromY` down, left to right. */
export function findSpot(items, w, h, cols, fromY = 0) {
  w = Math.min(w, cols);
  for (let y = Math.max(0, fromY); ; y++) {
    for (let x = 0; x <= cols - w; x++) {
      const c = { x, y, w, h };
      if (!items.some((i) => overlaps(i, c))) return { x, y };
    }
  }
}

/** Fit a layout to a new column count: clamp everything, then remove overlaps. */
export function reflow(items, cols, limitsFor = () => ({})) {
  return resolve(items.map((it) => clampItem(it, cols, limitsFor(it))));
}

/** True if no two items overlap. */
export function isValid(items) {
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (overlaps(items[i], items[j])) return false;
  return true;
}
