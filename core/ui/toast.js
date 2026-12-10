/*
 * Short, non-blocking messages: toast('Saved'), toast('Failed', { type: 'error' })
 */

import { h } from './dom.js';

let host = null;

export function toast(message, { type = 'info', duration = 2600 } = {}) {
  if (!host) {
    host = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const el = h('div', { class: ['toast', `toast-${type}`] }, message);
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, duration);
}
