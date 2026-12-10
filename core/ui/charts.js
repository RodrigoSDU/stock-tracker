/*
 * Small SVG chart kit for widgets. No dependencies; loads its CSS on first use.
 *
 *   const spark = sparkline({ values: [3, 5, 4, 8], labels: dates, format: formatNumber });
 *   el.append(spark.el);           // fills its container; redraws on resize
 *   spark.update({ values });      // new data
 *   ctx.onDestroy(spark.destroy);  // stop observing when the widget goes away
 *
 * Charts: sparkline (trend), bars (compare a few values), donut (parts of a
 * whole, with legend), ring (progress toward a goal). Plus formatNumber().
 *
 * Built to the dataviz rules: series colours come from --chart-1…8 in a fixed
 * order (never cycled; extras fold into "Other"), 2px lines, bars ≤ 24px with
 * 4px rounded data ends, 2px surface gaps/rings, hairline baselines. Every
 * chart has hover/tap tooltips (text only, via textContent) and a hidden data
 * table for screen readers; colour never carries meaning alone.
 */

import { h, loadCSS } from './dom.js';

loadCSS(new URL('../../styles/charts.css', import.meta.url));

const NS = 'http://www.w3.org/2000/svg';
const MAX_SERIES = 8;

/** Series colour for slot i (0-based). Callers must not pass i ≥ 8: fold into "Other". */
export const seriesColor = (i) => (i < MAX_SERIES ? `var(--chart-${i + 1})` : 'var(--chart-other)');

/**
 * Format numbers for people: compact (1.2K, 3.4M), currency, percent, or plain.
 * @param {number} v
 * @param {{ style?: 'compact' | 'currency' | 'percent' | 'plain', currency?: string, decimals?: number, signed?: boolean }} [opts]
 */
export function formatNumber(v, { style = 'compact', currency = 'USD', decimals, signed = false } = {}) {
  if (!Number.isFinite(v)) return '–';
  /** @type {Intl.NumberFormatOptions} */
  const o = { signDisplay: signed ? 'exceptZero' : 'auto' };
  if (style === 'compact') Object.assign(o, { notation: 'compact', maximumFractionDigits: decimals ?? 1 });
  if (style === 'currency') Object.assign(o, { style: 'currency', currency, maximumFractionDigits: decimals ?? 2 });
  if (style === 'percent') Object.assign(o, { style: 'percent', maximumFractionDigits: decimals ?? 0 });
  if (style === 'plain') Object.assign(o, { maximumFractionDigits: decimals ?? 2 });
  return new Intl.NumberFormat(undefined, o).format(v);
}

/* ── Plumbing ──────────────────────────────────────────────────────────── */

function svgEl(tag, attrs = {}, style = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const [k, v] of Object.entries(style)) el.style.setProperty(k, v);
  return el;
}

/** Shared tooltip: value first (strong), label second. Text only. */
let tipEl = null;
let tipTimer = 0;
function showTip(clientX, clientY, rows, title) {
  if (!tipEl) {
    tipEl = h('div', { class: 'chart-tip', role: 'tooltip' });
    document.body.append(tipEl);
  }
  tipEl.replaceChildren(
    ...(title ? [h('div', { class: 'chart-tip-title' }, title)] : []),
    ...rows.map((r) => h('div', { class: 'chart-tip-row' },
      r.color && h('span', { class: 'chart-tip-key', style: { background: r.color } }),
      h('strong', null, r.value),
      r.label && h('span', { class: 'chart-tip-label' }, r.label))));
  tipEl.classList.add('show');
  const { width, height } = tipEl.getBoundingClientRect();
  const x = Math.min(Math.max(8, clientX - width / 2), innerWidth - width - 8);
  const y = clientY - height - 14 < 8 ? clientY + 18 : clientY - height - 14;
  tipEl.style.transform = `translate(${x}px, ${y}px)`;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(hideTip, 2500); // touch has no "leave"
}
function hideTip() {
  clearTimeout(tipTimer);
  tipEl?.classList.remove('show');
}

/** Visually hidden data table (screen readers / the table view). */
function dataTable(caption, rows) {
  return h('table', null,
    h('caption', null, caption),
    h('tbody', null, rows.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, v)))));
}

/**
 * Common frame: a figure that fills its container and redraws on resize.
 * @param {string} kind @param {string} label @param {(w: number, h: number) => void} draw
 */
