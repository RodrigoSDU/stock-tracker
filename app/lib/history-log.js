/*
 * Records the daily value snapshots (see history.js) into the `history`
 * collection. Like the buys, it stays on this device and is in backups.
 */

import { collection } from '../../core/data.js';
import { snapshot, subscribe } from './live.js';
import { snapshotFor } from './history.js';

export const history = collection('history');

/** Save (or update) today's point if it changed. */
export function recordSnapshot() {
  const { list, totals } = snapshot();
  const s = snapshotFor(totals, list);
  if (!s) return null;
  const cur = history.get(s.id);
  if (!cur) history.add(s);
  else if (cur.value !== s.value || cur.cost !== s.cost) history.update(s.id, { value: s.value, cost: s.cost });
  return s;
}

/** Start recording (once, from app setup): on new prices and on changed buys. */
export function startHistory() {
  let queued = false;
  subscribe(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; recordSnapshot(); });
  });
  recordSnapshot();
}
