/*
 * Screen-reader announcements: announce('Note moved to row 3, column 2').
 * Uses one polite live region; nothing is shown on screen.
 */

import { h } from './dom.js';

let region = null;
let timer = 0;

export function announce(message) {
  if (!region) {
    region = h('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
    document.body.append(region);
  }
  // Clear first so repeating the same message is still read out.
  region.textContent = '';
  clearTimeout(timer);
  timer = setTimeout(() => { region.textContent = String(message); }, 60);
}
