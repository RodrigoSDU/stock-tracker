/*
 * Clock helpers (pure, no DOM): time zones.
 * A zone is an IANA name ('Asia/Tokyo'), or '' for the device's own time.
 */

/** True if this browser knows the zone. */
export function validZone(tz) {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}

/** The zone to format with: undefined (device time) when unset or unknown. */
export const zoneOrLocal = (tz) => (validZone(tz) ? tz : undefined);

/** "Asia/Tokyo" → "Tokyo", "America/Argentina/Buenos_Aires" → "Buenos Aires", "UTC" → "UTC". */
export function zoneCity(tz) {
  return String(tz || '').split('/').pop().replace(/_/g, ' ');
}

/** Minutes the zone is ahead of UTC at `date` (DST-aware). Device time when tz is empty. */
export function zoneOffset(tz, date = new Date()) {
  if (!validZone(tz)) return -date.getTimezoneOffset();
  const name = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' })
    .formatToParts(date).find((p) => p.type === 'timeZoneName')?.value || 'GMT';
  const m = /GMT([+-])(\d{1,2}):?(\d{2})?/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0;
}

/** How far the zone is from device time: "+8h", "−5h 30m", "" when the same. */
export function relativeOffset(tz, date = new Date()) {
  const diff = zoneOffset(tz, date) + date.getTimezoneOffset();
  if (!diff) return '';
  const a = Math.abs(diff), hrs = Math.floor(a / 60), min = a % 60;
  return `${diff > 0 ? '+' : '−'}${hrs ? `${hrs}h` : ''}${hrs && min ? ' ' : ''}${min ? `${min}m` : ''}`;
}

/** "UTC+9", "UTC−3:30", "UTC" for a zone at `date`. */
export function utcLabel(tz, date = new Date()) {
  const off = zoneOffset(tz, date);
  if (!off) return 'UTC';
  const a = Math.abs(off);
  return `UTC${off > 0 ? '+' : '−'}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, '0')}` : ''}`;
}

/**
 * Every zone this browser knows, grouped by region and sorted by city:
 * [['Africa', ['Africa/Abidjan', …]], …, ['Other', ['UTC', …]]].
 * @returns {[string, string[]][]}
 */
export function zoneGroups() {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const groups = new Map();
  for (const tz of ['UTC', ...all.filter((z) => z !== 'UTC')]) {
    const region = tz.includes('/') ? tz.split('/')[0] : 'Other';
    if (!groups.has(region)) groups.set(region, []);
    groups.get(region).push(tz);
  }
  for (const list of groups.values()) list.sort((a, b) => zoneCity(a).localeCompare(zoneCity(b)));
  return [...groups].sort(([a], [b]) => Number(a === 'Other') - Number(b === 'Other') || a.localeCompare(b));
}
