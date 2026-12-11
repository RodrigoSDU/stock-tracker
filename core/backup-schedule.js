/*
 * When to remind about backups (pure; tested in tests/backup.test.js).
 * The reminder itself is core/backup-reminder.js.
 */

export const DAY = 86_400_000;

/**
 * Is a reminder due? (pure)
 * @param {{ now: number, last: number, since: number, snoozedUntil: number, days: number, firstDays: number }} s
 *   last: last backup (0 = never); since: when the data appeared (0 = no data)
 */
export function backupDue({ now, last, since, snoozedUntil, days, firstDays }) {
  if (!days || !since || now < snoozedUntil) return false;
  return last ? now - last >= days * DAY : now - since >= firstDays * DAY;
}

/** "today", "yesterday", "12 days ago". */
export function ago(ms, now = Date.now()) {
  const d = Math.floor((now - ms) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}
