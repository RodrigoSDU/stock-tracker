/*
 * The canvas: turns layout.widgets into positioned DOM, mounts widget types,
 * draws the grid overlay and keeps the canvas tall enough to scroll forever.
 *
 * Pixel geometry (pad = gap):
 *   pitchX = (canvasWidth - gap) / columns        one column + one gap
 *   pitchY = pitchX (square cells) or rowHeight + gap
 *   left   = pad + x * pitchX     width  = w * pitchX - gap
 *   top    = pad + y * pitchY     height = h * pitchY - gap
 */

import { layout, prefs, ui } from './state.js';
import { getWidgetType } from './registry.js';
import { updateProps, removeWidget } from './layout.js';
import { scoped } from './storage.js';
import { bottom } from './grid.js';
import { h, clear } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { openSheet } from './ui/sheet.js';
import { confirmDialog } from './ui/confirm.js';
import { toast } from './ui/toast.js';
import { button } from './ui/form.js';

let config;
let canvasEl;
let previewEl;
let emptyEl;
let metrics = null;
let overrideId = null;   // widget being dragged: its position is controlled by interact.js
const instances = new Map(); // id → { item, def, el, body, ctx, hooks, silent }

/* ── Setup ─────────────────────────────────────────────────────────────── */

export function initCanvas(cfg, el) {
  config = cfg;
  canvasEl = el;
  document.documentElement.style.setProperty('--canvas-max', `${cfg.grid.maxWidth}px`);

  previewEl = h('div', { class: 'drop-preview', hidden: true });
  emptyEl = h('div', { class: 'canvas-empty' },
    icon('widget', { size: 32, strokeWidth: 1.5 }),
    h('p', { class: 'canvas-empty-title' }, 'No widgets yet'),
    h('p', { class: 'canvas-empty-hint' }, 'Tap + to add one. Long-press a widget to rearrange.'));
  canvasEl.append(previewEl, emptyEl);

  measure();
  sync(layout.get().widgets);

  layout.subscribe((s) => sync(s.widgets));
  prefs.subscribe((p, prev) => {
    if (p.columns !== prev.columns) { measure(); positionAll(layout.get().widgets); }
    if (p.showGrid !== prev.showGrid) updateGridVisibility();
  });
  ui.subscribe((s, prev) => {
    if (s.editMode !== prev.editMode) {
      updateGridVisibility();
      for (const inst of instances.values()) inst.el.tabIndex = s.editMode ? 0 : -1;
    }
  });

  // Re-measure when the canvas width changes (rotation, window resize, a scrollbar appearing).
  // Compare with the width the grid was measured at, not a fresh read.
  new ResizeObserver(() => {
    if (canvasEl.clientWidth === metrics.width) return;
    canvasEl.classList.remove('animate');
    measure();
    positionAll(layout.get().widgets);
    for (const inst of instances.values()) inst.hooks?.resize?.(sizeOf(inst.item));
    requestAnimationFrame(() => requestAnimationFrame(() => canvasEl.classList.add('animate')));
  }).observe(canvasEl);

  addEventListener('resize', () => updateHeight(layout.get().widgets));
  updateGridVisibility();

  // Turn on position transitions only after the first paint, so nothing slides in on load.
  requestAnimationFrame(() => requestAnimationFrame(() => canvasEl.classList.add('animate')));
}

/* ── Geometry ──────────────────────────────────────────────────────────── */

function measure() {
  const cols = prefs.get().columns;
  const gap = config.grid.gap;
  const width = canvasEl.clientWidth;
  const pitchX = (width - gap) / cols;
  const pitchY = config.grid.rowHeight ? config.grid.rowHeight + gap : pitchX;
  metrics = { cols, gap, pad: gap, width, pitchX, pitchY };
  drawGrid();
}

export const getMetrics = () => metrics;
export const getCanvasEl = () => canvasEl;

export function rectFor(item) {
  const { pad, gap, pitchX, pitchY } = metrics;
  return {
    left: pad + item.x * pitchX,
    top: pad + item.y * pitchY,
    width: item.w * pitchX - gap,
    height: item.h * pitchY - gap,
  };
}

