/*
 * Stat tile: sample widget. One big number with a label, the change since the
 * previous value, and a trend line (core/ui/charts.js) when there's room.
 *
 * Where the number comes from:
 *   - Manual (default): tap the tile and add values; they're kept in the
 *     widget's own storage (the last HISTORY_MAX), so the trend is per widget.
 *   - A source registered by the app, e.g. in app.config.js setup():
 *
 *       import { registerStatSource } from './widgets/stat/stat.js';
 *       const tx = api.data.collection('transactions');
 *       registerStatSource('balance', {
 *         label: 'Balance',
 *         get: () => tx.all().reduce((sum, t) => sum + t.amount, 0),   // NaN = no value yet
 *         subscribe: (onChange) => tx.subscribe(onChange),   // returns unsubscribe
 *         format: 'currency', better: 'up',                  // optional: set on the tile when picked
 *       });
 *
 *     Then pick it in the tile's Settings → Source. The tile records each new
 *     value it sees in its history (only while it's on the page).
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, toggle, button, segmented } from '../../core/ui/form.js';
import { sparkline, formatNumber } from '../../core/ui/charts.js';
import { getStatSource, listStatSources, change, tone } from './stat-data.js';

export { registerStatSource } from './stat-data.js';   // for apps: see the header comment

loadCSS(new URL('./stat.css', import.meta.url));

const HISTORY_KEY = 'history';    // ctx.storage: [{ t, v }], oldest first
const HISTORY_MAX = 90;

/* ── Formatting ─────────────────────────────────────────────────────────── */

/**
 * Format a value. 'percent' takes the number as typed (25 → 25%), not a fraction.
 * @param {number} v @param {Record<string, any>} p props
 */
export function formatStat(v, p, signed = false, short = false) {
  const style = p.format || 'plain';
  const currency = p.currency || 'USD';
  if (short && Math.abs(v) >= 1000 && style !== 'percent') {  // "$1.4K" when "$1,350.00" doesn't fit
    if (style !== 'currency') return formatNumber(v, { style: 'compact', signed });
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1, signDisplay: signed ? 'exceptZero' : 'auto' }).format(v);
  }
  const n = style === 'percent' ? v / 100 : v;
  return formatNumber(n, { style, currency, decimals: style === 'percent' ? 1 : undefined, signed });
}

const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * History lives in ctx.storage, which doesn't notify anyone. Stamping a prop
 * re-renders both views (tile and expanded). Deferred, so it's safe in mount().
 */
function touch(ctx) {
  queueMicrotask(() => ctx.update({ updatedAt: Date.now() }));
}

function setHistory(ctx, history) {
  if (history.length) ctx.storage.set(HISTORY_KEY, history.slice(-HISTORY_MAX));
  else ctx.storage.remove(HISTORY_KEY);
  touch(ctx);
}

const addValue = (ctx, v) => setHistory(ctx, [...ctx.storage.get(HISTORY_KEY, []), { t: Date.now(), v }]);