function frame(kind, label, draw) {
  const svg = svgEl('svg', { class: 'chart-svg', 'aria-hidden': 'true' });
  const overlay = h('div', { class: 'chart-overlay' });
  // sr-only on a wrapper: a <table> ignores the 1px width and would widen the page.
  const table = h('div', { class: 'sr-only' });
  const root = h('figure', { class: ['chart', `chart-${kind}`], role: 'figure', 'aria-label': label }, svg, overlay, table);
  const redraw = () => {
    const w = svg.clientWidth, hgt = svg.clientHeight;
    if (!w || !hgt) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
    svg.replaceChildren();
    draw(w, hgt);
  };
  const ro = new ResizeObserver(redraw);
  ro.observe(svg);
  setTimeout(redraw, 0); // first draw as soon as the caller has inserted it, without waiting for a frame
  root.addEventListener('pointerleave', hideTip);
  return { root, svg, overlay, table, redraw, destroy: () => { ro.disconnect(); hideTip(); } };
}

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const finite = (arr) => (arr || []).map(Number).filter(Number.isFinite);

/* ── Sparkline ─────────────────────────────────────────────────────────── */

/**
 * A trend line, optionally with a soft area. Hover/tap shows the nearest point.
 * @param {{ values: number[], labels?: string[], color?: string, area?: boolean,
 *   format?: (v: number) => string, label?: string, min?: number, max?: number }} opts
 */
export function sparkline(opts) {
  let o = { area: true, color: seriesColor(0), format: (v) => formatNumber(v), label: 'Trend', ...opts };
  let pts = [];
  /** @type {SVGElement | null} */ let cross = null;
  /** @type {SVGElement | null} */ let dot = null;

  const f = frame('spark', o.label, (w, hgt) => {
    const vals = finite(o.values);
    pts = [];
    if (vals.length < 2) return;
    const pad = 6;
    const min = o.min ?? Math.min(...vals), max = o.max ?? Math.max(...vals);
    const span = max - min || 1;
    const x = (i) => pad + (i * (w - pad * 2)) / (vals.length - 1);
    const y = (v) => (max === min ? hgt / 2 : pad + (1 - (v - min) / span) * (hgt - pad * 2));
    pts = vals.map((v, i) => [x(i), y(v), v, i]);
    const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');

    if (o.area) {
      f.svg.append(svgEl('path', { d: `${line}L${pts.at(-1)[0]},${hgt}L${pts[0][0]},${hgt}Z` }, { fill: o.color, 'fill-opacity': '0.14', stroke: 'none' }));
    }
    f.svg.append(svgEl('path', { d: line, fill: 'none', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, { stroke: o.color }));
    const [lx, ly] = pts.at(-1);
    f.svg.append(svgEl('circle', { cx: lx, cy: ly, r: 4, 'stroke-width': 2 }, { fill: o.color, stroke: 'var(--surface)' }));
    cross = svgEl('line', { y1: 0, y2: hgt, 'stroke-width': 1, visibility: 'hidden' }, { stroke: 'var(--chart-grid)' });
    dot = svgEl('circle', { r: 4, 'stroke-width': 2, visibility: 'hidden' }, { fill: o.color, stroke: 'var(--surface)' });
    f.svg.append(cross, dot);
  });

  const onMove = (e) => {
    if (!pts.length) return;
    const r = f.svg.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const p = pts.reduce((best, q) => (Math.abs(q[0] - mx) < Math.abs(best[0] - mx) ? q : best));
    cross.setAttribute('x1', p[0]); cross.setAttribute('x2', p[0]); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]); dot.setAttribute('visibility', 'visible');
    showTip(r.left + p[0], r.top + p[1], [{ value: o.format(p[2]), label: o.labels?.[p[3]] ?? '' }]);
  };
  const onLeave = () => { cross?.setAttribute('visibility', 'hidden'); dot?.setAttribute('visibility', 'hidden'); hideTip(); };
  f.root.addEventListener('pointermove', onMove);
  f.root.addEventListener('pointerdown', onMove);
  f.root.addEventListener('pointerleave', onLeave);

  const renderTable = () => {
    const vals = finite(o.values);
    f.table.replaceChildren(dataTable(o.label, vals.map((v, i) => [o.labels?.[i] ?? String(i + 1), o.format(v)])));
    if (vals.length) {
      f.root.setAttribute('aria-label', `${o.label}: ${o.format(vals[0])} to ${o.format(vals.at(-1))}, high ${o.format(Math.max(...vals))}, low ${o.format(Math.min(...vals))}`);
    }
  };
  renderTable();

  return {
    el: f.root,
    update(next) { o = { ...o, ...next }; renderTable(); f.redraw(); },
    destroy: f.destroy,
  };
}

/* ── Bars ──────────────────────────────────────────────────────────────── */

