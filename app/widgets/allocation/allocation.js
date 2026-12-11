/*
 * Allocation: how the portfolio splits across stocks, as a donut with a legend.
 * By value once every stock has a price; by cost until then (or if you choose).
 * Each stock keeps its colour: parts are in the order the stocks were first
 * added, not by size, so a stock overtaking another doesn't repaint them.
 */

import { h, loadCSS } from '../../../core/ui/dom.js';
import { segmented } from '../../../core/ui/form.js';
import { donut } from '../../../core/ui/charts.js';
import { snapshot, subscribe } from '../../lib/live.js';
import { lots } from '../../lib/store.js';
import { money, allocation } from '../../lib/portfolio.js';

loadCSS(new URL('./allocation.css', import.meta.url));

/** @type {import('../../../core/types.js').WidgetDef} */
export default {
  type: 'allocation',
  name: 'Allocation',
  description: 'How your money splits across stocks.',
  icon: 'ring',
  size: { w: 2, h: 2, minW: 2, minH: 2, maxW: 10, maxH: 6 },
  resizable: true,
  defaults: () => ({ basis: 'value' }),   // value | cost

  mount(el, ctx) {
    const label = h('div', { class: 'al-label' });
    const note = h('div', { class: 'al-note' });
    const chart = donut({ segments: [], label: 'Allocation', format: (v) => money(v) });
    ctx.onDestroy(chart.destroy);
    const body = h('div', { class: 'al-chart' }, chart.el);
    const empty = h('p', { class: 'al-empty' }, 'Add stocks in Holdings to see how they split.');
    el.append(h('div', { class: 'al' }, h('div', { class: 'al-head' }, label, note), body, empty));

    const render = () => {
      const { list, totals: t } = snapshot();
      const a = allocation(list, lots.all().map((l) => l.symbol), ctx.props.basis);
      body.hidden = !a.parts.length;
      empty.hidden = !!a.parts.length;
      label.textContent = a.basis === 'value' ? 'Allocation · value' : 'Allocation · cost';
      note.textContent = ctx.props.basis === 'value' && a.basis === 'cost' && t.positions
        ? 'By cost until every stock has a price' : '';
      chart.update({
        segments: a.parts,
        centerValue: money(a.total, { compact: true, whole: true }),
        centerLabel: `${a.parts.length} ${a.parts.length === 1 ? 'stock' : 'stocks'}`,
        label: `Allocation by ${a.basis}`,
      });
    };
    render();
    ctx.onDestroy(subscribe(render));
    return { update: render };
  },

  settings(ctx) {
    return h('div', null,
      segmented({
        label: 'Split by', value: ctx.props.basis,
        hint: 'Value needs live prices for every stock; until then it shows cost.',
        options: [{ value: 'value', label: 'Value' }, { value: 'cost', label: 'Cost' }],
        onChange: (v) => ctx.update({ basis: v }),
      }));
  },
};
