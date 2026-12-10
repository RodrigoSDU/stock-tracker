/*
 * App state.
 *
 *   layout  persisted   { widgets: [{ id, type, x, y, w, h, props }] }
 *   prefs   persisted   user settings: theme, columns, rowHeight, showGrid, wiggle, app settings
 *   ui      in memory   { editMode, dragging, subtitle, badges, refreshing, refreshable }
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

  // First launch on a wide screen may start with more columns (grid.wideColumns).
  const wide = g.wideColumns && typeof matchMedia === 'function' && matchMedia('(min-width: 1000px)').matches;

  const prefDefaults = {
    theme: 'system',           // 'system' | 'dark' | 'light'
    columns: wide ? g.wideColumns : g.columns,
    rowHeight: g.rowHeight ?? null, // null = square cells, else px
    showGrid: false,
    wiggle: false,             // keep wiggling while editing (off: one short nudge)
    app: appDefaults,
  };
  prefs = createPersistedStore('prefs', prefDefaults, { version: PREFS_VERSION, merge: true });

  // Make sure saved values are still valid (corrupt data, or the config changed).
  const saved = prefs.get();
  const p = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : prefDefaults;
  const columns = Math.min(Math.max(Math.round(p.columns) || g.columns, g.minColumns), g.maxColumns);
  const theme = ['system', 'dark', 'light'].includes(p.theme) ? p.theme : 'system';
  const app = { ...appDefaults, ...(p.app && typeof p.app === 'object' ? p.app : {}) };
  const rowHeight = Number.isFinite(p.rowHeight) ? Math.min(Math.max(Math.round(p.rowHeight), 32), 400) : null;
  prefs.set({ ...p, theme, columns, rowHeight, showGrid: p.showGrid === true, wiggle: p.wiggle === true, app });

  layout = createPersistedStore('layout', { widgets: [] }, { version: LAYOUT_VERSION });
  if (!Array.isArray(layout.get()?.widgets)) layout.set({ widgets: [] });

  ui = createStore({
    editMode: false,
    dragging: false,
    subtitle: '',      // header line under the app name (api.header.setSubtitle)
    badges: {},        // header button id → true (dot) | number (count) (api.header.setBadge)
    refreshing: false, // a refresh-all is running
    refreshable: 0,    // how many mounted widgets have a refresh() hook
  });
}
