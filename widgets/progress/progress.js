/*
 * Progress ring: sample widget. Progress toward a goal ("6 of 8 glasses"),
 * drawn with the ring chart from core/ui/charts.js.
 *
 * - Tap the ring to add a step; − takes one off.
 * - Resets every day, week (from Monday) or month, or never. Each finished
 *   period is kept in the widget's storage (the last PAST_MAX) for the
 *   history and the streak in the full-screen view.
 * - Can follow an app value instead (Settings → Source): it uses the same
 *   sources as the stat tile, see registerStatSource() in widgets/stat/stat.js.
 *   e.g. "spent this month" against a budget as the goal.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, button, segmented } from '../../core/ui/form.js';
import { ring } from '../../core/ui/charts.js';
import { getStatSource, listStatSources } from '../stat/stat-data.js';
import { periodKey, streak, periodLabel, fmt, ringColor } from './progress-data.js';

loadCSS(new URL('./progress.css', import.meta.url));

const PAST_KEY = 'past';     // ctx.storage: [{ key, value, goal }], newest first
const PAST_MAX = 60;
const PERIOD_WORD = { day: 'day', week: 'week', month: 'month' };

/** The value shown: from the app source if one is picked, else the widget's own. */
const valueOf = (p) => {
  const src = getStatSource(p.source);
  const v = src ? Number(src.get()) : p.value;
  return Number.isFinite(v) ? v : 0;
};

/**
 * Start a new period if the day/week/month changed: file the old one under
 * "past" and start again from 0. Does nothing if the period hasn't changed.
 */
function rolloverNow(ctx) {
  const p = ctx.props;
  if (p.period === 'none' || getStatSource(p.source)) return;
  const key = periodKey(new Date(), p.period);
  if (key === p.periodKey) return;
  if (!p.periodKey) { ctx.update({ periodKey: key }); return; }   // first run: keep a starting value
  const past = ctx.storage.get(PAST_KEY, []);
  ctx.storage.set(PAST_KEY, [{ key: p.periodKey, value: p.value, goal: p.goal }, ...past].slice(0, PAST_MAX));
  ctx.update({ value: 0, periodKey: key });
}
/** Deferred version: safe in mount() and in update hooks. */
const rollover = (ctx) => queueMicrotask(() => rolloverNow(ctx));

/** "6 of 8 glasses", "Goal reached", plus a streak when there is one. */
function describe(ctx) {
  const p = ctx.props;
  const v = valueOf(p);
  const met = v >= p.goal;
  const n = streak(ctx.storage.get(PAST_KEY, []), p.periodKey, met, p.period);
  const unit = p.unit ? ` ${p.unit}` : '';
  return {
    v, met,
    text: met ? 'Goal reached' : `${fmt(Math.max(0, p.goal - v))}${unit} to go`,
    streak: n >= 2 ? `${n} ${PERIOD_WORD[p.period]}s in a row` : '',
    aria: `${p.label}: ${fmt(v)} of ${fmt(p.goal)}${unit}. ${met ? 'Goal reached.' : ''}`,
  };
}

const ringOpts = (p, v) => ({
  value: v, max: p.goal, text: `${fmt(v)}/${fmt(p.goal)}`, caption: p.unit || '', label: p.label,
  color: ringColor(v, p.goal),   // blue → green as it fills
});