/** Text and tone of the "since last time" line. */
function changeLine(history, p) {
  const c = change(history);
  if (!c) return null;
  const pct = c.pct == null || p.format === 'percent' ? '' : ` · ${formatNumber(Math.abs(c.pct) / 100, { style: 'percent', decimals: 1 })}`;
  const arrow = c.dir === 'up' ? '▲' : c.dir === 'down' ? '▼' : '■';
  return {
    text: c.dir === 'flat' ? `${arrow} No change` : `${arrow} ${formatStat(c.delta, p, true)}${pct}`,
    tone: tone(c.dir, p.better || 'up'),
    label: c.dir === 'flat' ? 'No change since the previous value' : `${c.dir === 'up' ? 'Up' : 'Down'} ${formatStat(Math.abs(c.delta), p)} since the previous value`,
  };
}

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'stat',
  name: 'Stat',
  description: 'One number with its trend.',
  icon: 'stat',
  size: { w: 2, h: 1, minW: 1, minH: 1, maxW: 6, maxH: 4 },
  resizable: true,
  defaults: () => ({
    label: 'Steps',
    format: 'plain',      // plain | compact | currency | percent
    currency: 'USD',
    better: 'up',         // up | down | none: colours the change green/red
    showTrend: true,
    signed: false,        // "+" on positive values (gains, changes)
    source: null,         // null = manual, or a key from registerStatSource()
    updatedAt: 0,         // bumped when the history changes (re-renders both views)
  }),

  mount(el, ctx) {
    const label = h('div', { class: 'st-label' });
    const value = h('div', { class: 'st-value' });
    const delta = h('div', { class: 'st-delta' });
    const spark = sparkline({ values: [], label: 'Trend', area: true });
    const chart = h('div', { class: 'st-chart' }, spark.el);
    const tap = h('button', {
      class: 'st-tap', type: 'button', onClick: () => ctx.expand(),
    }, h('div', { class: 'st-text' }, label, value, delta));
    el.append(h('div', { class: 'st' }, tap, chart));
    ctx.onDestroy(spark.destroy);

    let stopSource = () => {};
    const watchSource = () => {
      stopSource();
      stopSource = () => {};
      const src = ctx.props.source && getStatSource(ctx.props.source);
      if (!src) return;
      const record = () => {
        const v = Number(src.get());
        const last = ctx.storage.get(HISTORY_KEY, []).at(-1);
        if (Number.isFinite(v) && v !== last?.v) addValue(ctx, v); // re-renders via touch()
      };
      record();
      stopSource = src.subscribe?.(record) || (() => {});
    };
    ctx.onDestroy(() => stopSource());

    const render = () => {
      const p = ctx.props;
      const history = ctx.storage.get(HISTORY_KEY, []);
      const last = history.at(-1);
      const src = getStatSource(p.source);
      label.textContent = p.label || src?.label || 'Stat';
      value.textContent = last ? formatStat(last.v, p, !!p.signed) : '–';
      if (last && value.scrollWidth > value.clientWidth) value.textContent = formatStat(last.v, p, !!p.signed, true);
      const line = changeLine(history, p);
      delta.textContent = line ? line.text : (last ? `As of ${when(last.t)}` : (src ? 'Waiting for data' : 'Tap to add a value'));
      delta.className = `st-delta${line ? ` is-${line.tone}` : ''}`;
      delta.setAttribute('aria-label', line?.label || delta.textContent);
      tap.setAttribute('aria-label', `${label.textContent}: ${value.textContent}. ${line?.label || ''} Open details.`);
      const showChart = p.showTrend && history.length >= 2;
      chart.hidden = !showChart;
      el.firstElementChild.classList.toggle('has-chart', showChart);
      if (showChart) spark.update({ values: history.map((e) => e.v), labels: history.map((e) => when(e.t)), format: (v) => formatStat(v, p), label: `${label.textContent} trend` });
    };

    render();
    watchSource();
    let source = ctx.props.source;
    return {
      update: (p) => { if (p.source !== source) { source = p.source; watchSource(); } render(); },
      resize: render,   // the value may need (or no longer need) the short format
    };
  },

  /** Full-screen view: bigger chart, add values, edit history. */
  expanded(el, ctx) {
    const label = h('div', { class: 'st-label' });
    const value = h('div', { class: 'st-big' });
    const delta = h('div', { class: 'st-delta' });
    const spark = sparkline({ values: [], label: 'Trend' });
    const chart = h('div', { class: 'st-chart st-chart--big' }, spark.el);
    ctx.onDestroy(spark.destroy);

    const input = h('input', {
      class: 'input', type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'New value', 'aria-label': 'New value',
      onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } },
    });
    const add = () => {
      const v = Number(input.value);
      if (input.value.trim() === '' || !Number.isFinite(v)) { input.focus(); return; }
      addValue(ctx, v);
      input.value = '';
      input.focus();
    };
    const manual = () => !ctx.props.source || !getStatSource(ctx.props.source);
    const addRow = h('div', { class: 'st-add' }, input, button({ label: 'Add', iconName: 'plus', variant: 'primary', onClick: add }));
    const list = h('ol', { class: 'st-history' });
    const clear = button({
      label: 'Clear history', iconName: 'trash', variant: 'danger',
      onClick: () => setHistory(ctx, []),
    });
    el.append(h('div', { class: 'st-expanded' }, h('div', null, label, value, delta), chart, addRow, list, h('div', { class: 'button-row' }, clear)));

    const render = () => {
      const p = ctx.props;
      const history = ctx.storage.get(HISTORY_KEY, []);
      const last = history.at(-1);
      label.textContent = p.label || getStatSource(p.source)?.label || 'Stat';
      value.textContent = last ? formatStat(last.v, p, !!p.signed) : '–';
      const line = changeLine(history, p);
      delta.textContent = line?.text || (last ? `As of ${when(last.t)}` : 'No values yet.');
      delta.className = `st-delta${line ? ` is-${line.tone}` : ''}`;
      chart.hidden = history.length < 2;
      if (history.length >= 2) spark.update({ values: history.map((e) => e.v), labels: history.map((e) => when(e.t)), format: (v) => formatStat(v, p), label: `${p.label} trend` });
      addRow.hidden = !manual();
      list.replaceChildren(...[...history].reverse().map((e, i) => h('li', null,
        h('span', { class: 'st-h-when' }, when(e.t)),
        h('span', { class: 'st-h-value' }, formatStat(e.v, p)),
        h('button', {
          class: 'st-h-del', type: 'button', 'aria-label': `Delete ${formatStat(e.v, p)} from ${when(e.t)}`, title: 'Delete',
          onClick: () => {
            const idx = history.length - 1 - i;
            setHistory(ctx, history.filter((_, j) => j !== idx));
          },
        }, icon('trash', { size: 15 })))));
      clear.disabled = !history.length;
    };
    render();
    return { update: render };
  },

  settings(ctx) {
    const p = ctx.props;
    const currency = field({
      label: 'Currency code', value: p.currency, placeholder: 'USD', hint: 'ISO code, e.g. USD, EUR, BRL.',
      attrs: { maxlength: 3, autocapitalize: 'characters' },
      onInput: (v) => { const c = v.trim().toUpperCase(); if (/^[A-Z]{3}$/.test(c)) ctx.update({ currency: c }); },
    });
    currency.hidden = p.format !== 'currency';

    const labelField = field({ label: 'Label', value: p.label, placeholder: getStatSource(p.source)?.label || 'Steps', onInput: (v) => ctx.update({ label: v.trim() }) });
    const labelInput = /** @type {HTMLInputElement} */ (labelField.querySelector('input'));
    const formatPicker = () => segmented({
      label: 'Format', value: ctx.props.format,
      options: [{ value: 'plain', label: '123' }, { value: 'compact', label: '1.2K' }, { value: 'currency', label: '$' }, { value: 'percent', label: '%' }],
      onChange: (v) => { ctx.update({ format: v }); currency.hidden = v !== 'currency'; },
    });
    const betterPicker = () => segmented({
      label: 'Better when', value: ctx.props.better,
      options: [{ value: 'up', label: 'Higher' }, { value: 'down', label: 'Lower' }, { value: 'none', label: 'Neither' }],
      onChange: (v) => ctx.update({ better: v }),
    });
    let formatRow = formatPicker(), betterRow = betterPicker();
    const signedRow = toggle({ label: 'Show + on positive values', hint: 'For gains and changes.', checked: !!p.signed, onChange: (v) => ctx.update({ signed: v }) });

    // Picking a source takes its label (unless you typed your own), format and direction.
    const pickSource = (key) => {
      const src = getStatSource(key);
      const prevSrc = getStatSource(ctx.props.source);
      const ownLabel = ctx.props.label && ctx.props.label !== 'Steps' && ctx.props.label !== prevSrc?.label;
      ctx.update({
        source: key,
        ...(ownLabel ? {} : { label: '' }),
        ...(src?.format ? { format: src.format } : {}),
        ...(src?.currency ? { currency: src.currency } : {}),
        ...(src?.better ? { better: src.better } : {}),
        signed: !!src?.signed,
      });
      if (!ownLabel) labelInput.value = '';
      labelInput.placeholder = src?.label || 'Steps';
      currency.hidden = ctx.props.format !== 'currency';
      const nextFormat = formatPicker(), nextBetter = betterPicker();
      formatRow.replaceWith(nextFormat); betterRow.replaceWith(nextBetter);
      formatRow = nextFormat; betterRow = nextBetter;
      /** @type {HTMLInputElement} */ (signedRow.querySelector('input')).checked = !!ctx.props.signed;
    };
    const sources = listStatSources();
    const options = [{ value: '', label: 'Manual' }, ...sources.map(([key, s]) => ({ value: key, label: s.label }))];
    let sourcePicker = null;
    if (sources.length && sources.length <= 2) {
      sourcePicker = segmented({ label: 'Source', value: p.source ?? '', options, onChange: (v) => pickSource(v || null) });
    } else if (sources.length) {   // many sources: a dropdown
      const id = `st-src-${ctx.id}`;
      const select = h('select', { id, class: 'input', onChange: () => pickSource(select.value || null) },
        options.map((o) => h('option', { value: o.value, selected: o.value === (p.source ?? '') }, o.label)));
      sourcePicker = h('div', { class: 'form-field' }, h('label', { class: 'form-label', for: id }, 'Source'), select);
    }

    return h('div', null,
      labelField,
      sourcePicker,
      formatRow,
      currency,
      betterRow,
      signedRow,
      toggle({ label: 'Show trend line', hint: 'Needs two values and a tall or wide tile.', checked: p.showTrend, onChange: (v) => ctx.update({ showTrend: v }) }));
  },
};
