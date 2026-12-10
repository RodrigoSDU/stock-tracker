/*
 * Grid math. Pure functions, no DOM; tested in tests/.
 *
 * An item is { id, x, y, w, h, locked?, ... } in grid cells. x is the column
 * (0-based), y is the row (0-based, unbounded downwards). A locked item never
 * moves: everything else is pushed around it.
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
 * Locked items are placed first and stay put (unless two locked items overlap,
 * e.g. after the column count changed); the rest flow down around them.
 *
 * Returns new item objects in the same order as the input.
 */
export function resolve(items, priorityId = null) {
  const order = items
    .map((it) => ({ ...it }))
    .sort((a, b) =>
      Number(b.locked === true) - Number(a.locked === true) ||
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

/**
 * First free spot for a w×h item, scanning rows from `fromY` down. Within a row,
 * columns are tried left to right, or nearest-first to `preferX` when given.
 */
export function findSpot(items, w, h, cols, fromY = 0, preferX = null) {
  w = Math.min(w, cols);
  const xs = [];
  for (let x = 0; x <= cols - w; x++) xs.push(x);
  if (preferX != null) {
    const target = clamp(Math.round(preferX), 0, cols - w);
    xs.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
  }
  for (let y = Math.max(0, Math.round(fromY)); ; y++) {
    for (const x of xs) {
      const c = { x, y, w, h };
      if (!items.some((i) => overlaps(i, c))) return { x, y };
    }
  }
}

/**
 * "Tidy up": move every widget up as far as it can go, closing the gaps.
 * Order and columns are kept; locked items stay where they are.
 * Returns new item objects in the input order.
 */
export function compact(items) {
  const order = items
    .map((it) => ({ ...it }))
    .sort((a, b) => Number(b.locked === true) - Number(a.locked === true) || a.y - b.y || a.x - b.x);
  const placed = [];
  for (const it of order) {
    if (it.locked !== true) {
      while (it.y > 0 && !placed.some((p) => overlaps(p, { ...it, y: it.y - 1 }))) it.y--;
    }
    placed.push(it);
  }
  const byId = new Map(placed.map((p) => [p.id, p]));
  return items.map((it) => byId.get(it.id));
}

/**
 * Fit a layout to a new column count: clamp everything, then remove overlaps.
 * @param {any[]} items @param {number} cols @param {(item: any) => object} [limitsFor]
 */
export function reflow(items, cols, limitsFor = () => ({})) {
  return resolve(items.map((it) => clampItem(it, cols, limitsFor(it))));
}

/**
 * Repair a layout read from storage: drop items that are malformed or have a
 * duplicate id, round and clamp positions, then remove overlaps. Unknown extra
 * fields on an item are kept.
 * @param {any} raw @param {number} cols @param {(item: any) => object} [limitsFor]
 * @returns {{ items: any[], dropped: number, changed: boolean }}
 */
export function sanitizeItems(raw, cols, limitsFor = () => ({})) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const clean = [];
  const int = (v, min) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.round(v)) : null);

  for (const it of list) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
    if (typeof it.id !== 'string' || !it.id || seen.has(it.id)) continue;
    if (typeof it.type !== 'string' || !it.type) continue;
    const x = int(it.x, 0), y = int(it.y, 0), w = int(it.w, 1), h = int(it.h, 1);
    if (x === null || y === null || w === null || h === null) continue;
    const props = it.props && typeof it.props === 'object' && !Array.isArray(it.props) ? it.props : {};
    seen.add(it.id);
    const item = clampItem({ ...it, x, y, w, h, props }, cols, limitsFor(it));
    if (item.locked !== true) delete item.locked; // only `true` means locked
    clean.push(item);
  }

  const items = isValid(clean) ? clean : resolve(clean);
  const changed = !Array.isArray(raw) || JSON.stringify(items) !== JSON.stringify(raw);
  return { items, dropped: list.length - items.length, changed };
}

/** True if no two items overlap. */
export function isValid(items) {
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (overlaps(items[i], items[j])) return false;
  return true;
}
