/*
 * The canvas: turns layout.widgets into positioned DOM, mounts widget types,
 * draws the grid overlay and keeps the canvas tall enough to scroll forever.
 * Also owns the widget lifecycle: ctx, visibility, timers, refresh, expanded view.
 *
 * Pixel geometry (pad = gap):
 *   pitchX = (canvasWidth - gap) / columns        one column + one gap
 *   pitchY = pitchX (square cells) or prefs.rowHeight + gap
 *   left   = pad + x * pitchX     width  = w * pitchX - gap
 *   top    = pad + y * pitchY     height = h * pitchY - gap
 */

import { layout, prefs, ui } from './state.js';
import { getWidgetType } from './registry.js';
import { updateProps } from './layout.js';
import { requestDelete, openWidgetOptions } from './actions.js';
import { scoped } from './storage.js';
import { bottom } from './grid.js';
import { every as everyShared } from './time.js';
import { h, clear } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { openSheet } from './ui/sheet.js';
import { toast } from './ui/toast.js';

let config;
let canvasEl;
let previewEl;
let emptyEl;
let metrics = null;
let overrideId = null;   // widget being dragged: its position is controlled by interact.js
let observer = null;     // IntersectionObserver: which widgets are on screen
let lastTap = null;      // { x, y, at }: last press on the canvas, in cells (new widgets go near it)
const LAST_TAP_TTL = 5 * 60_000;

/**
 * @typedef {object} Instance
 * @property {any} item           layout item
 * @property {any} def            widget type (undefined if unknown)
 * @property {HTMLElement} el
 * @property {HTMLElement} body
 * @property {any} ctx            the tile's ctx (kept across re-mounts)
 * @property {any} hooks          what mount() returned
 * @property {(() => void)[]} cleanups   run on re-mount and removal
 * @property {Set<Function>} missed      ctx.every callbacks skipped while hidden
 * @property {boolean} onScreen
 * @property {boolean} shown      on screen AND page visible
 * @property {'tile' | 'expanded' | null} silentFrom
 * @property {{ hooks: any, ctx: any, sheet: any, cleanups: (() => void)[] } | null} expanded
 */

/** @type {Map<string, Instance>} */
const instances = new Map();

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
  // Screen-reader hint for widgets in edit mode (referenced by aria-describedby).
  const hint = h('p', { id: 'widget-kbd-hint', class: 'sr-only' },
    'Arrow keys move. Shift and arrow keys resize. Enter opens options. D duplicates, L locks, Delete removes.');
  canvasEl.append(previewEl, emptyEl, hint);

  // Remember where the user last pressed, so "Add widget" can put the new one there.
  canvasEl.addEventListener('pointerdown', (e) => {
    if (!metrics) return;
    const r = canvasEl.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - metrics.pad) / metrics.pitchX);
    const y = Math.floor((e.clientY - r.top - metrics.pad) / metrics.pitchY);
    lastTap = { x: Math.min(Math.max(x, 0), metrics.cols - 1), y: Math.max(0, y), at: Date.now() };
  }, true);

  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const inst = instances.get(/** @type {HTMLElement} */ (entry.target).dataset.id);
      if (!inst) continue;
      inst.onScreen = entry.isIntersecting;
      updateShown(inst);
    }
  }, { rootMargin: '120px 0px' });

  measure();
  sync(layout.get().widgets);

  layout.subscribe((s) => sync(s.widgets));
  prefs.subscribe((p, prev) => {
    if (p.columns !== prev.columns || p.rowHeight !== prev.rowHeight) {
      lastTap = null;
      measure();
      positionAll(layout.get().widgets);
      if (p.rowHeight !== prev.rowHeight) {
        for (const inst of instances.values()) safe(() => inst.hooks?.resize?.(sizeOf(inst.item)), inst);
      }
    }
    if (p.showGrid !== prev.showGrid) updateGridVisibility();
  });
  ui.subscribe((s, prev) => {
    if (s.editMode !== prev.editMode) {
      updateGridVisibility();
      for (const inst of instances.values()) setEditAttrs(inst, s.editMode);
    }
  });

  // Re-measure when the canvas width changes (rotation, window resize, a scrollbar appearing).
  // Compare with the width the grid was measured at, not a fresh read.
  new ResizeObserver(() => {
    if (canvasEl.clientWidth === metrics.width) return;
    canvasEl.classList.remove('animate');
    measure();
    positionAll(layout.get().widgets);
    for (const inst of instances.values()) safe(() => inst.hooks?.resize?.(sizeOf(inst.item)), inst);
    requestAnimationFrame(() => requestAnimationFrame(() => canvasEl.classList.add('animate')));
  }).observe(canvasEl);

  addEventListener('resize', () => updateHeight(layout.get().widgets));
  updateGridVisibility();

  // Page visibility: pause/resume widgets, and refresh after a long absence.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    for (const inst of instances.values()) updateShown(inst);
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const minutes = config.refreshOnResume;
    if (minutes > 0 && hiddenAt && Date.now() - hiddenAt >= minutes * 60_000) refreshAll();
  });

  // Turn on position transitions only after the first paint, so nothing slides in on load.
  requestAnimationFrame(() => requestAnimationFrame(() => canvasEl.classList.add('animate')));
}

