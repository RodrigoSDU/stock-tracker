/*
 * Holdings: every stock you own, worked out from the buys you entered.
 *   Tile         one row per stock: shares, average cost, value or cost, gain
 *   Full screen  each stock with its buys; tap a buy to edit or delete it
 * The + button (or "Add a stock") opens the form in app/lib/lot-form.js.
 */

import { h, loadCSS, append } from '../../../core/ui/dom.js';

/** replaceChildren that skips null and flattens arrays, like h(). */
const fill = (el, ...children) => { el.replaceChildren(); append(el, children); };
import { icon } from '../../../core/ui/icons.js';
import { button, segmented } from '../../../core/ui/form.js';
import { openLotForm } from '../../lib/lot-form.js';
import { money, sharePrice, percent, shareCount, direction, lotCost } from '../../lib/portfolio.js';
import { snapshot, subscribe, getStatus } from '../../lib/live.js';
import { refreshPrices } from '../../lib/prices.js';

loadCSS(new URL('./holdings.css', import.meta.url));

/** Which stock the full-screen view scrolls to (set just before ctx.expand()). */
const openOn = new Map();


/** "+$600.00 (+25.00%)" with an up/down class, or null without a price. */
function change(amount, pct, cls) {
  if (amount === null) return null;
  return h('span', { class: [cls, `is-${direction(amount)}`] }, `${money(amount, { signed: true })} (${percent(pct)})`);
}

