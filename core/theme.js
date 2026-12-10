/*
 * Light/dark theme. prefs.theme is 'system' | 'dark' | 'light'; the resolved
 * theme is set as <html data-theme="dark|light">, which styles/tokens.css keys off.
 */

import { prefs } from './state.js';
import { drawGrid } from './canvas.js';

const media = matchMedia('(prefers-color-scheme: dark)');

export function applyTheme() {
  const t = prefs.get().theme;
  const dark = t === 'dark' || (t !== 'light' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  drawGrid();
}

export function initTheme() {
  applyTheme();
  prefs.subscribe((p, prev) => { if (p.theme !== prev.theme) applyTheme(); });
  media.addEventListener('change', applyTheme);
}