/* ── Geometry ──────────────────────────────────────────────────────────── */

function measure() {
  const cols = prefs.get().columns;
  const gap = config.grid.gap;
  const width = canvasEl.clientWidth;
  const pitchX = (width - gap) / cols;
  const rowHeight = prefs.get().rowHeight;
  const pitchY = rowHeight ? rowHeight + gap : pitchX;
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

/**
 * Where a new widget should go: near the last spot the user pressed on the
 * canvas if that was recent and is still on screen, else the top of the view.
 * @returns {{ nearY: number, nearX: number | null }}
 */
export function placementHint() {
  const top = rowAtViewportTop();
  if (lastTap && Date.now() - lastTap.at < LAST_TAP_TTL) {
    const r = canvasEl.getBoundingClientRect();
    const tapTop = r.top + metrics.pad + lastTap.y * metrics.pitchY;
    const header = document.getElementById('app-header')?.getBoundingClientRect().bottom || 0;
    if (tapTop >= header - metrics.pitchY / 2 && tapTop < innerHeight) return { nearY: lastTap.y, nearX: lastTap.x };
  }
  return { nearY: top, nearX: null };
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
    if (prev.locked !== item.locked) setLockState(inst);
    if (prev.type !== item.type) { remount(inst); continue; }
    if (prev.props !== item.props) {
      // A silent update came from that view itself, which is already up to date.
      if (inst.silentFrom !== 'tile') {
        if (inst.hooks?.update) safe(() => inst.hooks.update(item.props), inst);
        else remount(inst);
      }
      if (inst.expanded && inst.silentFrom !== 'expanded') {
        safe(() => inst.expanded?.hooks?.update?.(item.props), inst);
      }
    }
    if (prev.w !== item.w || prev.h !== item.h) safe(() => inst.hooks?.resize?.(sizeOf(item)), inst);
  }
  for (const [id, inst] of instances) if (!seen.has(id)) destroy(inst);

  positionAll(items);
  emptyEl.hidden = items.length > 0;
  countRefreshable();
}

