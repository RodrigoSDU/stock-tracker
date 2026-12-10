import { test, eq, assert } from './harness.js';
import { overlaps, resolve, clampItem, findSpot, reflow, bottom, isValid, sanitizeItems, compact } from '../core/grid.js';

const W = (id, x, y, w, h) => ({ id, x, y, w, h });
const pos = (items) => Object.fromEntries(items.map((i) => [i.id, [i.x, i.y, i.w, i.h]]));

test('overlaps: touching edges do not overlap', () => {
  assert(!overlaps(W('a', 0, 0, 2, 2), W('b', 2, 0, 2, 2)));
  assert(!overlaps(W('a', 0, 0, 2, 2), W('b', 0, 2, 2, 2)));
  assert(overlaps(W('a', 0, 0, 2, 2), W('b', 1, 1, 2, 2)));
});

test('resolve: non-overlapping layout is unchanged', () => {
  const items = [W('a', 0, 0, 2, 2), W('b', 2, 0, 2, 1), W('c', 0, 5, 1, 1)];
  eq(pos(resolve(items)), pos(items));
});

test('resolve: dropping onto a lower widget pushes it down', () => {
  // a dragged to (0,1), b sits at (0,2): b is lower, so b moves below a
  const items = [W('a', 0, 1, 2, 2), W('b', 0, 2, 2, 2)];
  eq(pos(resolve(items, 'a')), { a: [0, 1, 2, 2], b: [0, 3, 2, 2] });
});

test('resolve: dropping below the top of another widget lands under it', () => {
  // b sits at row 0; a is dropped at row 1 overlapping it → a is the lower one, a moves down
  const items = [W('a', 0, 1, 2, 2), W('b', 0, 0, 2, 2)];
  eq(pos(resolve(items, 'a')), { a: [0, 2, 2, 2], b: [0, 0, 2, 2] });
});

test('resolve: same row → the dragged widget wins, the other moves down', () => {
  const items = [W('a', 0, 0, 2, 2), W('b', 0, 0, 2, 2)];
  eq(pos(resolve(items, 'b')), { a: [0, 2, 2, 2], b: [0, 0, 2, 2] });
});

test('resolve: pushes cascade down a column', () => {
  const items = [W('m', 0, 0, 4, 1), W('a', 0, 0, 1, 1), W('b', 0, 1, 1, 1), W('c', 0, 2, 1, 1)];
  const r = resolve(items, 'm');
  eq(pos(r), { m: [0, 0, 4, 1], a: [0, 1, 1, 1], b: [0, 2, 1, 1], c: [0, 3, 1, 1] });
  assert(isValid(r));
});

test('resolve: never moves widgets up (gaps are kept)', () => {
  const items = [W('a', 0, 0, 1, 1), W('b', 0, 6, 1, 1)];
  eq(pos(resolve(items)), pos(items));
});

test('resolve: output keeps input order', () => {
  const items = [W('z', 0, 5, 1, 1), W('a', 0, 0, 1, 1)];
  eq(resolve(items).map((i) => i.id), ['z', 'a']);
});

test('resolve: random layouts always end up overlap-free', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let round = 0; round < 200; round++) {
    const cols = 2 + rnd(9);
    const items = Array.from({ length: 1 + rnd(15) }, (_, i) => {
      const w = 1 + rnd(cols);
      return W(`w${i}`, rnd(cols - w + 1), rnd(8), w, 1 + rnd(3));
    });
    const r = resolve(items, items[0].id);
    assert(isValid(r), `overlap in round ${round}`);
    r.forEach((it, i) => assert(it.y >= items[i].y, 'moved up'));
  }
});

test('clampItem: keeps inside columns and limits', () => {
  eq(clampItem(W('a', 3, -2, 5, 1), 4), W('a', 0, 0, 4, 1));
  eq(clampItem(W('a', 3, 0, 2, 1), 4), W('a', 2, 0, 2, 1));
  eq(clampItem(W('a', 0, 0, 1, 1), 4, { minW: 2, minH: 2 }), W('a', 0, 0, 2, 2));
  eq(clampItem(W('a', 0, 0, 6, 9), 4, { maxW: 3, maxH: 4 }), W('a', 0, 0, 3, 4));
  // minW larger than the grid → fits the grid
  eq(clampItem(W('a', 0, 0, 3, 1), 2, { minW: 3 }), W('a', 0, 0, 2, 1));
});

test('findSpot: first free cell, row by row', () => {
  const items = [W('a', 0, 0, 2, 1), W('b', 2, 0, 2, 1)];
  eq(findSpot(items, 1, 1, 4), { x: 0, y: 1 });
  eq(findSpot([W('a', 0, 0, 1, 1)], 1, 1, 4), { x: 1, y: 0 });
  eq(findSpot(items, 1, 1, 4, 5), { x: 0, y: 5 });
  eq(findSpot([], 6, 1, 4), { x: 0, y: 0 });
});

