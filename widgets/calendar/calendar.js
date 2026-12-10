/*
 * Mini calendar: sample widget.
 *   2×2 and up   a month: ‹ › to browse, tap the title to go back to today
 *   1 row        this week
 *   1 column     today's date
 *
 * Tapping a day either opens it in the full-screen view (its events) or
 * marks it (a simple habit tracker), per Settings → "Tapping a day".
 * Marks are kept in the widget's storage.
 *
 * Apps can put their own data on it (dots on days, a list per day) with
 * registerCalendarSource() from ./calendar-data.js: see the example there.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { segmented, toggle, button, field } from '../../core/ui/form.js';
import {
  dayKey, fromKey, weekStart, weekdayNames, monthGrid, weekOf, shiftMonth,
  listCalendarSources, eventsByDay,
} from './calendar-data.js';

export { registerCalendarSource } from './calendar-data.js';   // for apps: see the header comment

loadCSS(new URL('./calendar.css', import.meta.url));

const MARKS_KEY = 'marks';   // ctx.storage: ['YYYY-MM-DD', …]
const MARKS_MAX = 1000;

/** Which day the full-screen view opens on (set just before ctx.expand()). */
const openOn = new Map();

const longDate = (key) => fromKey(key).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const monthTitle = ({ year, month }, style = 'long') => new Date(year, month, 1).toLocaleDateString([], { month: /** @type {any} */ (style), year: 'numeric' });

/** Sources this widget shows: all registered ones except those turned off. */
const shownSources = (p) => listCalendarSources().map(([k]) => k).filter((k) => !(p.hiddenSources || []).includes(k));

function getMarks(ctx) { return new Set(ctx.storage.get(MARKS_KEY, [])); }
function toggleMark(ctx, key) {
  const marks = getMarks(ctx);
  if (marks.has(key)) marks.delete(key); else marks.add(key);
  ctx.storage.set(MARKS_KEY, [...marks].sort().slice(-MARKS_MAX));
  ctx.update({ updatedAt: Date.now() });   // storage doesn't notify: re-render both views
}

/** Redraw `root` with `draw`, keeping keyboard focus on the same day or control. */
function keepFocus(root, draw) {
  const a = /** @type {HTMLElement | null} */ (root.contains(document.activeElement) ? document.activeElement : null);
  const key = a?.dataset.key, label = a?.getAttribute('aria-label');
  draw();
  if (!a) return;
  const again = key ? root.querySelector(`[data-key="${key}"]`) : [...root.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label);
  /** @type {HTMLElement | null} */ (again)?.focus();
}

/** Subscribe to the shown sources; returns one unsubscribe. */
function watchSources(p, fn) {
  const stops = listCalendarSources()
    .filter(([k]) => shownSources(p).includes(k))
    .map(([, s]) => s.subscribe?.(fn) || (() => {}));
  return () => stops.forEach((s) => s());
}

/**
 * Day cells for a grid.
 * @param {{ key: string, day: number, inMonth: boolean }[]} cells
 * @param {{ today: string, marks: Set<string>, events: Map<string, any[]>, selected?: string, markMode: boolean, onPick: (key: string) => void }} o
 */