function create(item) {
  const def = getWidgetType(item.type);
  const name = def?.name || item.type;
  const body = h('div', { class: 'widget-body' });
  const el = h('div', {
    class: ['widget', def ? `widget--${item.type}` : 'widget--unknown', def?.fullWidth && 'widget--full'],
    dataset: { id: item.id, type: item.type },
    'aria-label': name,
  },
  body,
  h('div', { class: 'widget-shield' }),
  h('button', {
    class: 'widget-btn widget-del', type: 'button', 'aria-label': `Delete ${name}`, title: 'Delete',
    onClick: () => requestDelete(item.id),
  }, icon('close', { size: 14, strokeWidth: 2.5 })),
  h('span', { class: 'widget-lock', title: 'Locked', 'aria-hidden': 'true' }, icon('lock', { size: 12, strokeWidth: 2.5 })),
  h('button', {
    class: 'widget-btn widget-cfg', type: 'button', 'aria-label': `${name} options`, title: def?.settings ? 'Settings' : 'Options',
    onClick: () => openWidgetOptions(item.id),
  }, icon(def?.settings ? 'settings' : 'more', { size: 14, strokeWidth: 2.5 })),
  def?.resizable && h('div', { class: 'widget-resize', 'aria-hidden': 'true', title: 'Drag to resize' }));

  /** @type {Instance} */
  const inst = {
    item, def, el, body, ctx: null, hooks: null,
    cleanups: [], missed: new Set(), onScreen: false, shown: false,
    silentFrom: null, expanded: null,
  };
  instances.set(item.id, inst);
  setEditAttrs(inst, ui.get().editMode);
  setLockState(inst);
  place(el, item);
  canvasEl.append(el);
  mount(inst);
  observer.observe(el);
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
  inst.ctx ||= makeCtx(inst, 'tile', inst.cleanups, () => inst.shown, inst.missed);
  try {
    inst.hooks = inst.def.mount(inst.body, inst.ctx) || {};
  } catch (err) {
    console.error(`[widget ${inst.item.type}] mount failed`, err);
    inst.hooks = {};
    clear(inst.body).append(h('div', { class: 'widget-message' }, icon('alert', { size: 18 }), h('span', null, 'This widget failed to load.')));
  }
}

function runCleanups(list, inst) {
  for (const fn of list.splice(0)) safe(fn, inst);
}

function remount(inst) {
  safe(() => inst.hooks?.destroy?.(), inst);
  runCleanups(inst.cleanups, inst);
  inst.missed.clear();
  inst.def = getWidgetType(inst.item.type);
  mount(inst);
  countRefreshable();
}

function destroy(inst) {
  inst.expanded?.sheet.close();
  safe(() => inst.hooks?.destroy?.(), inst);
  runCleanups(inst.cleanups, inst);
  observer.unobserve(inst.el);
  inst.el.remove();
  instances.delete(inst.item.id);
}

/** In edit mode a widget is a focusable, keyboard-movable item; otherwise its content is. */
function setEditAttrs(inst, editing) {
  const el = inst.el;
  el.tabIndex = editing ? 0 : -1;
  if (editing) {
    el.setAttribute('role', 'group');
    el.setAttribute('aria-roledescription', 'widget');
    el.setAttribute('aria-describedby', 'widget-kbd-hint');
  } else {
    el.removeAttribute('role');
    el.removeAttribute('aria-roledescription');
    el.removeAttribute('aria-describedby');
  }
}

function setLockState(inst) {
  const locked = inst.item.locked === true;
  inst.el.classList.toggle('is-locked', locked);
  const name = inst.def?.name || inst.item.type;
  inst.el.setAttribute('aria-label', locked ? `${name} (locked)` : name);
}

function safe(fn, inst) {
  try { fn(); } catch (err) { console.error(`[widget ${inst.item.type}]`, err); }
}

/** Shown = on screen and the page is visible. Fires visible()/hidden() and catches up timers. */
function updateShown(inst) {
  const shown = inst.onScreen && !document.hidden;
  if (shown === inst.shown) return;
  inst.shown = shown;
  if (shown) {
    const now = new Date();
    for (const fn of inst.missed) safe(() => fn(now), inst);
    inst.missed.clear();
    safe(() => inst.hooks?.visible?.(), inst);
  } else {
    safe(() => inst.hooks?.hidden?.(), inst);
  }
}

/**
 * The `ctx` handed to a widget. `view` is 'tile' (the widget on the canvas)
 * or 'expanded' (the full-screen view), each with its own cleanup list and
 * its own set of timer ticks missed while hidden.
 */