/** Set an element's pixel position/size inside the canvas. */
export function placeAt(el, left, top, width, height) {
  el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  if (width != null) el.style.width = `${width}px`;
  if (height != null) el.style.height = `${height}px`;
}

function place(el, item) {
  const r = rectFor(item);
  placeAt(el, r.left, r.top, r.width, r.height);
}

/** Position every widget from `items` (skipping the one being dragged) and resize the canvas. */
export function positionAll(items) {
  for (const item of items) {
    const inst = instances.get(item.id);
    if (inst && item.id !== overrideId) place(inst.el, item);
  }
  updateHeight(items);
}

/** Canvas height = content + most of a screen of empty rows, so there is always room below. */
export function updateHeight(items) {
  const { pad, pitchY } = metrics;
  const content = pad + bottom(items) * pitchY;
  const header = document.getElementById('app-header')?.offsetHeight || 0;
  const minimum = innerHeight - header;
  canvasEl.style.height = `${Math.max(minimum, content + innerHeight * 0.75)}px`;
}

/** Grid row at the top of the visible area (where new widgets are placed). */
export function rowAtViewportTop() {
  const header = document.getElementById('app-header')?.getBoundingClientRect().bottom || 0;
  const top = header - canvasEl.getBoundingClientRect().top;
  return Math.max(0, Math.floor((top - metrics.pad) / metrics.pitchY));
}

export function setOverride(id) { overrideId = id; }

export function showPreview(item) {
  if (!item) { previewEl.hidden = true; return; }
  previewEl.hidden = false;
  place(previewEl, item);
}

/* ── Grid overlay ──────────────────────────────────────────────────────── */

