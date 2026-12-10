/*
 * The app's data, shared by every widget.
 *   lots   the buys entered by hand: { id, symbol, shares, price, date, note }
 *          (see portfolio.js). Kept in backups; nothing here leaves the device.
 */

import { collection } from '../../core/data.js';

export const lots = collection('lots');

/** Today as 'YYYY-MM-DD' in local time. */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