const step = (ctx, dir) => {
  rolloverNow(ctx);   // the first tap after midnight counts for the new day
  ctx.update({ value: Math.max(0, +(ctx.props.value + dir * ctx.props.step).toFixed(4)) });
};

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'progress',
  name: 'Progress ring',
  description: 'Progress toward a goal, e.g. 6 of 8 glasses a day.',
  icon: 'ring',
  size: { w: 2, h: 2, minW: 1, minH: 1, maxW: 4, maxH: 4 },
  resizable: true,
  defaults: () => ({
    label: 'Water', unit: 'glasses', value: 0, goal: 8, step: 1,
    period: 'day',        // day | week | month | none
    periodKey: '',        // which period `value` belongs to (see progress-data.js)
    source: null,         // a registerStatSource() key, or null for manual
    updatedAt: 0,         // bumped when the history is cleared (re-renders both views)
  }),

  mount(el, ctx) {
    const chart = ring({ value: 0, max: 1 });
    ctx.onDestroy(chart.destroy);
    const tap = h('button', { class: 'pg-tap', type: 'button', onClick: () => step(ctx, 1) }, chart.el);
    const label = h('div', { class: 'pg-label' });
    const sub = h('div', { class: 'pg-sub' });
    const dec = h('button', {
      class: 'pg-btn pg-dec', type: 'button', 'aria-label': 'Take one off', title: 'Take one off',
      onClick: () => step(ctx, -1),
    }, icon('minus', { size: 14, strokeWidth: 2.5 }));
    const open = h('button', {
      class: 'pg-btn pg-open', type: 'button', 'aria-label': 'Open details', title: 'Open details',
      onClick: () => ctx.expand(),
    }, icon('expand', { size: 14 }));
    const root = h('div', { class: 'pg' }, tap, h('div', { class: 'pg-info' }, label, sub), dec, open);
    el.append(root);

    const render = () => {
      const p = ctx.props;
      const d = describe(ctx);
      const manual = !getStatSource(p.source);
      chart.update(ringOpts(p, d.v));
      label.textContent = p.label;
      sub.textContent = d.streak || d.text;
      root.classList.toggle('is-met', d.met);
      tap.disabled = !manual;
      dec.hidden = !manual;
      tap.setAttribute('aria-label', `${d.aria}${manual ? ` Tap to add ${fmt(p.step)}.` : ''}`);
    };
    render();
    rollover(ctx);
    ctx.every('minute', () => rollover(ctx));

    // App source: redraw when its data changes.
    let stop = () => {};
    const watch = () => { stop(); stop = getStatSource(ctx.props.source)?.subscribe?.(render) || (() => {}); };
    watch();
    ctx.onDestroy(() => stop());
    let source = ctx.props.source;
    return { update: (p) => { if (p.source !== source) { source = p.source; watch(); } render(); rollover(ctx); } };
  },

  /** Full-screen view: big ring, set the value, past periods and the streak. */
  expanded(el, ctx) {
    const chart = ring({ value: 0, max: 1 });
    ctx.onDestroy(chart.destroy);
    const title = h('div', { class: 'pg-x-title' });
    const sub = h('div', { class: 'pg-x-sub' });
    const input = h('input', {
      class: 'input pg-x-input', type: 'number', step: 'any', min: 0, inputmode: 'decimal', 'aria-label': 'Value',
      onChange: () => { const v = Number(input.value); if (input.value !== '' && Number.isFinite(v) && v >= 0) ctx.update({ value: v }); },
    });
    const controls = h('div', { class: 'pg-x-controls' },
      button({ label: '', iconName: 'minus', attrs: { 'aria-label': 'Take one off' }, onClick: () => step(ctx, -1) }),
      input,
      button({ label: '', iconName: 'plus', variant: 'primary', attrs: { 'aria-label': 'Add one' }, onClick: () => step(ctx, 1) }));
    const pastTitle = h('h3', { class: 'pg-x-h' }, 'Earlier');
    const list = h('ol', { class: 'pg-past' });
    el.append(h('div', { class: 'pg-expanded' }, title, h('div', { class: 'pg-x-ring' }, chart.el), sub, controls, pastTitle, list));

    const render = () => {
      const p = ctx.props;
      const d = describe(ctx);
      const manual = !getStatSource(p.source);
      chart.update(ringOpts(p, d.v));
      title.textContent = `${p.label}${p.period !== 'none' && manual ? ` · ${periodLabel(p.periodKey, p.period)}` : ''}`;
      sub.textContent = [d.text, d.streak].filter(Boolean).join(' · ');
      controls.hidden = !manual;
      if (document.activeElement !== input) input.value = String(p.value);
      const past = ctx.storage.get(PAST_KEY, []);
      pastTitle.hidden = !past.length;
      list.replaceChildren(...past.map((e) => {
        const met = e.value >= e.goal;
        return h('li', { class: met ? 'is-met' : '' },
          h('span', { class: 'pg-past-when' }, periodLabel(e.key, p.period)),
          h('span', { class: 'pg-past-value' }, `${fmt(e.value)} / ${fmt(e.goal)}`),
          h('span', { class: 'pg-past-mark', 'aria-label': met ? 'Goal met' : 'Goal missed' }, met ? icon('check', { size: 16, strokeWidth: 2.5 }) : '–'));
      }));
    };
    render();
    const stop = getStatSource(ctx.props.source)?.subscribe?.(render) || (() => {});
    ctx.onDestroy(() => stop());
    return { update: render };
  },

  settings(ctx) {
    const p = ctx.props;
    const num = (v, min) => { const n = Number(v); return Number.isFinite(n) && n >= min ? n : null; };
    const sources = listStatSources();
    return h('div', null,
      field({ label: 'Label', value: p.label, placeholder: 'Water', onInput: (v) => ctx.update({ label: v.trim() || 'Progress' }) }),
      sources.length ? segmented({
        label: 'Source', value: p.source ?? null,
        options: [{ value: null, label: 'Manual' }, ...sources.map(([key, s]) => ({ value: key, label: s.label }))],
        onChange: (v) => ctx.update({ source: v }),
      }) : null,
      field({
        label: 'Goal', type: 'number', value: String(p.goal), attrs: { min: 0.01, step: 'any', inputMode: 'decimal' },
        onChange: (v) => { const n = num(v, 0.01); if (n != null) ctx.update({ goal: n }); },
      }),
      field({ label: 'Unit', value: p.unit, placeholder: 'glasses, km, pages…', onInput: (v) => ctx.update({ unit: v.trim() }) }),
      field({
        label: 'Step', hint: 'Added by each tap.', type: 'number', value: String(p.step), attrs: { min: 0.01, step: 'any', inputMode: 'decimal' },
        onChange: (v) => { const n = num(v, 0.01); if (n != null) ctx.update({ step: n }); },
      }),
      segmented({
        label: 'Starts over', value: p.period,
        options: [{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }, { value: 'none', label: 'Never' }],
        // Changing it starts the current period now (nothing is filed under past).
        onChange: (v) => ctx.update({ period: v, periodKey: periodKey(new Date(), v) }),
      }),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Reset to 0', iconName: 'reset', onClick: () => ctx.update({ value: 0 }) }),
        button({ label: 'Clear history', iconName: 'trash', onClick: () => { ctx.storage.remove(PAST_KEY); ctx.update({ updatedAt: Date.now() }); } })));
  },
};
