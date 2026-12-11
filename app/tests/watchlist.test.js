import { test, eq } from '../../tests/harness.js';
import { checkWatch, MAX_WATCH } from '../lib/watchlist.js';

test('watchlist: which tickers it takes', () => {
  eq(checkWatch(' zzw ', []), { symbol: 'ZZW' });
  eq(checkWatch('$brk.b', []), { symbol: 'BRK.B' });
  eq(checkWatch('not a ticker', []), { error: 'Enter a US ticker, like AAPL or BRK.B' });
  eq(checkWatch('ZZW', ['ZZW']), { error: 'ZZW is already on the watchlist' });
  eq(checkWatch('ZZW', Array.from({ length: MAX_WATCH }, (_, i) => `Z${String.fromCharCode(65 + i)}`)), { error: `The watchlist holds up to ${MAX_WATCH} tickers` });
});