/** @type {import('../../../core/types.js').WidgetDef} */
export default {
  type: 'holdings',
  name: 'Holdings',
  description: 'The stocks you own: shares, cost and gain.',
  icon: 'stat',
  size: { w: 4, h: 3, minW: 2, minH: 2, maxW: 10, maxH: 8 },
  resizable: true,
  defaults: () => ({ sort: 'value' }),   // value | symbol

  mount(el, ctx) {
    const count = h('span', { class: 'hl-count' });
    const add = h('button', {
      class: 'hl-icon-btn', type: 'button', 'aria-label': 'Add a stock', title: 'Add a stock',
      onClick: () => openLotForm(),
    }, icon('plus', { size: 18 }));
    const open = h('button', {
      class: 'hl-icon-btn', type: 'button', 'aria-label': 'Open all buys', title: 'Open all buys',
      onClick: () => ctx.expand(),
    }, icon('expand', { size: 16 }));
    const total = h('div', { class: 'hl-total' });
    const list = h('ul', { class: 'hl-list' });
    const empty = h('div', { class: 'hl-empty' },
      h('p', null, 'No stocks yet.'),
      button({ label: 'Add a stock', iconName: 'plus', variant: 'primary', onClick: () => openLotForm() }));
    el.append(h('div', { class: 'hl' },
      h('div', { class: 'hl-head' }, h('span', { class: 'hl-title' }, 'Holdings'), count, add, open), total, list, empty));

    const render = () => {
      const { list: all, totals: t } = snapshot();
      const { unknown } = getStatus();
      if (ctx.props.sort === 'symbol') all.sort((a, b) => a.symbol.localeCompare(b.symbol));
      count.textContent = all.length ? String(all.length) : '';
      empty.hidden = all.length > 0;
      list.hidden = total.hidden = all.length === 0;
      open.hidden = all.length === 0;
      fill(total,
        h('span', { class: 'hl-total-value' }, money(t.value ?? t.cost)),
        h('span', { class: 'hl-total-sub' }, t.value === null ? 'total cost' : 'value'),
        change(t.gain, t.gainPct, 'hl-gain'));
      fill(list, all.map((p) => h('li', null, h('button', {
        class: 'hl-row', type: 'button',
        'aria-label': `${p.symbol}: ${shareCount(p.shares)} shares, average cost ${sharePrice(p.avgCost)}, ${p.value === null ? `cost ${money(p.cost)}` : `value ${money(p.value)}, gain ${money(p.gain, { signed: true })}`}. Open.`,
        onClick: () => { openOn.set(ctx.id, p.symbol); ctx.expand(); },
      },
      h('span', { class: 'hl-left' },
        h('span', { class: 'hl-symbol' }, p.symbol),
        h('span', { class: 'hl-sub' }, `${shareCount(p.shares)} sh · avg ${sharePrice(p.avgCost)}`)),
      h('span', { class: 'hl-right' },
        h('span', { class: 'hl-value' }, money(p.value ?? p.cost, { compact: true })),
        change(p.gain, p.gainPct, 'hl-sub')
          || (unknown.includes(p.symbol) ? h('span', { class: 'hl-sub is-unknown' }, 'no price: check ticker') : h('span', { class: 'hl-sub' }, 'cost')))))));
    };
    render();
    ctx.onDestroy(subscribe(render));
    return { update: render, refresh: () => refreshPrices({ force: true }) };   // the header's refresh button
  },

  /** Full screen: every stock with its buys. */
  expanded(el, ctx) {
    const focus = openOn.get(ctx.id);
    openOn.delete(ctx.id);
    const body = h('div', { class: 'hl-x' });
    el.append(body);

    const render = () => {
      const { list: all, totals: t } = snapshot();
      fill(body,
        h('div', { class: 'hl-x-summary' },
          h('div', null, h('div', { class: 'hl-x-label' }, 'Total cost'), h('div', { class: 'hl-x-big' }, money(t.cost))),
          t.value === null ? null : h('div', null, h('div', { class: 'hl-x-label' }, 'Value'), h('div', { class: 'hl-x-big' }, money(t.value))),
          button({ label: 'Add a stock', iconName: 'plus', variant: 'primary', onClick: () => openLotForm() })),
        all.length ? null : h('p', { class: 'hl-x-none' }, 'No stocks yet. Add one with its ticker, the number of shares and the price you paid.'),
        all.map((p) => h('section', { class: 'hl-x-pos', id: `hl-${ctx.id}-${p.symbol}` },
          h('div', { class: 'hl-x-pos-head' },
            h('h3', null, p.symbol),
            h('span', { class: 'hl-x-pos-sum' },
              `${shareCount(p.shares)} shares · avg ${sharePrice(p.avgCost)} · cost ${money(p.cost)}`,
              p.value === null ? null : ` · now ${sharePrice(p.price)}, value ${money(p.value)} `,
              change(p.gain, p.gainPct, 'hl-x-gain')),
            h('button', {
              class: 'hl-icon-btn', type: 'button', 'aria-label': `Add a ${p.symbol} buy`, title: `Add a ${p.symbol} buy`,
              onClick: () => openLotForm({ symbol: p.symbol }),
            }, icon('plus', { size: 18 }))),
          h('ul', { class: 'hl-x-lots' }, p.lots.map((l) => h('li', null, h('button', {
            class: 'hl-x-lot', type: 'button',
            'aria-label': `Edit: ${shareCount(l.shares)} shares at ${sharePrice(l.price)}${l.date ? `, ${l.date}` : ''}`,
            onClick: () => openLotForm({ lot: l }),
          },
          h('span', { class: 'hl-x-lot-date' }, l.date || 'No date'),
          h('span', { class: 'hl-x-lot-main' }, `${shareCount(l.shares)} × ${sharePrice(l.price)}`, l.note ? h('span', { class: 'hl-x-lot-note' }, l.note) : null),
          h('span', { class: 'hl-x-lot-total' }, money(lotCost(l))),
          icon('edit', { size: 14 }))))))));
    };
    render();
    ctx.onDestroy(subscribe(render));
    if (focus) requestAnimationFrame(() => el.querySelector(`#hl-${ctx.id}-${CSS.escape(focus)}`)?.scrollIntoView({ block: 'start' }));
    return { update: render };
  },

  settings(ctx) {
    return h('div', null,
      segmented({
        label: 'Sort by', value: ctx.props.sort,
        options: [{ value: 'value', label: 'Size' }, { value: 'symbol', label: 'Ticker' }],
        onChange: (v) => ctx.update({ sort: v }),
      }));
  },
};
