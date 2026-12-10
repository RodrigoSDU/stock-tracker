/*
 * Stat tile logic without the DOM (unit-tested in tests/stat.test.js).
 */

/**
 * get() returns NaN while there's no value yet (the tile says "Waiting for data").
 * format / currency / better / signed: applied to the tile when this source is picked.
 * signed: show "+" on positive values (gains, changes).
 * @typedef {{ label?: string, get: () => number, subscribe?: (onChange: () => void) => (() => void),
 *   format?: 'plain' | 'compact' | 'currency' | 'percent', currency?: string, better?: 'up' | 'down' | 'none', signed?: boolean }} StatSource
 */

/** @type {Map<string, StatSource>} */
const sources = new Map();

/**
 * Make an app value available to stat tiles (their Settings → Source).
 * Call it in app.config.js setup(), before the tiles render.
 * @param {string} key   saved in the tile's props: don't rename it later
 * @param {StatSource} source
 */
export function registerStatSource(key, source) {
  if (typeof key !== 'string' || !key || typeof source?.get !== 'function') {
    throw new Error('registerStatSource(key, { label, get, subscribe? })');
  }
  sources.set(key, { ...source, label: source.label || key });
}

export const getStatSource = (key) => (key ? sources.get(key) : undefined);
export const listStatSources = () => [...sources];

/**
 * Change between the last two history entries ({ t, v }, oldest first).
 * @returns {{ delta: number, pct: number | null, dir: 'up' | 'down' | 'flat' } | null}
 */
export function change(history) {
  if (!Array.isArray(history) || history.length < 2) return null;
  const a = history.at(-2).v, b = history.at(-1).v;
  const delta = b - a;
  return { delta, pct: a ? (delta / Math.abs(a)) * 100 : null, dir: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat' };
}

/** 'good' | 'bad' | 'neutral' for a direction, given which way is better ('up' | 'down' | 'none'). */
export function tone(dir, better) {
  if (dir === 'flat' || better === 'none') return 'neutral';
  return (dir === 'up') === (better === 'up') ? 'good' : 'bad';
}