function makeCtx(inst, view, cleanups, isShown, missed) {
  const { id, type } = inst.item;
  return {
    id,
    type,
    view,
    get props() { return inst.item.props; },
    get size() { return sizeOf(inst.item); },
    get editMode() { return ui.get().editMode; },
    get visible() { return isShown(); },

    /** Save new props. With { silent: true } this view isn't re-rendered (use while typing). */
    update(patch, { silent = false } = {}) {
      if (!instances.has(id)) return;
      inst.silentFrom = silent ? view : null;
      try { updateProps(id, patch); } finally { inst.silentFrom = null; }
    },

    /**
     * Run fn(now) every 'second' | 'minute' | 'hour' | ms, aligned to the clock.
     * Skipped while this view is hidden (runs once when it's shown again);
     * stops automatically when the widget is removed or re-mounted.
     */
    every(period, fn) {
      const tick = (now) => { if (isShown()) fn(now); else missed.add(fn); };
      const stop = everyShared(period, tick);
      cleanups.push(stop);
      return stop;
    },

    /** Register cleanup (listeners, subscriptions…) for when this view goes away. */
    onDestroy(fn) { cleanups.push(fn); },

    /** Open the full-screen view (if the widget type defines expanded()). */
    expand: () => openExpanded(id),

    storage: scoped(`w/${id}`),
    shared: scoped(`t/${type}`),
  };
}

export const getInstance = (id) => instances.get(id);

/* ── Refresh ───────────────────────────────────────────────────────────── */

function countRefreshable() {
  let n = 0;
  for (const inst of instances.values()) if (typeof inst.hooks?.refresh === 'function') n++;
  if (ui.get().refreshable !== n) ui.patch({ refreshable: n });
}

/** Run every widget's refresh() hook in parallel. Header button + after a long absence. */
export async function refreshAll() {
  if (ui.get().refreshing) return;
  const targets = [...instances.values()].filter((i) => typeof i.hooks?.refresh === 'function');
  if (!targets.length) return;
  ui.patch({ refreshing: true });
  const results = await Promise.allSettled(targets.map((i) => Promise.resolve().then(() => i.hooks.refresh())));
  ui.patch({ refreshing: false });
  const failed = results.filter((r) => r.status === 'rejected');
  for (const r of failed) console.error('[refresh]', /** @type {PromiseRejectedResult} */ (r).reason);
  if (failed.length) toast(`${failed.length} widget${failed.length > 1 ? 's' : ''} couldn’t refresh`, { type: 'error' });
}

/* ── Expanded view ─────────────────────────────────────────────────────── */

/** Open a widget's full-screen view: def.expanded(el, ctx) → { update?, destroy? }. */
export function openExpanded(id) {
  const inst = instances.get(id);
  if (!inst?.def?.expanded || inst.expanded) return;

  const host = h('div', { class: 'expanded-body' });
  const cleanups = [];
  // Only hidden while the page is; time.js runs every tick once when the page returns.
  const exCtx = makeCtx(inst, 'expanded', cleanups, () => !document.hidden, new Set());
  const state = { hooks: null, ctx: exCtx, sheet: null, cleanups };
  inst.expanded = state;

  state.sheet = openSheet({
    title: inst.item.props?.title || inst.def.name,
    content: host,
    className: 'sheet-expanded',
    onClose: () => {
      safe(() => state.hooks?.destroy?.(), inst);
      runCleanups(cleanups, inst);
      inst.expanded = null;
    },
  });
  /** @type {any} */ (exCtx).close = () => state.sheet.close();

  try {
    state.hooks = inst.def.expanded(host, exCtx) || {};
  } catch (err) {
    console.error(`[widget ${inst.item.type}] expanded failed`, err);
    state.hooks = {};
    clear(host).append(h('div', { class: 'widget-message' }, icon('alert', { size: 18 }), h('span', null, 'This view failed to load.')));
  }
}

/* ── Widget actions ────────────────────────────────────────────────────── */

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
