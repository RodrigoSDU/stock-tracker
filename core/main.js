/*
 * Startup. Order matters:
 *   config → storage → state → widget types → app setup → theme → header → canvas → interactions
 */

import config from '../app.config.js';
import { initStorage, onStorageError } from './storage.js';
import { initState } from './state.js';
import { registerWidget } from './registry.js';
import { createApi } from './api.js';
import { initTheme } from './theme.js';
import { initHeader } from './header.js';
import { initCanvas } from './canvas.js';
import { initInteract } from './interact.js';
import { h } from './ui/dom.js';
import { toast } from './ui/toast.js';

const GRID_DEFAULTS = { columns: 4, minColumns: 2, maxColumns: 10, gap: 10, rowHeight: null, maxWidth: 760 };

function normalizeConfig(c) {
  return {
    name: 'App',
    version: '0.0.0',
    widgets: [],
    headerButtons: [],
    settings: [],
    ...c,
    grid: { ...GRID_DEFAULTS, ...(c.grid || {}) },
  };
}

function start() {
  const cfg = normalizeConfig(config);

  initStorage(cfg.id);
  onStorageError((err) => {
    console.error('[storage]', err);
    toast(err?.name === 'QuotaExceededError' ? 'Storage is full. Changes may not be saved.' : 'Could not save data.', { type: 'error' });
  });

  initState(cfg);
  for (const w of cfg.widgets) registerWidget(w);

  const api = createApi(cfg);
  try { cfg.setup?.(api); } catch (err) { console.error('[setup]', err); }

  document.title = cfg.name;
  initTheme();
  initHeader(cfg, api);

  const canvasEl = document.getElementById('canvas');
  initCanvas(cfg, canvasEl);
  initInteract(canvasEl);
}

try {
  start();
} catch (err) {
  console.error(err);
  document.body.append(h('div', { class: 'fatal' },
    h('h2', null, 'The app failed to start'),
    h('pre', null, String(err?.message || err))));
}