/** Bar path with a 4px rounded data end and a square end at the baseline. */
function barPath(x, w, y0, y1) {
  const up = y1 < y0;
  const len = Math.abs(y0 - y1);
  const r = Math.min(4, w / 2, len);
  const top = y1;
  if (len < 0.5) return '';
  return up
    ? `M${x},${y0}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${y0}Z`
    : `M${x},${y0}V${top - r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top - r}V${y0}Z`;
}

/**
 * Columns for a handful of values (one series). Negative values hang below the baseline.
 * @param {{ data: { label: string, value: number }[], color?: string,
 *   format?: (v: number) => string, label?: string, highlightLast?: boolean }} opts
 */
export function bars(opts) {
  let o = { color: seriesColor(0), format: (v) => formatNumber(v), label: 'Values', highlightLast: false, ...opts };

  const f = frame('bars', o.label, (w, hgt) => {
    const data = (o.data || []).filter((d) => Number.isFinite(d.value));
    if (!data.length) return;
    const pad = 4;
    const lo = Math.min(0, ...data.map((d) => d.value));
    const hi = Math.max(0, ...data.map((d) => d.value));
    const span = hi - lo || 1;
    const y = (v) => pad + (1 - (v - lo) / span) * (hgt - pad * 2);
    const y0 = y(0);
    const band = w / data.length;
    const bw = clamp(band - 2, 2, 24); // ≤ 24px, ≥ 2px surface gap between bars

    f.svg.append(svgEl('line', { x1: 0, x2: w, y1: y0, y2: y0, 'stroke-width': 1 }, { stroke: 'var(--chart-grid)' }));
    data.forEach((d, i) => {
      const x = i * band + (band - bw) / 2;
      const muted = o.highlightLast && i < data.length - 1;
      const bar = svgEl('path', { d: barPath(x, bw, y0, y(d.value)), class: 'chart-mark' },
        { fill: muted ? `color-mix(in srgb, ${o.color} 45%, var(--surface))` : o.color });
      const hit = svgEl('rect', { x: i * band, y: 0, width: band, height: hgt, fill: 'transparent', class: 'chart-hit' });
      const show = (e) => {
        f.svg.querySelectorAll('.chart-mark').forEach((m) => m.classList.toggle('is-hover', m === bar));
        const r = f.svg.getBoundingClientRect();
        showTip(e.clientX ?? r.left + x + bw / 2, r.top + Math.min(y0, y(d.value)), [{ value: o.format(d.value), label: d.label }]);
      };
      hit.addEventListener('pointermove', show);
      hit.addEventListener('pointerdown', show);
      f.svg.append(bar, hit);
    });
  });
  f.root.addEventListener('pointerleave', () => f.svg.querySelectorAll('.is-hover').forEach((m) => m.classList.remove('is-hover')));

  const renderTable = () => f.table.replaceChildren(dataTable(o.label, (o.data || []).map((d) => [d.label, o.format(d.value)])));
  renderTable();

  return {
    el: f.root,
    update(next) { o = { ...o, ...next }; renderTable(); f.redraw(); },
    destroy: f.destroy,
  };
}

/* ── Donut ─────────────────────────────────────────────────────────────── */

/** More than 8 parts: keep the 7 largest, fold the rest into "Other". */
function foldSegments(segments) {
  const list = (segments || []).filter((s) => Number.isFinite(s.value) && s.value > 0);
  if (list.length <= MAX_SERIES) return list.map((s, i) => ({ ...s, color: seriesColor(i) }));
  const sorted = [...list].sort((a, b) => b.value - a.value);
  const keep = sorted.slice(0, MAX_SERIES - 1);
  const other = sorted.slice(MAX_SERIES - 1).reduce((sum, s) => sum + s.value, 0);
  return [...keep.map((s, i) => ({ ...s, color: seriesColor(i) })), { label: 'Other', value: other, color: 'var(--chart-other)' }];
}

/**
 * Parts of a whole, with a legend (name + share) and an optional centre figure.
 * Colours follow the order of `segments` (keep that order stable across updates).
 * @param {{ segments: { label: string, value: number }[], format?: (v: number) => string,
 *   centerValue?: string, centerLabel?: string, label?: string, legend?: boolean }} opts
 */
