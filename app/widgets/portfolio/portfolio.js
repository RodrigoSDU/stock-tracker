/*
 * Portfolio: the headline numbers. Value, today's change, total gain, cost.
 * Before there are prices it shows the total cost and says why there's no value.
 * Sizes: 2×1 shows the value and one line; wider or taller tiles show all four.
 */

import { h, loadCSS, append } from '../../../core/ui/dom.js';
import { toggle, button } from '../../../core/ui/form.js';
import { money, percent, direction } from '../../lib/portfolio.js';
import { snapshot, subscribe, getStatus } from '../../lib/live.js';
import { refreshPrices } from '../../lib/prices.js';
import { openPriceSetup } from '../../lib/price-setup.js';
import { marketOpen } from '../../lib/market.js';

loadCSS(new URL('./portfolio.css', import.meta.url));

const time = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** One labelled figure: "Today  +$130.00  +3.56%". */
function metric(label, amount, pct, { signed = true } = {}) {
  const dir = signed ? direction(amount) : 'flat';
  return h('div', { class: ['pf-metric', signed && `is-${dir}`] },
    h('span', { class: 'pf-m-label' }, label),
    h('span', { class: 'pf-m-value' }, money(amount, { signed, compact: true })),
    pct === undefined ? null : h('span', { class: 'pf-m-pct' }, percent(pct)));
}

/** @type {import('../../../core/types.js').WidgetDef} */
export default {
  type: 'portfolio',
  name: 'Portfolio',
  description: 'Value, today’s change and total gain.',
  icon: 'ring',
  size: { w: 4, h: 1, minW: 2, minH: 1, maxW: 10, maxH: 3 },
  resizable: true,
  defaults: () => ({ showCost: true }),

  mount(el, ctx) {
    const root = h('div', { class: 'pf', role: 'group', 'aria-label': 'Portfolio' });
    el.append(root);

    const render = () => {
      const { list, totals: t } = snapshot();
      const priced = t.value !== null;
      const asOf = priced ? Math.max(...list.map((p) => p.quoteAt || 0)) : 0;
      const metrics = h('div', { class: 'pf-metrics' },
        priced && t.dayChange !== null ? metric('Today', t.dayChange, t.dayPct) : null,
        priced ? metric('Total gain', t.gain, t.gainPct) : null,
        priced && ctx.props.showCost ? metric('Cost', t.cost, undefined, { signed: false }) : null);   // unpriced: the big number is the cost
      const st = getStatus();
      const unknown = st.unknown.filter((s) => list.some((p) => p.symbol === s));   // not watchlist-only tickers
      const setup = (text) => h('button', { class: 'pf-note pf-setup', type: 'button', onClick: () => openPriceSetup() }, text);
      const note = !t.positions ? h('div', { class: 'pf-note' }, 'Add stocks in Holdings.')
        : st.state === 'nokey' && !priced ? setup('Set up live prices →')
          : st.state === 'error' ? (/key/i.test(st.message) ? setup(st.message) : h('div', { class: 'pf-note is-warn' }, st.message))
            : !priced ? h('div', { class: 'pf-note' }, 'Getting prices…')
              : unknown.length ? h('div', { class: 'pf-note is-warn' }, `No price for ${unknown.join(', ')}.`)
                : t.priced < t.positions ? h('div', { class: 'pf-note' }, `${t.priced} of ${t.positions} stocks priced.`)
                  : asOf ? h('div', { class: 'pf-note' }, `${marketOpen() ? 'Prices as of' : 'Market closed · prices as of'} ${time(asOf)}${st.state === 'nokey' ? ' · live prices off' : ''}`)
                    : null;
      root.replaceChildren();
      append(root, [
        h('div', { class: 'pf-main' },
          h('div', { class: 'pf-label' }, priced ? 'Portfolio value' : 'Portfolio cost'),
          h('div', { class: 'pf-value' }, money(priced ? t.value : t.cost)),
          note),
        metrics.childElementCount ? metrics : null,
      ]);
      root.classList.toggle('is-priced', priced);
    };
    render();
    ctx.onDestroy(subscribe(render));
    return { update: render, refresh: () => refreshPrices({ force: true }) };   // the header's refresh button
  },

  settings(ctx) {
    return h('div', null,
      h('div', { class: 'button-row', style: { marginBottom: '10px' } },
        button({ label: 'Live prices…', iconName: 'refresh', onClick: () => openPriceSetup() })),
      toggle({ label: 'Show total cost', hint: 'Next to value and gains, once there are prices.', checked: ctx.props.showCost, onChange: (v) => ctx.update({ showCost: v }) }));
  },
};
