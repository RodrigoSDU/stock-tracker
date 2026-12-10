/*
 * Layout actions: the only code that changes layout.widgets.
 */

import { layout, prefs } from './state.js';
import { getWidgetType, limitsFor } from './registry.js';
import { findSpot, reflow, resolve, clampItem, sanitizeItems, compact } from './grid.js';
import { scoped, listKeys, remove, readEnvelope, writeEnvelope } from './storage.js';

const widgets = () => layout.get().widgets;
const setWidgets = (list) => layout.set({ ...layout.get(), widgets: list });

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Add a widget of `type` at the first free spot at or below row `nearY`
 * (nearest to column `nearX` within a row, if given). Returns the new item.
 */
export function addWidget(type, { nearY = 0, nearX = null, props = {} } = {}) {
  const def = getWidgetType(type);
  if (!def) throw new Error(`Unknown widget type "${type}"`);
  const cols = prefs.get().columns;
  const w = Math.min(def.size.w, cols);
  const h = def.size.h;
  const spot = findSpot(widgets(), w, h, cols, nearY, nearX == null ? null : nearX - Math.floor((w - 1) / 2));
  const item = { id: newId(), type, x: spot.x, y: spot.y, w, h, props: { ...def.defaults(), ...props } };
  setWidgets([...widgets(), item]);
  return item;
}

export function removeWidget(id) {
  setWidgets(widgets().filter((w) => w.id !== id));
  scoped(`w/${id}`).clear();
}

/**
 * Copy a widget (props, size and its own storage) into the nearest free spot
 * at or below it. The copy is never locked. Returns the new item, or null.
 */
export function duplicateWidget(id) {
  const src = getWidget(id);
  if (!src) return null;
  const cols = prefs.get().columns;
  const newIdValue = newId();
  const spot = findSpot(widgets(), src.w, src.h, cols, src.y, src.x);
  const { locked, ...rest } = src;
  const item = { ...rest, id: newIdValue, ...spot, props: structuredClone(src.props || {}) };
  for (const k of listKeys()) {
    if (!k.startsWith(`w/${id}/`)) continue;
    const env = readEnvelope(k);
    if (env) writeEnvelope(`w/${newIdValue}/${k.slice(`w/${id}/`.length)}`, env);
  }
  setWidgets([...widgets(), item]);
  return item;
}

/** Lock or unlock a widget (locked: can't be moved, resized or deleted from the UI). */
export function setLocked(id, locked) {
  setWidgets(widgets().map((w) => {
    if (w.id !== id) return w;
    const { locked: _, ...rest } = w;
    return locked ? { ...rest, locked: true } : rest;
  }));
}

export const isLocked = (id) => getWidget(id)?.locked === true;

/** Close the gaps: move every widget up as far as it goes. Returns how many moved. */
export function tidyLayout() {
  const before = widgets();
  const after = compact(before);
  const moved = after.filter((w, i) => w.y !== before[i].y).length;
  if (moved) setWidgets(after);
  return moved;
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
