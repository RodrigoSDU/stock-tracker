import { test, eq } from '../../tests/harness.js';
import { tradingDay, snapshotFor, rangeStart, pointsIn, periodChange, dayLabel, validPoint } from '../lib/history.js';
import { allocation, positions, money } from '../lib/portfolio.js';

test('history: the trading day is the New York date of the prices', () => {
  eq(tradingDay(Date.parse('2026-12-11T21:00:00Z')), '2026-12-11');   // Fri 16:00 New York
  eq(tradingDay(Date.parse('2026-12-12T03:00:00Z')), '2026-12-11');   // Fri 22:00 New York (Sat in UTC)
  eq(tradingDay(Date.parse('2026-07-01T03:59:00Z')), '2026-06-30');   // summer time
});

test('history: a snapshot only when every stock has a price', () => {
  const at = Date.parse('2026-12-10T20:00:00Z');
  const list = [{ quoteAt: at - 60_000 }, { quoteAt: at }];
  eq(snapshotFor({ positions: 2, priced: 2, value: 1234.5, cost: 1000 }, list), { id: '2026-12-10', value: 1234.5, cost: 1000 });
  eq(snapshotFor({ positions: 2, priced: 1, value: 600, cost: 1000 }, list), null);
  eq(snapshotFor({ positions: 0, priced: 0, value: null, cost: 0 }, []), null);
  eq(snapshotFor({ positions: 1, priced: 1, value: 10, cost: 5 }, [{ quoteAt: null }]), null);
});

test('history: ranges and points', () => {
  eq(rangeStart('1m', '2026-12-10'), '2026-11-10');
  eq(rangeStart('3m', '2026-03-31'), '2025-12-31');
  eq(rangeStart('1m', '2026-03-31'), '2026-02-28');   // no 31 Feb
  eq(rangeStart('1y', '2028-02-29'), '2027-02-28');
  eq(rangeStart('all', '2026-12-10'), '');
  const pts = [
    { id: '2026-12-09', value: 110, cost: 100 },
    { id: '2026-10-01', value: 90, cost: 100 },
    { id: 'junk', value: 1, cost: 1 },
    { id: '2026-12-10', value: 'x', cost: 1 },
    { id: '2026-11-20', value: 105, cost: 100 },
  ];
  eq(pointsIn(pts, '1m', '2026-12-10').map((p) => p.id), ['2026-11-20', '2026-12-09']);
  eq(pointsIn(pts, 'all', '2026-12-10').map((p) => p.id), ['2026-10-01', '2026-11-20', '2026-12-09']);
  eq(validPoint(null), false);
});

test('history: the gain leaves out money added', () => {
  eq(periodChange([{ value: 1000, cost: 1000 }]), null);
  // +$500 bought, market +$50: value +$550
  eq(periodChange([{ value: 1000, cost: 1000 }, { value: 1020, cost: 1000 }, { value: 1550, cost: 1500 }]), { value: 550, added: 500, gain: 50 });
  eq(periodChange([{ value: 0.3, cost: 0.1 }, { value: 0.1, cost: 0.2 }]), { value: -0.2, added: 0.1, gain: -0.3 });
  eq(dayLabel('2026-12-10'), 'Dec 10, 2026');
  eq(dayLabel('2026-01-01', { year: false }), 'Jan 1');
});

test('allocation: by value, colours follow first-added order', () => {
  const lots = [
    { symbol: 'ZZB', shares: 1, price: 100 },
    { symbol: 'ZZA', shares: 10, price: 100 },
    { symbol: 'ZZB', shares: 1, price: 100 },
  ];
  const q = { ZZA: { price: 50 }, ZZB: { price: 400 } };
  const a = allocation(positions(lots, q), lots.map((l) => l.symbol));
  eq(a, { basis: 'value', parts: [{ label: 'ZZB', value: 800 }, { label: 'ZZA', value: 500 }], total: 1300 });
  // One price missing: everything by cost
  const c = allocation(positions(lots, { ZZB: { price: 400 } }), lots.map((l) => l.symbol));
  eq(c, { basis: 'cost', parts: [{ label: 'ZZB', value: 200 }, { label: 'ZZA', value: 1000 }], total: 1200 });
  eq(allocation(positions(lots, q), ['ZZA'], 'cost').parts.map((p) => p.label), ['ZZA', 'ZZB']);
  eq(allocation([], []), { basis: 'cost', parts: [], total: 0 });
  // A gift (cost 0) has no slice by cost
  eq(allocation(positions([{ symbol: 'ZZG', shares: 1, price: 0 }], {}), ['ZZG']).parts, []);
});

test('money: whole dollars for small print', () => {
  eq(money(1234.56, { whole: true }), '$1,235');
  eq(money(-1000, { signed: true, whole: true }), '−$1,000');
  eq(money(250_000, { compact: true, whole: true }), '$250K');
});