function dayButtons(cells, o) {
  return cells.map((c) => {
    const n = o.events.get(c.key)?.length || 0;
    const marked = o.marks.has(c.key);
    const parts = [longDate(c.key), c.key === o.today && 'today', marked && 'marked', n && `${n} event${n > 1 ? 's' : ''}`].filter(Boolean);
    return h('button', {
      type: 'button',
      class: ['cal-day', !c.inMonth && 'is-out', c.key === o.today && 'is-today', marked && 'is-marked', n && 'has-events', c.key === o.selected && 'is-selected'],
      'aria-label': parts.join(', '),
      'aria-pressed': o.markMode ? String(marked) : null,
      dataset: { key: c.key },
      onClick: () => o.onPick(c.key),
    }, h('span', { class: 'cal-num' }, String(c.day)), n ? h('span', { class: 'cal-dot', 'aria-hidden': 'true' }) : null);
  });
}

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'calendar',
  name: 'Mini calendar',
  description: 'This month at a glance. Can mark days.',
  icon: 'calendar',
  size: { w: 2, h: 2, minW: 1, minH: 1, maxW: 6, maxH: 5 },
  resizable: true,
  defaults: () => ({
    title: '',            // optional label above the calendar
    weekStart: 'auto',    // auto | mon | sun
    tap: 'open',          // open | mark: what tapping a day does
    hiddenSources: [],    // registerCalendarSource keys turned off for this widget
    updatedAt: 0,         // bumped when marks change (re-renders both views)
  }),

  mount(el, ctx) {
    const now = new Date();
    let view = { year: now.getFullYear(), month: now.getMonth() };
    let today = dayKey(now);
    const root = h('div', { class: 'cal' });
    el.append(root);

    const pick = (key) => {
      if (ctx.props.tap === 'mark') toggleMark(ctx, key);
      else { openOn.set(ctx.id, key); ctx.expand(); }
    };

    const render = () => keepFocus(root, draw);
    const draw = () => {
      const p = ctx.props;
      const { w, h: rows } = ctx.size;
      const start = weekStart(p.weekStart);
      const marks = getMarks(ctx);
      const markMode = p.tap === 'mark';
      const mode = w >= 2 && rows >= 2 ? 'month' : rows === 1 && w >= 2 ? 'week' : 'day';
      root.className = `cal cal--${mode}`;
      const label = p.title ? [h('div', { class: 'cal-label' }, p.title)] : [];   // replaceChildren would print null

      if (mode === 'day') {
        const d = new Date();
        const key = dayKey(d);
        root.replaceChildren(...label, h('button', {
          class: ['cal-today-card', marks.has(key) && 'is-marked'], type: 'button',
          'aria-label': `Today, ${longDate(key)}${marks.has(key) ? ', marked' : ''}`, 'aria-pressed': markMode ? String(marks.has(key)) : null,
          onClick: () => pick(key),
        },
        h('span', { class: 'cal-tc-week' }, d.toLocaleDateString([], { weekday: 'short' })),
        h('span', { class: 'cal-tc-day' }, String(d.getDate())),
        h('span', { class: 'cal-tc-month' }, d.toLocaleDateString([], { month: 'short' }))));
        return;
      }

      const cells = mode === 'month' ? monthGrid(view.year, view.month, start) : weekOf(new Date(), start);
      const events = eventsByDay(cells[0].key, cells.at(-1).key, shownSources(p));
      const opts = { today, marks, events, markMode, onPick: pick };
      const names = weekdayNames(start, 'narrow').map((n) => h('span', { class: 'cal-wd', 'aria-hidden': 'true' }, n));

      if (mode === 'week') {
        root.replaceChildren(...label, h('div', { class: 'cal-grid' }, names, dayButtons(cells, opts)));
        return;
      }

      const isThisMonth = view.year === new Date().getFullYear() && view.month === new Date().getMonth();
      const markCount = markMode ? cells.filter((c) => c.inMonth && marks.has(c.key)).length : 0;
      root.replaceChildren(
        ...label,
        h('div', { class: 'cal-head' },
          h('button', {
            class: 'cal-title', type: 'button', title: 'Back to today', 'aria-label': `${monthTitle(view)}${isThisMonth ? '' : '. Back to today'}`,
            onClick: () => { const t = new Date(); view = { year: t.getFullYear(), month: t.getMonth() }; render(); },
          }, monthTitle(view, w >= 3 ? 'long' : 'short')),   // "Dec 2026" on 2-column tiles
          markMode && markCount ? h('span', { class: 'cal-count', title: 'Marked this month' }, `${markCount} ✓`) : null,
          h('button', { class: 'cal-nav', type: 'button', 'aria-label': 'Previous month', onClick: () => { view = shiftMonth(view, -1); render(); } }, icon('back', { size: 16 })),
          h('button', { class: 'cal-nav cal-next', type: 'button', 'aria-label': 'Next month', onClick: () => { view = shiftMonth(view, 1); render(); } }, icon('back', { size: 16 }))),
        h('div', { class: 'cal-grid', style: { gridTemplateRows: `auto repeat(${cells.length / 7}, 1fr)` } }, names, dayButtons(cells, opts)));
    };

    render();
    // A new day at midnight (checked each minute; paused while hidden, run on return).
    ctx.every('minute', () => { const t = dayKey(new Date()); if (t !== today) { today = t; render(); } });
    let stop = watchSources(ctx.props, render);
    ctx.onDestroy(() => stop());
    let hidden = JSON.stringify(ctx.props.hiddenSources || []);
    return {
      update: (p) => {
        const nextHidden = JSON.stringify(p.hiddenSources || []);
        if (nextHidden !== hidden) { hidden = nextHidden; stop(); stop = watchSources(p, render); }
        render();
      },
      resize: render,   // month / week / day depends on the size
    };
  },

  /** Full-screen view: the month and the selected day's marks and events. */
  expanded(el, ctx) {
    let selected = openOn.get(ctx.id) || dayKey(new Date());
    openOn.delete(ctx.id);
    const sel = fromKey(selected);
    let view = { year: sel.getFullYear(), month: sel.getMonth() };
    const label = h('h2', { class: 'cal-x-label' });
    const root = h('div', { class: 'cal cal--month cal--big' });
    const panel = h('div', { class: 'cal-panel' });
    el.append(h('div', { class: 'cal-expanded' }, label, root, panel));

    const render = () => keepFocus(el, draw);
    const draw = () => {
      const p = ctx.props;
      label.textContent = p.title || '';
      label.hidden = !p.title;
      const start = weekStart(p.weekStart);
      const marks = getMarks(ctx);
      const cells = monthGrid(view.year, view.month, start);
      const events = eventsByDay(cells[0].key, cells.at(-1).key, shownSources(p));
      root.replaceChildren(
        h('div', { class: 'cal-head' },
          h('button', {
            class: 'cal-title', type: 'button', title: 'Back to today',
            onClick: () => { const t = new Date(); selected = dayKey(t); view = { year: t.getFullYear(), month: t.getMonth() }; render(); },
          }, monthTitle(view)),
          h('button', { class: 'cal-nav', type: 'button', 'aria-label': 'Previous month', onClick: () => { view = shiftMonth(view, -1); render(); } }, icon('back', { size: 18 })),
          h('button', { class: 'cal-nav cal-next', type: 'button', 'aria-label': 'Next month', onClick: () => { view = shiftMonth(view, 1); render(); } }, icon('back', { size: 18 }))),
        h('div', { class: 'cal-grid', style: { gridTemplateRows: `auto repeat(${cells.length / 7}, 1fr)` } },
          weekdayNames(start, 'short').map((n) => h('span', { class: 'cal-wd', 'aria-hidden': 'true' }, n)),
          dayButtons(cells, {
            today: dayKey(new Date()), marks, events, selected, markMode: false,
            onPick: (key) => {
              selected = key;
              const d = fromKey(key);
              if (d.getMonth() !== view.month) view = { year: d.getFullYear(), month: d.getMonth() };
              render();
            },
          })));

      // The selected day
      const dayEvents = eventsByDay(selected, selected, shownSources(p)).get(selected) || [];
      const marked = marks.has(selected);
      const sourceLabel = Object.fromEntries(listCalendarSources().map(([k, s]) => [k, s.label]));
      panel.replaceChildren(
        h('h3', { class: 'cal-panel-title' }, longDate(selected)),
        dayEvents.length
          ? h('ul', { class: 'cal-events' }, dayEvents.map((e) => h('li', null,
            h('span', { class: 'cal-ev-title' }, e.title),
            h('span', { class: 'cal-ev-source' }, sourceLabel[e.source] || e.source))))
          : h('p', { class: 'cal-none' }, listCalendarSources().length ? 'Nothing on this day.' : 'No events: apps can add them (see registerCalendarSource).'),
        button({
          label: marked ? 'Marked: tap to unmark' : 'Mark this day', iconName: 'check', variant: marked ? 'primary' : '',
          attrs: { 'aria-pressed': String(marked) }, onClick: () => toggleMark(ctx, selected),
        }));
    };
    render();
    const stop = watchSources(ctx.props, render);
    ctx.onDestroy(stop);
    return { update: render };
  },

  settings(ctx) {
    const p = ctx.props;
    const sources = listCalendarSources();
    return h('div', null,
      field({ label: 'Title', value: p.title || '', placeholder: 'Optional, e.g. Workouts', onInput: (v) => ctx.update({ title: v.trim() }) }),
      segmented({
        label: 'Week starts on', value: p.weekStart,
        options: [{ value: 'auto', label: 'Auto' }, { value: 'mon', label: 'Monday' }, { value: 'sun', label: 'Sunday' }],
        onChange: (v) => ctx.update({ weekStart: v }),
      }),
      segmented({
        label: 'Tapping a day', value: p.tap,
        options: [{ value: 'open', label: 'Opens it' }, { value: 'mark', label: 'Marks it' }],
        onChange: (v) => ctx.update({ tap: v }),
      }),
      ...sources.map(([key, s]) => toggle({
        label: `Show ${s.label}`, checked: !(p.hiddenSources || []).includes(key),
        onChange: (on) => {
          const hiddenNow = new Set(ctx.props.hiddenSources || []);
          if (on) hiddenNow.delete(key); else hiddenNow.add(key);
          ctx.update({ hiddenSources: [...hiddenNow] });
        },
      })),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Clear marks', iconName: 'trash', onClick: () => { ctx.storage.remove(MARKS_KEY); ctx.update({ updatedAt: Date.now() }); } })));
  },
};
