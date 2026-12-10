/*
 * Layout actions: the only code that changes layout.widgets.
 */

import { layout, prefs } from './state.js';
import { getWidgetType, limitsFor } from './registry.js';
import { findSpot, reflow, resolve, clampItem } from './grid.js';
import { scoped } from './storage.js';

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

/** Change the column count and refit the layout. */
export function setColumns(n, { min = 1, max = 24 } = {}) {
  const cols = Math.min(Math.max(Math.round(n), min), max);
  if (cols === prefs.get().columns) return;
  prefs.patch({ columns: cols });
  setWidgets(reflow(widgets(), cols, limitsFor));
}
