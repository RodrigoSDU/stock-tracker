/*
 * Value history: the portfolio's value over time, from the daily snapshots
 * the app saves while it's open (app/lib/history-log.js).
 * The headline is the gain over the range: what the market did, leaving
 * out money added with new buys.
 */

import { h, loadCSS, append } from '../../../core/ui/dom.js';
import { button } from '../../../core/ui/form.js';
import { confirmDialog } from '../../../core/ui/confirm.js';
import { toast } from '../../../core/ui/toast.js';
import { sparkline } from '../../../core/ui/charts.js';
import { money, direction } from '../../lib/portfolio.js';
import { snapshot, subscribe } from '../../lib/live.js';
import { history } from '../../lib/history-log.js';
import { RANGES, pointsIn, periodChange, dayLabel, tradingDay } from '../../lib/history.js';

loadCSS(new URL('./history.css', import.meta.url));

const fill = (el, ...children) => { el.replaceChildren(); append(el, children); };
const RANGE_WORDS = { '1m': 'past month', '3m': 'past 3 months', '1y': 'past year', all: 'since' };

/** @type {import('../../../core/types.js').WidgetDef} */
export default {
  type: 'history',
  name: 'Value history',
  description: 'Your portfolio’s value over time, one point a day.',
  icon: 'stat',
  size: { w: 4, h: 2, minW: 2, minH: 2, maxW: 10, maxH: 6 },
  resizable: true,
  defaults: () => ({ range: '3m' }),

  mount(el, ctx) {
    const label = h('div', { class: 'hi-label' });
    const big = h('div', { class: 'hi-big' });
    const sub = h('div', { class: 'hi-sub' });
    const rangeBtns = RANGES.map((r) => h('button', {
      class: 'hi-range', type: 'button', 'aria-pressed': 'false',
      onClick: () => ctx.update({ range: r.value }),
    }, r.label));
    const ranges = h('div', { class: 'hi-ranges', role: 'group', 'aria-label': 'Range' }, rangeBtns);
    const spark = sparkline({ values: [], label: 'Portfolio value', area: true, format: (v) => money(v) });
    ctx.onDestroy(spark.destroy);
    const chart = h('div', { class: 'hi-chart' }, spark.el);
    const axis = h('div', { class: 'hi-axis', 'aria-hidden': 'true' });
    const empty = h('p', { class: 'hi-empty' });
    el.append(h('div', { class: 'hi' },
      h('div', { class: 'hi-head' }, h('div', { class: 'hi-figures' }, label, big, sub), ranges),
      chart, axis, empty));

    const render = () => {
      const range = RANGES.some((r) => r.value === ctx.props.range) ? ctx.props.range : '3m';
      rangeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(RANGES[i].value === range)));
      const all = history.all();
      const today = tradingDay(Date.now());
      const pts = pointsIn(all, range, today);
      const ch = periodChange(pts);
      const { totals: t } = snapshot();

      const show = !!ch;
      chart.hidden = axis.hidden = !show;
      empty.hidden = show;
      if (!show) {
        const saved = pointsIn(all, 'all', today).length;
        empty.textContent = !t.positions ? 'Add stocks in Holdings to start a history.'
          : saved === 0 ? 'Starts once every stock has a price. The app saves one point a day while it’s open.'
            : saved === 1 ? 'Today’s value is saved. Open the app on another trading day to see a line.'
              : 'Not enough history in this range yet.';
        label.textContent = 'Value history';
        big.textContent = money(pts.at(-1)?.value ?? t.value ?? null);
        sub.textContent = '';
        return;
      }
      label.textContent = range === 'all' ? `Gain since ${dayLabel(pts[0].id)}` : `Gain, ${RANGE_WORDS[range]}`;
      big.textContent = money(ch.gain, { signed: true, compact: true });
      big.className = `hi-big is-${direction(ch.gain)}`;
      fill(sub,
        `Value ${money(pts.at(-1).value, { compact: true, whole: true })}`,
        ch.added ? ` · ${money(ch.added, { signed: true, compact: true, whole: true })} ${ch.added > 0 ? 'added' : 'removed'}` : null);
      spark.update({ values: pts.map((p) => p.value), labels: pts.map((p) => dayLabel(p.id)), label: `Portfolio value, ${pts.length} days` });
      const sameYear = pts[0].id.slice(0, 4) === pts.at(-1).id.slice(0, 4);
      fill(axis,
        h('span', null, dayLabel(pts[0].id, { year: !sameYear })),
        h('span', null, dayLabel(pts.at(-1).id, { year: !sameYear })));
    };
    render();
    ctx.onDestroy(history.subscribe(render));
    ctx.onDestroy(subscribe(render));
    return { update: render };
  },

  settings() {
    const count = () => history.size;
    return h('div', null,
      h('p', { class: 'form-hint', style: { margin: '0 0 12px' } },
        'The app saves your portfolio’s value once a day while it’s open and every stock has a price (Finnhub’s free plan has no past prices). Days the app isn’t opened are skipped. The history stays on this device and is included in backups.'),
      h('div', { class: 'button-row' },
        button({
          label: 'Clear history', iconName: 'trash', variant: 'danger',
          onClick: async () => {
            if (!count()) { toast('There’s no history to clear.'); return; }
            const ok = await confirmDialog({
              title: 'Clear the value history?',
              message: `${count()} saved ${count() === 1 ? 'day' : 'days'} will be deleted. Your stocks and buys stay.`,
              confirmText: 'Clear', danger: true,
            });
            if (ok) { history.clear(); toast('History cleared.'); }
          },
        })));
  },
};
