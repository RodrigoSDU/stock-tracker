/*
 * ─────────────────────────────────────────────────────────────────────────────
 *  WIDGET TEMPLATE: copy this folder to start a new widget type.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 *  1. Copy widgets/_template/ to app/widgets/<your-widget>/ (in a clone) and
 *     rename both files, e.g. app/widgets/habit/habit.js + habit.css.
 *  2. Fix the import paths: from app/widgets/<x>/ the core is '../../../core/…'.
 *  3. Change `type` (unique, saved in layouts, never rename it later), `name`,
 *     `icon`, and the CSS class prefix ("tpl-") in both files.
 *  4. Register it in app.config.js:  widgets: [note, counter, clock, habit]
 *  5. Delete the parts marked OPTIONAL that you don't need.
 *
 *  What this example does: a tap counter that remembers when it was last
 *  tapped ("3 min ago", updated every minute) and keeps a short history of
 *  taps in its own storage, shown in a full-screen view.
 *
 *  Where data goes:
 *    ctx.props    small settings/state saved in the layout (title, count).
 *                 Change with ctx.update(); exported with the layout.
 *    ctx.storage  bigger data for THIS widget only (the tap history);
 *                 deleted with the widget, copied when it's duplicated.
 *    ctx.shared   data shared by every widget of this type (caches).
 *    api.data.collection('name')   records shared across widget types.
 *
 *  Rules: build DOM with h() or textContent (never innerHTML), style only
 *  inside your widget, and clean up anything ctx doesn't clean up for you.
 *  Full contract: core/types.js (WidgetDef, WidgetCtx, WidgetHooks) and the README.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, button, toggle } from '../../core/ui/form.js';

loadCSS(new URL('./template.css', import.meta.url));

const HISTORY_KEY = 'history';   // ctx.storage key
const HISTORY_MAX = 50;

/** "just now", "5 min ago", "2 h ago", "3 days ago". Pure helper: easy to test. */
export function timeAgo(ts, now = Date.now()) {
  if (!ts) return 'never';
  const min = Math.floor((now - ts) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'template',              // ← rename. Unique; saved in layouts; never change it once used.
  name: 'Template',              // shown in the picker and the options sheet
  description: 'A starting point for new widgets.',
  icon: 'widget',                // a name from core/ui/icons.js (or api.ui.registerIcon your own)

  // Size in grid cells. min/max limit resizing; omit them for no limit.
  size: { w: 2, h: 1, minW: 1, minH: 1, maxW: 4, maxH: 3 },
  resizable: true,               // false = always exactly size.w × size.h
  // fullWidth: true,            // OPTIONAL: always span every column (headings, banners)

  // Props for a new instance. Keep them small and JSON-safe.
  defaults: () => ({ title: 'Taps', count: 0, lastAt: 0, showTime: true }),

  /**
   * Build the widget inside `el` (a size container: see template.css).
   * Runs again if you return no update() and props change.
   */
  mount(el, ctx) {
    const title = h('div', { class: 'tpl-title' });
    const value = h('div', { class: 'tpl-value' });
    const when = h('div', { class: 'tpl-when' });
    const tap = h('button', {
      class: 'tpl-tap', type: 'button',
      onClick: () => {
        const now = Date.now();
        // Bigger data → this widget's own storage. Written first, so views that
        // re-render on the props change below already see it.
        const history = ctx.storage.get(HISTORY_KEY, []);
        ctx.storage.set(HISTORY_KEY, [now, ...history].slice(0, HISTORY_MAX));
        // Small state → props (re-renders via update() below).
        ctx.update({ count: ctx.props.count + 1, lastAt: now });
      },
    }, title, value, when);

    // OPTIONAL: a button that opens the full-screen view (needs `expanded` below).
    const open = h('button', {
      class: 'tpl-open', type: 'button', 'aria-label': 'Open history', title: 'Open history',
      onClick: () => ctx.expand(),
    }, icon('expand', { size: 15 }));

    el.append(h('div', { class: 'tpl' }, tap, open));

    const render = (p) => {
      title.textContent = p.title;
      value.textContent = p.count.toLocaleString();
      when.textContent = `Last: ${timeAgo(p.lastAt)}`;
      when.hidden = !p.showTime;
      tap.setAttribute('aria-label', `${p.title}: ${p.count}. Tap to add one.`);
    };
    render(ctx.props);

    // OPTIONAL: a clock-aligned timer. Paused while the widget is off screen or
    // the app is hidden (runs once when it's back); stopped for you on removal.
    ctx.every('minute', () => { when.textContent = `Last: ${timeAgo(ctx.props.lastAt)}`; });

    // OPTIONAL: anything ctx doesn't manage (listeners on window, subscriptions…):
    // const stop = someStore.subscribe(render);  ctx.onDestroy(stop);

    return {
      update: render,              // props changed: redraw instead of re-mounting
      // resize({ w, h }) {},     // OPTIONAL: size in cells changed (CSS container queries often suffice)
      // visible() {}, hidden() {},   // OPTIONAL: scrolled into/out of view, app shown/hidden
      // async refresh() {        // OPTIONAL: reload remote data; shows the header refresh button
      //   const { data } = await api.net.getJSON('https://…', { cacheFor: 600_000 });
      // },
      // destroy() {},            // OPTIONAL: last-chance cleanup (prefer ctx.onDestroy)
    };
  },

  /**
   * OPTIONAL: full-screen view, opened with ctx.expand(). Gets its own ctx
   * (ctx.view === 'expanded', ctx.close()). Changes made here reach the tile too.
   */
  expanded(el, ctx) {
    const list = h('ol', { class: 'tpl-history' });
    const summary = h('p', { class: 'tpl-summary' });
    const clear = button({
      label: 'Clear history', iconName: 'trash', variant: 'danger',
      onClick: () => { ctx.storage.remove(HISTORY_KEY); ctx.update({ count: 0, lastAt: 0 }); },
    });
    el.append(h('div', { class: 'tpl-expanded' }, summary, list, h('div', { class: 'button-row' }, clear)));

    const render = () => {
      const history = ctx.storage.get(HISTORY_KEY, []);
      summary.textContent = `${ctx.props.count.toLocaleString()} taps in total. The last ${HISTORY_MAX} are kept.`;
      list.replaceChildren(...(history.length
        ? history.map((ts) => h('li', null, new Date(ts).toLocaleString(), h('span', { class: 'tpl-ago' }, timeAgo(ts))))
        : [h('li', { class: 'tpl-empty' }, 'No taps yet.')]));
    };
    render();
    ctx.every('minute', render);
    return { update: render };
  },

  /** OPTIONAL: content of the settings part of the options sheet. */
  settings(ctx) {
    return h('div', null,
      field({ label: 'Title', value: ctx.props.title, onInput: (v) => ctx.update({ title: v.trim() || 'Taps' }) }),
      toggle({ label: 'Show last tap time', checked: ctx.props.showTime, onChange: (v) => ctx.update({ showTime: v }) }),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Reset to 0', iconName: 'reset', onClick: () => ctx.update({ count: 0, lastAt: 0 }) })));
  },
};
