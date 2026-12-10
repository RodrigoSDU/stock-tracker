/*
 * "Add widget" sheet: lists every registered widget type. The new widget goes
 * near the spot last pressed on the canvas (if still on screen), else at the top of the view.
 */

import { listWidgetTypes } from './registry.js';
import { addWidget } from './layout.js';
import { placementHint, reveal } from './canvas.js';
import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { openSheet } from './ui/sheet.js';
import { requestPersistence } from './install.js';

export function openWidgetPicker() {
  const types = listWidgetTypes();

  const add = (type) => {
    sheet.close();
    const item = addWidget(type, placementHint());
    requestAnimationFrame(() => reveal(item.id));
    requestPersistence(); // first real data: a good moment to ask (Firefox shows a prompt)
  };

  const content = types.length
    ? h('div', { class: 'picker-grid' }, types.map((def) =>
      h('button', { class: 'picker-card', type: 'button', onClick: () => add(def.type) },
        h('span', { class: 'picker-icon' }, icon(def.icon, { size: 22 })),
        h('span', { class: 'picker-name' }, def.name),
        def.description && h('span', { class: 'picker-desc' }, def.description),
        h('span', { class: 'picker-size' }, `${def.fullWidth ? 'full width' : def.size.w}×${def.size.h}${def.resizable ? ' · resizable' : ''}`))))
    : h('p', { class: 'sheet-text' }, 'No widget types are registered. Add some to `widgets` in app.config.js.');

  const sheet = openSheet({ title: 'Add widget', content });
}
