/*
 * Confirmation dialog: resolves true if the user confirms.
 *
 *   if (await confirmDialog({ title: 'Delete?', message: '…', confirmText: 'Delete', danger: true })) { … }
 */

import { h } from './dom.js';
import { openSheet } from './sheet.js';

export function confirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const cancel = h('button', { class: 'btn', type: 'button', onClick: () => sheet.close() }, cancelText);
    const ok = h('button', {
      class: ['btn', danger ? 'btn-danger' : 'btn-primary'], type: 'button',
      onClick: () => { result = true; sheet.close(); },
    }, confirmText);
    const sheet = openSheet({
      title,
      content: message ? h('p', { class: 'sheet-text' }, message) : null,
      actions: [cancel, ok],
      onClose: () => resolve(result),
      className: 'sheet-confirm',
    });
    requestAnimationFrame(() => ok.focus());
  });
}
