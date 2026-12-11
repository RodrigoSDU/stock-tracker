/*
 * Backup reminder: everything lives in this browser only, and browsers can
 * clear it (Safari deletes a site's storage after 7 days without a visit
 * unless it's installed to the Home Screen). This nudges people to export.
 *
 * Off unless app.config.js sets it:
 *   backupReminder: { days: 30, firstDays: 3, hasData: () => todos.size > 0 }
 *     days       remind when the last backup is this old
 *     firstDays  never backed up: remind this long after the data appeared
 *     hasData    is there anything worth saving? (default: any widget on the canvas)
 *
 * Shows a banner above the canvas (Back up / Later) and a dot on the
 * settings button. "Later" waits a week. The times live under "meta/",
 * which backups leave out.
 */

import { read, write } from './storage.js';
import { layout } from './state.js';
import { every } from './time.js';
import { setBadge } from './header.js';
import { h } from './ui/dom.js';

import { backupDue, ago, DAY } from './backup-schedule.js';

export { ago };
export const SNOOZE_DAYS = 7;
const K = { last: 'meta/lastBackup', since: 'meta/dataSince', snooze: 'meta/backupSnooze' };

/** When the last backup was made on this device (ms; 0 = never). */
export const lastBackup = () => Number(read(K.last, 0)) || 0;

/** Record a backup (export, or a backup just imported). */
export function noteBackup(time = Date.now()) {
  write(K.last, time);
  write(K.snooze, 0);
  check();
}

let cfg = null;
let banner = null;
let wasDue = false;
let onBackUp = () => {};

/** Look again (after a change, and every hour). */
export function check() {
  if (!cfg) return;
  const r = cfg.backupReminder || { days: 0 };
  const now = Date.now();
  const has = !(r.days > 0) ? false : r.hasData ? !!safe(r.hasData) : layout.get().widgets.length > 0;
  let since = Number(read(K.since, 0)) || 0;
  if (has && !since) write(K.since, (since = now));
  if (!has && since) write(K.since, (since = 0));
  const last = lastBackup();
  const due = has && backupDue({ now, last, since, snoozedUntil: Number(read(K.snooze, 0)) || 0, days: r.days, firstDays: r.firstDays ?? 3 });
  if (due !== wasDue) setBadge('settings', due);   // only on change: apps may badge settings too
  wasDue = due;
  if (!due) { banner?.remove(); banner = null; return; }
  const text = last
    ? `Your last backup was ${ago(last, now)}. Your data is only in this browser.`
    : 'Your data is only in this browser. Download a backup so you can get it back if the browser clears it.';
  if (!banner) {
    banner = h('div', { class: 'backup-banner', role: 'status' },
      h('p', { class: 'backup-banner-text' }),
      h('div', { class: 'backup-banner-actions' },
        h('button', { class: 'btn', type: 'button', onClick: snooze }, 'Later'),
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => onBackUp() }, 'Back up')));
    document.querySelector('.canvas-wrap')?.prepend(banner);
  }
  banner.querySelector('.backup-banner-text').textContent = text;
}

function snooze() {
  write(K.snooze, Date.now() + SNOOZE_DAYS * DAY);
  check();
}

function safe(fn) {
  try { return fn(); } catch (err) { console.error('[backupReminder.hasData]', err); return false; }
}

/**
 * Start (from main.js). `backUp` runs the export.
 * @param {any} config @param {() => void} backUp
 */
export function initBackupReminder(config, backUp) {
  cfg = config;   // read on every check, so it can be turned on later (tests do)
  onBackUp = backUp;
  setTimeout(check, 0);   // after setup() and the first render
  layout.subscribe(() => queueMicrotask(check));
  every('hour', check);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
