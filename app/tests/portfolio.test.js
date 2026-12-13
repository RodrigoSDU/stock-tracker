import { test, eq } from '../../tests/harness.js';
import {
  cents, normalizeSymbol, parseShares, parsePrice, parseTotal, lotCost, validateLot, positions, totals,
  money, sharePrice, percent, shareCount, direction,
} from '../lib/portfolio.js';

test('portfolio: tickers', () => {
  eq([normalizeSymbol('aapl'), normalizeSymbol(' msft '), normalizeSymbol('$tsla'), normalizeSymbol('brk.b'), normalizeSymbol('BF-B')],
    ['AAPL', 'MSFT', 'TSLA', 'BRK.B', 'BF-B']);
  for (const bad of ['', null, 'TOOLONG', '12', 'A B', 'AAPL;', '<b>', 'BRK.BBB', '.B']) eq(normalizeSymbol(bad), null, String(bad));
});

test('portfolio: amounts', () => {
  eq([parseShares('10'), parseShares('2.5'), parseShares('1,000'), parseShares('.5'), parseShares('0.1234567')], [10, 2.5, 1000, 0.5, 0.123457]);
  for (const bad of ['0', '-1', 'abc', '', '1e3', '1.2.3', '2000000000']) eq(parseShares(bad), null, bad);
  eq([parsePrice('$182.50'), parsePrice('0'), parsePrice('0.01255'), parsePrice('1,234.5')], [182.5, 0, 0.0126, 1234.5]);
  for (const bad of ['-5', 'free', '', '$']) eq(parsePrice(bad), null, bad);
});

test('portfolio: checking a buy', () => {
  eq(validateLot({ symbol: 'aapl', shares: '10', price: '150', date: '2026-03-02', note: ' first ' }, '2026-12-10'),
    { lot: { symbol: 'AAPL', shares: 10, price: 150, date: '2026-03-02', note: 'first', total: null } });
  eq(Object.keys(validateLot({ symbol: 'nope!', shares: '0', price: 'x' }).errors), ['symbol', 'shares', 'price']);
  eq(Object.keys(validateLot({ symbol: 'A', shares: '1', price: '1', date: '2027-01-01' }, '2026-12-10').errors), ['date']);
  eq(validateLot({ symbol: 'A', shares: '1', price: '1' }).lot.date, '');
});

const LOTS = [
  { id: '1', symbol: 'AAPL', shares: 10, price: 150, date: '2026-03-02' },
  { id: '2', symbol: 'AAPL', shares: 5, price: 180, date: '2026-01-15' },
  { id: '3', symbol: 'MSFT', shares: 2, price: 400, date: '' },
  { id: '4', symbol: 'XYZ', shares: 100, price: 0.1, date: '' },
];

test('portfolio: positions from buys', () => {
  const [aapl, msft, xyz] = positions(LOTS);
  eq([aapl.symbol, aapl.shares, aapl.cost, aapl.avgCost, aapl.price, aapl.value], ['AAPL', 15, 2400, 160, null, null]);
  eq(aapl.lots.map((l) => l.id), ['2', '1']);                     // oldest first
  eq([msft.symbol, msft.cost, xyz.cost], ['MSFT', 800, 10]);
  eq(positions([{ symbol: 'A', shares: 0.1, price: 0.1 }, { symbol: 'A', shares: 0.2, price: 0.1 }])[0].cost, 0.03);   // no 0.030000000000000002
});

test('portfolio: with prices', () => {
  const quotes = { AAPL: { price: 200, prevClose: 190, at: 1 }, MSFT: { price: 390, prevClose: 400 } };
  const list = positions(LOTS, quotes);
  const aapl = list.find((p) => p.symbol === 'AAPL');
  eq([aapl.value, aapl.gain, aapl.gainPct, aapl.dayChange], [3000, 600, 0.25, 150]);
  eq(Math.round(aapl.dayPct * 10000), 526);                      // +5.26%
  eq(list.map((p) => p.symbol), ['AAPL', 'MSFT', 'XYZ']);
  const t = totals(list);
  eq([t.positions, t.priced, t.cost, t.value, t.gain], [3, 2, 3210, 3780, 580]);   // XYZ has no price: not in value or gain
  eq([t.dayChange, Math.round(t.dayPct * 10000)], [130, 356]);    // 150 − 20 on 3650 at yesterday's close
  eq(totals(positions(LOTS)), { positions: 3, priced: 0, cost: 3210, value: null, gain: null, gainPct: null, dayChange: null, dayPct: null });
  eq(totals([]).cost, 0);
  eq(positions(LOTS, { AAPL: { price: 0 } })[0].value, null);     // a bad quote counts as no price
});

test('portfolio: formatting', () => {
  eq([money(1234.5), money(-20), money(5, { signed: true }), money(0, { signed: true }), money(null), money(2_345_678, { compact: true })],
    ['$1,234.50', '−$20.00', '+$5.00', '$0.00', '—', '$2.3M']);
  eq([sharePrice(182.5), sharePrice(0.0125), sharePrice(null)], ['$182.50', '$0.0125', '—']);
  eq([percent(0.0321), percent(-0.005), percent(0), percent(0.00001), percent(null)], ['+3.21%', '−0.50%', '0.00%', '0.00%', '—']);
  eq([shareCount(10), shareCount(2.5), shareCount(1234.123456)], ['10', '2.5', '1,234.123456']);
  eq([direction(1), direction(-0.01), direction(0), direction(null), cents(1.005 + 0)], ['up', 'down', 'flat', 'flat', 1]);
});

test('buys entered as a total: exact cost, price worked out', () => {
  const { lot } = validateLot({ symbol: 'zza', shares: '3', price: '1,000', mode: 'total' }, '2026-12-13');
  eq(lot, { symbol: 'ZZA', shares: 3, price: 333.333333, date: '', note: '', total: 1000 });
  eq(validateLot({ symbol: 'ZZA', shares: '3', price: 'x', mode: 'total' }).errors, { price: 'Enter the total you paid' });
  eq(validateLot({ symbol: 'ZZA', shares: '2', price: '10' }).lot.total, null);   // per share: no total
  eq(validateLot({ symbol: 'ZZA', shares: '1', price: '0', mode: 'total' }).lot.price, 0);   // a gift
  eq(parseTotal('1,234.567'), 1234.57);
  // The total is the cost, to the cent: 3 × 333.333333 would be 999.999999
  const p = positions([{ symbol: 'ZZA', shares: 3, price: 333.333333, total: 1000 }, { symbol: 'ZZA', shares: 1, price: 10 }], { ZZA: { price: 400 } });
  eq([p[0].cost, p[0].value, p[0].gain], [1010, 1600, 590]);
  eq(lotCost({ shares: 2, price: 5, total: null }), 10);
});
