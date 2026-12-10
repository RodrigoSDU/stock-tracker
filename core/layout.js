/*
 * Layout actions: the only code that changes layout.widgets.
 */

import { layout, prefs } from './state.js';
import { getWidgetType, limitsFor } from './registry.js';
import { findSpot, reflow, resolve, clampItem, sanitizeItems } from './grid.js';
import { scoped, listKeys, remove } from './storage.js';

const widgets = () => layout.get().widgets;
const setWidgets = (list) => layout.set({ ...layout.get(), widgets: list });

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

/** Add a widget of `type` at the first free spot at or below row `nearY`. Returns the new item. */
export function addWidget(type, { nearY = 0, props = {} } = {}) {
  const def = getWidgetType(type);
  if (!def) throw new Error(`Unknown widget type "${type}"`);
  const cols = prefs.get().columns;
  const w = Math.min(def.size.w, cols);
  const h = def.size.h;
  const spot = findSpot(widgets(), w, h, cols, nearY);
  const item = { id: newId(), type, x: spot.x, y: spot.y, w, h, props: { ...def.defaults(), ...props } };
  setWidgets([...widgets(), item]);
  return item;
}

export function removeWidget(id) {
  setWidgets(widgets().filter((w) => w.id !== id));
  scoped(`w/${id}`).clear();
}

export function getWidget(id) {
  return widgets().find((w) => w.id === id);
}

/** Merge `patch` into a widget's props. */
export function updateProps(id, patch) {
  setWidgets(widgets().map((w) => (w.id === id ? { ...w, props: { ...w.props, ...patch } } : w)));
}

/** Replace all positions at once (used when a drag or resize ends). */
export function commitLayout(list) {
  setWidgets(list);
}

/** Move/resize one widget to `rect` ({x,y,w,h}, any subset), pushing others down. */
export function placeWidget(id, rect) {
  const cols = prefs.get().columns;
  const list = widgets().map((w) => (w.id === id ? clampItem({ ...w, ...rect }, cols, limitsFor(w)) : w));
  setWidgets(resolve(list, id));
}

/**
 * Repair the saved layout (run once at startup, after widget types are registered).
 * Fixes broken items, positions outside the grid, sizes outside a type's
 * (possibly updated) limits, and overlaps. Returns how many items were dropped.
 */
export function sanitizeLayout() {
  const { items, dropped, changed } = sanitizeItems(layout.get()?.widgets, prefs.get().columns, limitsFor);
  if (changed) {
    if (dropped) console.warn(`[layout] removed ${dropped} broken widget(s) from the saved layout`);
    setWidgets(items);
  }
  return dropped;
}

/** Storage keys of widget instances that no longer exist ("w/<id>/…"). */
export function orphanedKeys() {
  const ids = new Set(widgets().map((w) => w.id));
  return listKeys().filter((k) => k.startsWith('w/') && !ids.has(k.split('/')[1]));
}

/** Delete leftover instance storage. Returns how many keys were removed. */
export function cleanOrphans() {
  const keys = orphanedKeys();
  for (const k of keys) remove(k);
  return keys.length;
}

/**
 * First launch: create the widgets listed in app.config.js → defaultLayout.
 * Each entry: { type, x?, y?, w?, h?, props? }. Missing positions are filled in
 * top to bottom; sizes default to the type's size. Unknown types are skipped.
 */
export function seedLayout(list) {
  const cols = prefs.get().columns;
  const items = [];
  for (const spec of list || []) {
    const def = getWidgetType(spec?.type);
    if (!def) { console.warn(`[layout] defaultLayout: unknown widget type "${spec?.type}"`); continue; }
    const w = Math.min(spec.w ?? def.size.w, cols);
    const h = spec.h ?? def.size.h;
    const pos = Number.isFinite(spec.x) && Number.isFinite(spec.y) ? { x: spec.x, y: spec.y } : findSpot(items, w, h, cols);
    items.push({ id: newId(), type: spec.type, ...pos, w, h, props: { ...def.defaults(), ...(spec.props || {}) } });
  }
  setWidgets(items); // sanitizeLayout() runs next and fixes anything out of bounds or overlapping
}

/** Change the column count and refit the layout. */
export function setColumns(n, { min = 1, max = 24 } = {}) {
  const cols = Math.min(Math.max(Math.round(n), min), max);
  if (cols === prefs.get().columns) return;
  prefs.patch({ columns: cols });
  setWidgets(reflow(widgets(), cols, limitsFor));
}
