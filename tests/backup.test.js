import { test, eq } from './harness.js';
import { backupDue, ago, DAY } from '../core/backup-schedule.js';

test('backup reminder: when it is due', () => {
  const now = 1_800_000_000_000;
  const base = { now, last: 0, since: 0, snoozedUntil: 0, days: 30, firstDays: 3 };
  eq(backupDue(base), false);                                                  // no data
  eq(backupDue({ ...base, since: now - 2 * DAY }), false);                     // never backed up, data 2 days old
  eq(backupDue({ ...base, since: now - 3 * DAY }), true);                      // …3 days old
  eq(backupDue({ ...base, since: now - 90 * DAY, last: now - 29 * DAY }), false);
  eq(backupDue({ ...base, since: now - 90 * DAY, last: now - 30 * DAY }), true);
  eq(backupDue({ ...base, since: now - 90 * DAY, snoozedUntil: now + 1 }), false);   // "Later"
  eq(backupDue({ ...base, since: now - 90 * DAY, days: 0 }), false);           // turned off
});

test('backup reminder: how long ago', () => {
  const now = 1_800_000_000_000;
  eq(ago(now - 1000, now), 'today');
  eq(ago(now - DAY, now), 'yesterday');
  eq(ago(now - 12.5 * DAY, now), '12 days ago');
});
