/*
 * App state.
 *
 *   layout  persisted   { widgets: [{ id, type, x, y, w, h, props }] }
 *   prefs   persisted   user settings: theme, columns, showGrid, app settings
 *   ui      in memory   { editMode, dragging }
 *
 * To change what is saved, bump the VERSION and add a migration:
 *   migrations: { 2: (v1) => v2 }
 */

import { createStore, createPersistedStore } from './store.js';

export const LAYOUT_VERSION = 1;
export const PREFS_VERSION = 1;

export let layout;
export let prefs;
export let ui;

export function initState(config) {
  const g = config.grid;

  const appDefaults = {};
  for (const s of config.settings || []) appDefaults[s.key] = s.default ?? (s.type === 'toggle' ? false : '');

  prefs = createPersistedStore('prefs', {
    theme: 'system',           // 'system' | 'dark' | 'light'
    columns: g.columns,
    showGrid: false,
    app: appDefaults,
  }, { version: PREFS_VERSION, merge: true });

  // Make sure saved values are still valid if the config changed.
  const p = prefs.get();
  const columns = Math.min(Math.max(Math.round(p.columns) || g.columns, g.minColumns), g.maxColumns);
  prefs.set({ ...p, columns, app: { ...appDefaults, ...p.app } });

  layout = createPersistedStore('layout', { widgets: [] }, { version: LAYOUT_VERSION });
  if (!Array.isArray(layout.get()?.widgets)) layout.set({ widgets: [] });

  ui = createStore({ editMode: false, dragging: false });
}
