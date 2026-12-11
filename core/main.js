/*
 * Startup. Order matters:
 *   config → storage → state → widget types → app setup → repair layout → theme → header → canvas → interactions
 */

import config from '../app.config.js';
import { initStorage, onStorageError, readEnvelope } from './storage.js';
import { initState } from './state.js';
import { registerWidget } from './registry.js';
import { sanitizeLayout, seedLayout } from './layout.js';
import { isStandalone, requestPersistence } from './install.js';
import { createApi } from './api.js';
import { initTheme } from './theme.js';
import { initHeader } from './header.js';
import { initCanvas } from './canvas.js';
import { initInteract } from './interact.js';
import { initBackupReminder } from './backup-reminder.js';
import { exportBackup } from './backup.js';
import { h } from './ui/dom.js';
import { toast } from './ui/toast.js';

const GRID_DEFAULTS = { columns: 4, wideColumns: null, minColumns: 2, maxColumns: 10, gap: 10, rowHeight: null, maxWidth: 760 };

function normalizeConfig(c) {
  return {
    name: 'App',
    version: '0.0.0',
    widgets: [],
    headerButtons: [],
    settings: [],
    defaultLayout: [],
    refreshOnResume: 5,
    ...c,
    grid: { ...GRID_DEFAULTS, ...(c.grid || {}) },
  };
}

/**
 * index.html carries the id too (<meta name="app-id">), because core/boot.js
 * reads the saved theme before any module loads. The two must match.
 */
function checkAppIdMeta(id) {
  const meta = document.querySelector('meta[name="app-id"]')?.getAttribute('content');
  if (meta !== id) {
    throw new Error(`index.html <meta name="app-id" content="${meta}"> must match app.config.js id "${id}".`);
  }
}

/**
 * Tests can run the real app in a throwaway namespace: index.html?test-id=zz-test-…
 * Only ids starting with "zz-test-" are accepted, so this can never point at real data.
 */
function testIdOverride() {
  const id = new URLSearchParams(location.search).get('test-id');
  if (id === null) return null;
  if (!/^zz-test-[a-z0-9-]{1,40}$/.test(id)) throw new Error('test-id must look like "zz-test-name".');
  return id;
}

function start() {
  const cfg = normalizeConfig(config);
  const testId = testIdOverride();
  if (testId) cfg.id = testId;
  else checkAppIdMeta(cfg.id);

  initStorage(cfg.id);
  onStorageError((err) => {
    console.error('[storage]', err);
    toast(err?.name === 'QuotaExceededError' ? 'Storage is full. Changes may not be saved.' : 'Could not save data.', { type: 'error' });
  });

  const firstRun = !readEnvelope('layout'); // nothing saved yet (new install, or after Reset)
  initState(cfg);
  for (const w of cfg.widgets) registerWidget(w);
  if (firstRun && cfg.defaultLayout?.length) seedLayout(cfg.defaultLayout);

  const api = createApi(cfg);
  try { cfg.setup?.(api); } catch (err) { console.error('[setup]', err); }
  const dropped = sanitizeLayout();

  document.title = cfg.name;
  initTheme();
  initHeader(cfg, api);

  const canvasEl = document.getElementById('canvas');
  initCanvas(cfg, canvasEl);
  initInteract(canvasEl);
  initBackupReminder(cfg, () => exportBackup(cfg));

  if (dropped) toast(`${dropped} damaged widget${dropped > 1 ? 's were' : ' was'} removed.`, { type: 'error' });
  if (isStandalone()) requestPersistence(); // installed apps are usually granted this silently
  if (testId) /** @type {any} */ (window).__testApi = api; // smoke tests only (zz-test- namespace)
}

try {
  start();
} catch (err) {
  console.error(err);
  document.body.append(h('div', { class: 'fatal' },
    h('h2', null, 'The app failed to start'),
    h('pre', null, String(err?.message || err))));
}
