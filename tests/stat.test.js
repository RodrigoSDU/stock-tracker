import { test, eq, assert } from './harness.js';
import { change, tone, registerStatSource, getStatSource, listStatSources } from '../widgets/stat/stat-data.js';

const h = (...vs) => vs.map((v, i) => ({ t: i, v }));

test('stat: change between the last two values', () => {
  eq(change(h(5)), null);
  eq(change([]), null);
  eq(change(h(1, 100, 120)), { delta: 20, pct: 20, dir: 'up' });
  eq(change(h(-50, -25)), { delta: 25, pct: 50, dir: 'up' });     // % of the size, not the sign
  eq(change(h(0, 7)), { delta: 7, pct: null, dir: 'up' });        // no % from zero
  eq(change(h(3, 3)).dir, 'flat');
  eq(change(h(10, 4)).dir, 'down');
});

test('stat: tone depends on which way is better', () => {
  eq([tone('up', 'up'), tone('down', 'up'), tone('up', 'down'), tone('down', 'down')], ['good', 'bad', 'bad', 'good']);
  eq([tone('flat', 'up'), tone('up', 'none')], ['neutral', 'neutral']);
});

test('stat: sources register, validate and default their label', () => {
  registerStatSource('zz-balance', { label: 'Balance', get: () => 42 });
  registerStatSource('zz-nolabel', { get: () => 1 });
  eq(getStatSource('zz-balance').get(), 42);
  eq(getStatSource('zz-nolabel').label, 'zz-nolabel');
  eq(getStatSource(null), undefined);
  assert(listStatSources().some(([k]) => k === 'zz-balance'));
  let threw = 0;
  for (const [key, src] of /** @type {[string, any][]} */ ([['', { get: () => 1 }], ['x', {}], ['x', null]])) { try { registerStatSource(key, src); } catch { threw++; } }
  eq(threw, 3);
});
