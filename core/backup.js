/*
 * Export / import / reset.
 *
 * A backup is every storage key of this app (and only this app):
 *   { app, format: 1, appVersion, exportedAt, data: { "<key>": { v, data } } }
 *
 * Settings marked secret in app.config.js are never exported, and an import
 * keeps the secrets already on this device.
 */

import { listKeys, readEnvelope, writeEnvelope, write, clearAll, lockWrites } from './storage.js';
import { flushAll } from './store.js';
import { prefs, PREFS_VERSION } from './state.js';
import { h } from './ui/dom.js';
import { confirmDialog } from './ui/confirm.js';
import { toast } from './ui/toast.js';
import { validateBackup, BACKUP_FORMAT as FORMAT } from './backup-validate.js';
import { noteBackup } from './backup-reminder.js';

const MAX_BYTES = 10 * 1024 * 1024;

const secretKeys = (config) =>
  (config.settings || []).filter((s) => s.secret || s.type === 'secret').map((s) => s.key);

export function exportBackup(config) {
  flushAll();
  const data = {};
  for (const key of listKeys()) {
    if (key.startsWith('net/')) continue; // network cache: re-fetchable, not worth backing up
    if (key.startsWith('meta/')) continue; // this device's bookkeeping (backup reminder)
    const env = readEnvelope(key);
    if (env) data[key] = env;
  }
  const secrets = secretKeys(config);
  if (data.prefs?.data?.app && secrets.length) {
    data.prefs = structuredClone(data.prefs);
    for (const k of secrets) delete data.prefs.data.app[k];
  }

  const payload = { app: config.id, format: FORMAT, appVersion: config.version, exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `${config.id}-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup downloaded');
  noteBackup();
}

export async function importBackup(file, config) {
  if (file.size > MAX_BYTES) { toast('That file is too large to be a backup.', { type: 'error' }); return; }
  let payload;
  try { payload = JSON.parse(await file.text()); } catch { toast('Could not read that file as JSON.', { type: 'error' }); return; }

  const err = validateBackup(payload);
  if (err) { toast(err, { type: 'error' }); return; }

  if (payload.app !== config.id) {
    const ok = await confirmDialog({
      title: 'Backup from another app',
      message: `This backup was made by “${payload.app}”, not “${config.id}”. Import it anyway?`,
      confirmText: 'Import anyway',
    });
    if (!ok) return;
  }
  const ok = await confirmDialog({
    title: 'Replace all data?',
    message: 'Everything this app has stored on this device will be replaced by the backup. This cannot be undone.',
    confirmText: 'Replace',
    danger: true,
  });
  if (!ok) return;

  flushAll();
  const data = structuredClone(payload.data);

  // Keep this device's secrets (they are never in backups).
  const current = prefs.get();
  const keep = {};
  for (const k of secretKeys(config)) if (current.app?.[k]) keep[k] = current.app[k];
  if (data.prefs && data.prefs.data && typeof data.prefs.data === 'object') {
    data.prefs.data.app = { ...(data.prefs.data.app || {}), ...keep };
  } else {
    data.prefs = { v: PREFS_VERSION, data: current };
  }

  clearAll();
  for (const [key, env] of Object.entries(data)) if (!key.startsWith('meta/')) writeEnvelope(key, env);
  write('meta/lastBackup', Date.parse(payload.exportedAt) || Date.now());   // that file is a backup
  lockWrites();          // so nothing in memory overwrites the import before the reload
  location.reload();
}

export async function resetAll() {
  const ok = await confirmDialog({
    title: 'Reset everything?',
    message: 'All widgets and settings for this app will be deleted from this device. Export a backup first if you might want them back.',
    confirmText: 'Delete everything',
    danger: true,
  });
  if (!ok) return;
  clearAll();
  lockWrites();
  location.reload();
}