export function donut(opts) {
  let o = { format: (v) => formatNumber(v), label: 'Breakdown', legend: true, ...opts };
  let parts = [];

  const legend = h('ul', { class: 'chart-legend' });
  const center = h('div', { class: 'chart-center' });
  const f = frame('donut', o.label, (w, hgt) => {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) return;
    const size = Math.min(w, hgt);
    const cx = w / 2, cy = hgt / 2;
    const outer = size / 2 - 1;
    const thick = clamp(outer * 0.3, 6, 22);
    const r = outer - thick / 2;
    const circ = 2 * Math.PI * r;
    const gap = parts.length > 1 ? 2 : 0; // 2px surface gap between parts
    let offset = 0;
    for (const p of parts) {
      const len = (p.value / total) * circ;
      const arc = svgEl('circle', {
        cx, cy, r, fill: 'none', 'stroke-width': thick, class: 'chart-mark',
        'stroke-dasharray': `${Math.max(0, len - gap)} ${circ}`, 'stroke-dashoffset': -offset,
        transform: `rotate(-90 ${cx} ${cy})`,
      }, { stroke: p.color });
      const show = (e) => {
        f.svg.querySelectorAll('.chart-mark').forEach((m) => m.classList.toggle('is-hover', m === arc));
        showTip(e.clientX, e.clientY, [{ value: o.format(p.value), label: `${p.label} · ${formatNumber(p.value / total, { style: 'percent' })}`, color: p.color }]);
      };
      arc.addEventListener('pointermove', show);
      arc.addEventListener('pointerdown', show);
      f.svg.append(arc);
      offset += len;
    }
  });
  f.root.addEventListener('pointerleave', () => f.svg.querySelectorAll('.is-hover').forEach((m) => m.classList.remove('is-hover')));
  f.overlay.append(center);
  f.root.append(legend);

  const render = () => {
    parts = foldSegments(o.segments);
    const total = parts.reduce((s, p) => s + p.value, 0);
    center.replaceChildren(
      o.centerValue != null && h('div', { class: 'chart-center-value' }, o.centerValue),
      o.centerLabel && h('div', { class: 'chart-center-label' }, o.centerLabel));
    legend.hidden = !o.legend || parts.length < 2;
    legend.replaceChildren(...parts.map((p) => h('li', null,
      h('span', { class: 'chart-swatch', style: { background: p.color } }),
      h('span', { class: 'chart-legend-label' }, p.label),
      h('span', { class: 'chart-legend-value' }, formatNumber(total ? p.value / total : 0, { style: 'percent' })))));
    f.table.replaceChildren(dataTable(o.label, parts.map((p) => [p.label, `${o.format(p.value)} (${formatNumber(total ? p.value / total : 0, { style: 'percent' })})`])));
  };
  render();

  return {
    el: f.root,
    update(next) { o = { ...o, ...next }; render(); f.redraw(); },
    destroy: f.destroy,
  };
}

/* ── Ring (progress) ───────────────────────────────────────────────────── */

/**
 * Progress toward a goal. The track is a light step of the same hue.
 * @param {{ value: number, max?: number, color?: string, text?: string, caption?: string, label?: string }} opts
 */
export function ring(opts) {
  let o = { max: 1, color: seriesColor(0), label: 'Progress', ...opts };
  const center = h('div', { class: 'chart-center' });

  const f = frame('ring', o.label, (w, hgt) => {
    const size = Math.min(w, hgt);
    const cx = w / 2, cy = hgt / 2;
    const thick = clamp(size * 0.1, 4, 14);
    const r = size / 2 - thick / 2 - 1;
    const circ = 2 * Math.PI * r;
    const p = clamp((o.value || 0) / (o.max || 1), 0, 1);
    f.svg.append(svgEl('circle', { cx, cy, r, fill: 'none', 'stroke-width': thick }, { stroke: `color-mix(in srgb, ${o.color} 20%, var(--surface))` }));
    if (p > 0) {
      f.svg.append(svgEl('circle', {
        cx, cy, r, fill: 'none', 'stroke-width': thick, 'stroke-linecap': 'round',
        'stroke-dasharray': `${p * circ} ${circ}`, transform: `rotate(-90 ${cx} ${cy})`,
      }, { stroke: o.color }));
    }
  });
  f.overlay.append(center);

  const render = () => {
    const p = clamp((o.value || 0) / (o.max || 1), 0, 1);
    const text = o.text ?? formatNumber(p, { style: 'percent' });
    center.replaceChildren(h('div', { class: 'chart-center-value' }, text), o.caption && h('div', { class: 'chart-center-label' }, o.caption));
    f.root.setAttribute('aria-label', `${o.label}: ${text}${o.caption ? ` ${o.caption}` : ''}`);
    f.table.replaceChildren();
  };
  render();

  return {
    el: f.root,
    update(next) { o = { ...o, ...next }; render(); f.redraw(); },
    destroy: f.destroy,
  };
}