/** Redraw the grid pattern (call after the theme changes). */
export function drawGrid() {
  if (!metrics || !canvasEl) return;
  const { pitchX, pitchY, gap, pad } = metrics;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--grid-cell').trim() || 'rgba(255,255,255,.04)';
  const radius = Math.min(10, (pitchX - gap) / 6);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${pitchX}' height='${pitchY}'>` +
    `<rect width='${pitchX - gap}' height='${pitchY - gap}' rx='${radius}' fill='${color}'/></svg>`;
  canvasEl.style.setProperty('--grid-bg', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  canvasEl.style.setProperty('--grid-size', `${pitchX}px ${pitchY}px`);
  canvasEl.style.setProperty('--grid-pos', `${pad}px ${pad}px`);
}

function updateGridVisibility() {
  canvasEl.classList.toggle('grid-visible', prefs.get().showGrid || ui.get().editMode);
}

/* ── Widget instances ──────────────────────────────────────────────────── */

const sizeOf = (item) => ({ w: item.w, h: item.h });

function sync(items) {
  const seen = new Set();
  for (const item of items) {
    seen.add(item.id);
    const inst = instances.get(item.id);
    if (!inst) {
      create(item);
      continue;
    }
    const prev = inst.item;
    inst.item = item;
    if (prev.type !== item.type) { remount(inst); continue; }
    if (prev.props !== item.props) {
      if (inst.silent) { /* the widget changed its own props; it is already up to date */ }
      else if (inst.hooks?.update) safe(() => inst.hooks.update(item.props), inst);
      else remount(inst);
    }
    if (prev.w !== item.w || prev.h !== item.h) safe(() => inst.hooks?.resize?.(sizeOf(item)), inst);
  }
  for (const [id, inst] of instances) if (!seen.has(id)) destroy(inst);

  positionAll(items);
  emptyEl.hidden = items.length > 0;
}

function create(item) {
  const def = getWidgetType(item.type);
  const name = def?.name || item.type;
  const body = h('div', { class: 'widget-body' });
  const el = h('div', {
    class: ['widget', def ? `widget--${item.type}` : 'widget--unknown'],
    dataset: { id: item.id, type: item.type },
    tabindex: ui.get().editMode ? '0' : '-1',
    'aria-label': name,
  },
  body,
  h('div', { class: 'widget-shield' }),
  h('button', {
    class: 'widget-btn widget-del', type: 'button', 'aria-label': `Delete ${name}`,
    onClick: () => requestDelete(item.id),
  }, icon('close', { size: 14, strokeWidth: 2.5 })),
  def?.settings && h('button', {
    class: 'widget-btn widget-cfg', type: 'button', 'aria-label': `${name} settings`,
    onClick: () => openWidgetSettings(item.id),
  }, icon('settings', { size: 14, strokeWidth: 2.5 })),
  def?.resizable && h('div', { class: 'widget-resize', 'aria-hidden': 'true' }));

  const inst = { item, def, el, body, ctx: null, hooks: null, silent: false };
  instances.set(item.id, inst);
  place(el, item);
  canvasEl.append(el);
  mount(inst);
  return inst;
}

function mount(inst) {
  clear(inst.body);
  if (!inst.def) {
    inst.hooks = {};
    inst.body.append(h('div', { class: 'widget-message' },
      icon('alert', { size: 18 }),
      h('span', null, `Unknown widget “${inst.item.type}”. Delete it in edit mode.`)));
    return;
  }
  inst.ctx ||= makeCtx(inst);
  try {
    inst.hooks = inst.def.mount(inst.body, inst.ctx) || {};
  } catch (err) {
    console.error(`[widget ${inst.item.type}] mount failed`, err);
    inst.hooks = {};
    clear(inst.body).append(h('div', { class: 'widget-message' }, icon('alert', { size: 18 }), h('span', null, 'This widget failed to load.')));
  }
}

function remount(inst) {
  safe(() => inst.hooks?.destroy?.(), inst);
  inst.def = getWidgetType(inst.item.type);
  mount(inst);
}

function destroy(inst) {
  safe(() => inst.hooks?.destroy?.(), inst);
  inst.el.remove();
  instances.delete(inst.item.id);
}

function safe(fn, inst) {
  try { fn(); } catch (err) { console.error(`[widget ${inst.item.type}]`, err); }
}

/** The `ctx` object handed to a widget's mount() and settings(). */
function makeCtx(inst) {
  const { id, type } = inst.item;
  return {
    id,
    type,
    get props() { return inst.item.props; },
    get size() { return sizeOf(inst.item); },
    get editMode() { return ui.get().editMode; },
    /** Save new props. With { silent: true } the widget is not re-rendered (use while the user is typing). */
    update(patch, { silent = false } = {}) {
      if (!instances.has(id)) return;
      inst.silent = silent;
      try { updateProps(id, patch); } finally { inst.silent = false; }
    },
    storage: scoped(`w/${id}`),
    shared: scoped(`t/${type}`),
  };
}

export const getInstance = (id) => instances.get(id);

/* ── Widget actions ────────────────────────────────────────────────────── */

export async function requestDelete(id) {
  const inst = instances.get(id);
  if (!inst) return;
  const ok = await confirmDialog({
    title: 'Delete widget?',
    message: `“${inst.def?.name || inst.item.type}” and its data will be removed.`,
    confirmText: 'Delete',
    danger: true,
  });
  if (ok) removeWidget(id);
}

export function openWidgetSettings(id) {
  const inst = instances.get(id);
  if (!inst?.def?.settings) return;
  let content;
  try { content = inst.def.settings(inst.ctx); } catch (err) { console.error(err); toast('Could not open settings', { type: 'error' }); return; }
  const sheet = openSheet({
    title: `${inst.def.name} settings`,
    content,
    actions: [
      button({ label: 'Delete', iconName: 'trash', variant: 'danger', onClick: () => { sheet.close(); requestDelete(id); } }),
      button({ label: 'Done', variant: 'primary', onClick: () => sheet.close() }),
    ],
  });
}

/** Scroll a widget into view and highlight it briefly. */
export function reveal(id) {
  const inst = instances.get(id);
  if (!inst) return;
  const r = inst.el.getBoundingClientRect();
  const header = document.getElementById('app-header')?.offsetHeight || 0;
  if (r.top < header || r.bottom > innerHeight) {
    scrollBy({ top: r.top - header - 16, behavior: 'smooth' });
  }
  inst.el.classList.remove('flash');
  void inst.el.offsetWidth;
  inst.el.classList.add('flash');
}