test('reflow: shrinking columns keeps everything on the grid without overlaps', () => {
  const items = [W('a', 0, 0, 4, 2), W('b', 6, 0, 4, 2), W('c', 8, 3, 2, 1)];
  const r = reflow(items, 4);
  assert(isValid(r));
  for (const it of r) assert(it.x >= 0 && it.x + it.w <= 4, `${it.id} off grid`);
});

test('bottom', () => {
  eq(bottom([]), 0);
  eq(bottom([W('a', 0, 2, 1, 3), W('b', 0, 0, 1, 1)]), 5);
});

test('sanitizeItems: a valid layout is left alone', () => {
  const items = [{ ...W('a', 0, 0, 2, 2), type: 'note', props: { t: 1 } }, { ...W('b', 2, 0, 1, 1), type: 'x', props: {} }];
  const r = sanitizeItems(items, 4);
  eq(r.changed, false);
  eq(r.dropped, 0);
});

test('sanitizeItems: drops malformed and duplicate items', () => {
  const raw = [
    { id: 'ok', type: 'note', x: 0, y: 0, w: 1, h: 1, props: {} },
    null, 'junk', [1, 2],
    { id: 'ok', type: 'note', x: 1, y: 0, w: 1, h: 1, props: {} },   // duplicate id
    { id: '', type: 'note', x: 0, y: 0, w: 1, h: 1 },                 // empty id
    { id: 'notype', x: 0, y: 0, w: 1, h: 1 },
    { id: 'nan', type: 'note', x: 'a', y: 0, w: 1, h: 1 },
    { id: 'inf', type: 'note', x: 0, y: Infinity, w: 1, h: 1 },
  ];
  const r = sanitizeItems(raw, 4);
  eq(r.items.map((i) => i.id), ['ok']);
  eq(r.dropped, raw.length - 1);
  assert(r.changed);
});

test('sanitizeItems: rounds, clamps to grid and limits, fixes props, keeps extra fields', () => {
  const raw = [{ id: 'a', type: 't', x: 7.6, y: -3, w: 9, h: 0.2, props: [1], locked: true }];
  const r = sanitizeItems(raw, 4, () => ({ maxW: 3 }));
  eq(r.items[0], { id: 'a', type: 't', x: 1, y: 0, w: 3, h: 1, props: {}, locked: true });
});

test('sanitizeItems: resolves overlaps and handles a non-array', () => {
  const r = sanitizeItems([{ id: 'a', type: 't', x: 0, y: 0, w: 2, h: 2, props: {} }, { id: 'b', type: 't', x: 1, y: 1, w: 2, h: 2, props: {} }], 4);
  assert(isValid(r.items));
  eq(sanitizeItems({ nope: 1 }, 4), { items: [], dropped: 0, changed: true });
});

/* ── Phase C: locked items, compact, preferX ── */

const L = (id, x, y, w, h) => ({ id, x, y, w, h, locked: true });

test('resolve: a locked widget is never pushed, even by the dragged one', () => {
  const items = [W('a', 0, 0, 2, 2), L('b', 0, 1, 2, 2)];
  eq(pos(resolve(items, 'a')), { a: [0, 3, 2, 2], b: [0, 1, 2, 2] });
});

test('resolve: widgets flow around a locked one', () => {
  const items = [L('l', 0, 2, 4, 1), W('a', 0, 1, 2, 2), W('b', 2, 3, 2, 1)];
  const r = resolve(items, 'a');
  eq(pos(r).l, [0, 2, 4, 1]);
  assert(isValid(r));
});

test('compact: closes gaps upward, keeps columns and order', () => {
  const items = [W('a', 0, 2, 2, 1), W('b', 2, 5, 2, 2), W('c', 0, 6, 1, 1)];
  eq(pos(compact(items)), { a: [0, 0, 2, 1], b: [2, 0, 2, 2], c: [0, 1, 1, 1] });
});

test('compact: locked widgets stay put and block others', () => {
  const items = [L('l', 0, 1, 4, 1), W('a', 0, 4, 2, 1), W('b', 2, 0, 2, 1)];
  eq(pos(compact(items)), { l: [0, 1, 4, 1], a: [0, 2, 2, 1], b: [2, 0, 2, 1] });
});

test('compact: result is always overlap-free', () => {
  for (let n = 0; n < 200; n++) {
    const items = Array.from({ length: 8 }, (_, i) => W(`w${i}`, i % 3, i * 2 + (n % 3), 1 + (i % 2), 1 + ((i + n) % 3)));
    const r = compact(resolve(items));
    assert(isValid(r));
  }
});

test('findSpot: preferX picks the nearest free column in the row', () => {
  eq(findSpot([], 1, 1, 4, 0, 3), { x: 3, y: 0 });
  eq(findSpot([W('a', 2, 0, 2, 1)], 1, 1, 4, 0, 3), { x: 1, y: 0 });
  eq(findSpot([], 2, 1, 4, 3, 3), { x: 2, y: 3 });
});

test('sanitizeItems: only locked === true survives', () => {
  const { items } = sanitizeItems([{ ...W('a', 0, 0, 1, 1), type: 't', locked: 'yes' }, { ...L('b', 1, 0, 1, 1), type: 't' }], 4);
  assert(!('locked' in items[0]) && items[1].locked === true);
});
