/*
 * Header: app name on the left, buttons on the right.
 * Order: [config.headerButtons…] [grid] [add] [edit/Done] [settings]
 */

import { prefs, ui } from './state.js';
import { setEditMode } from './interact.js';
import { openWidgetPicker } from './picker.js';
import { openSettings } from './settings.js';
import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';

function iconButton(name, label, onClick, extra = {}) {
  return h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, title: label, onClick, ...extra }, icon(name));
}

export function initHeader(config, api) {
  const el = document.getElementById('app-header');

  const custom = (config.headerButtons || []).map((b) =>
    iconButton(b.icon || 'widget', b.title || b.id, () => b.onClick?.(api), { dataset: { id: b.id } }));

  const gridBtn = iconButton('grid', 'Show grid', () => prefs.patch({ showGrid: !prefs.get().showGrid }), { 'aria-pressed': 'false' });
  const addBtn = iconButton('plus', 'Add widget', () => openWidgetPicker());
  const editBtn = h('button', {
    class: 'icon-btn edit-btn', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Edit layout', title: 'Edit layout',
    onClick: () => setEditMode(!ui.get().editMode),
  }, icon('edit'), h('span', { class: 'edit-btn-done' }, 'Done'));
  const settingsBtn = iconButton('settings', 'Settings', () => openSettings(config));

  el.append(
    h('div', { class: 'header-inner' },
      h('div', { class: 'brand' },
        h('span', { class: 'brand-icon' }, icon('widget', { size: 22 })),
        h('h1', { class: 'brand-name' }, config.name),
        h('span', { class: 'brand-mode' }, 'Editing')),
      h('div', { class: 'header-actions' }, custom, gridBtn, addBtn, editBtn, settingsBtn)));

  const refresh = () => {
    gridBtn.setAttribute('aria-pressed', String(prefs.get().showGrid));
    const editing = ui.get().editMode;
    editBtn.setAttribute('aria-pressed', String(editing));
    editBtn.setAttribute('aria-label', editing ? 'Done editing' : 'Edit layout');
    editBtn.title = editing ? 'Done editing' : 'Edit layout';
  };
  prefs.subscribe(refresh);
  ui.subscribe(refresh);
  refresh();
}
