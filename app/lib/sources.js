/*
 * Portfolio numbers for the baseline's stat tiles (Settings → Source).
 * Values that need prices are NaN until there are prices ("Waiting for data").
 */

import { registerStatSource } from '../../widgets/stat/stat.js';
import { snapshot, subscribe } from './live.js';

const num = (v) => (v === null || v === undefined ? NaN : v);

export function registerPortfolioSources() {
  const add = (key, label, get, opts) => registerStatSource(key, { label, get: () => num(get(snapshot().totals)), subscribe, ...opts });
  add('portfolio-value', 'Portfolio value', (t) => t.value, { format: 'currency', currency: 'USD', better: 'up' });
  add('portfolio-day', 'Today’s change', (t) => t.dayChange, { format: 'currency', currency: 'USD', better: 'up', signed: true });
  add('portfolio-day-pct', 'Today’s change (%)', (t) => (t.dayPct === null ? null : t.dayPct * 100), { format: 'percent', better: 'up', signed: true });
  add('portfolio-gain', 'Total gain', (t) => t.gain, { format: 'currency', currency: 'USD', better: 'up', signed: true });
  add('portfolio-gain-pct', 'Total gain (%)', (t) => (t.gainPct === null ? null : t.gainPct * 100), { format: 'percent', better: 'up', signed: true });
  add('portfolio-cost', 'Total cost', (t) => t.cost, { format: 'currency', currency: 'USD', better: 'none' });
  add('portfolio-count', 'Stocks held', (t) => t.positions, { format: 'plain', better: 'none' });
}
