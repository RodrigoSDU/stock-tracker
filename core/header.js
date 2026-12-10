/*
 * Header: app name (+ optional subtitle) on the left, buttons on the right.
 * Order: [config.headerButtons…] [refresh] [tidy*] [grid] [add] [edit/Done] [settings]
 * (*tidy only shows in edit mode)
 *
 * Keyboard shortcuts (desktop; ignored while typing or when a sheet is open):
 *   E edit layout / done   A add widget   G show grid   T tidy up (edit mode)
 *
 * Slots for apps (via api.header, work before or after the header is drawn):
 *   setSubtitle('3 due today')          a line under the app name ('' hides it)
 *   setBadge('settings', true | 5 | 0)  a dot or a count on any header button, by id
 * Built-in button ids: refresh, grid, add, edit, settings. Custom ones use their config id.
 *
 * The refresh button only appears while at least one widget on the canvas has
 * a refresh() hook; it spins while the refresh runs.
 */

import { prefs, ui } from './state.js';
import { setEditMode } from './interact.js';
import { openWidgetPicker } from './picker.js';
import { openSettings } from './settings.js';
import { refreshAll } from './canvas.js';
import { tidy } from './actions.js';
import { h, clear } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { hasOpenSheet } from './ui/sheet.js';
import { isMenuOpen } from './ui/menu.js';

export function setSubtitle(text) {
  ui.patch({ subtitle: text == null ? '' : String(text) });
}

/** value: true = dot, number > 0 = count, falsy = none. */
export function setBadge(id, value) {
  const badges = { ...ui.get().badges };
  if (value) badges[id] = value; else delete badges[id];
  ui.patch({ badges });
}

function iconButton(id, name, label, onClick, extra = {}) {
  return h('button', {
    class: 'icon-btn', type: 'button', 'aria-label': label, title: label, onClick, dataset: { id }, ...extra,
  }, icon(name), h('span', { class: 'badge', hidden: true }));
}

export function initHeader(config, api) {
  const el = document.getElementById('app-header');

  const custom = (config.headerButtons || []).map((b) =>
    iconButton(b.id, b.icon || 'widget', b.title || b.id, () => b.onClick?.(api)));

  const refreshBtn = iconButton('refresh', 'refresh', 'Refresh', () => refreshAll(), { hidden: true });
  const tidyBtn = iconButton('tidy', 'tidy', 'Tidy up: close the gaps', () => tidy(), { hidden: true });
  const toggleGrid = () => prefs.patch({ showGrid: !prefs.get().showGrid });
  const gridBtn = iconButton('grid', 'grid', 'Show grid', toggleGrid, { 'aria-pressed': 'false' });
  const addBtn = iconButton('add', 'plus', 'Add widget', () => openWidgetPicker());
  const editBtn = h('button', {
    class: 'icon-btn edit-btn', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Edit layout', title: 'Edit layout',
    dataset: { id: 'edit' }, onClick: () => setEditMode(!ui.get().editMode),
  }, icon('edit'), h('span', { class: 'edit-btn-done' }, 'Done'), h('span', { class: 'badge', hidden: true }));
  const settingsBtn = iconButton('settings', 'settings', 'Settings', () => openSettings(config));

  // Hover hints show the shortcut; aria-keyshortcuts tells screen readers.
  for (const [btn, key, label] of [[tidyBtn, 'T', 'Tidy up: close the gaps'], [gridBtn, 'G', 'Show grid'], [addBtn, 'A', 'Add widget']]) {
    btn.title = `${label} (${key})`;
    btn.setAttribute('aria-keyshortcuts', key);
  }
  editBtn.setAttribute('aria-keyshortcuts', 'E');

  const subtitle = h('p', { class: 'brand-subtitle', hidden: true });
  const buttons = [...custom, refreshBtn, tidyBtn, gridBtn, addBtn, editBtn, settingsBtn];

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || hasOpenSheet() || isMenuOpen()) return;
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    const k = e.key.toLowerCase();
    if (k === 'e') setEditMode(!ui.get().editMode);
    else if (k === 'a') openWidgetPicker();
    else if (k === 'g') toggleGrid();
    else if (k === 't' && ui.get().editMode) tidy();
    else return;
    e.preventDefault();
  });

  el.append(
    h('div', { class: 'header-inner' },
      h('div', { class: 'brand' },
        h('span', { class: 'brand-icon' }, icon('widget', { size: 22 })),
        h('div', { class: 'brand-text' },
          h('div', { class: 'brand-line' },
            h('h1', { class: 'brand-name' }, config.name),
            h('span', { class: 'brand-mode' }, 'Editing')),
          subtitle)),
      h('div', { class: 'header-actions' }, buttons)));

  const render = () => {
    const s = ui.get();
    gridBtn.setAttribute('aria-pressed', String(prefs.get().showGrid));
    editBtn.setAttribute('aria-pressed', String(s.editMode));
    editBtn.setAttribute('aria-label', s.editMode ? 'Done editing' : 'Edit layout');
    editBtn.title = s.editMode ? 'Done editing (E or Esc)' : 'Edit layout (E)';
    tidyBtn.hidden = !s.editMode;

    refreshBtn.hidden = !s.refreshable;
    refreshBtn.classList.toggle('spinning', s.refreshing);
    refreshBtn.disabled = s.refreshing;

    subtitle.textContent = s.subtitle;
    subtitle.hidden = !s.subtitle;

    for (const btn of buttons) {
      const badge = btn.querySelector('.badge');
      const v = s.badges[btn.dataset.id];
      badge.hidden = !v;
      badge.classList.toggle('badge-dot', v === true);
      clear(badge);
      if (typeof v === 'number' && v > 0) badge.append(v > 99 ? '99+' : String(v));
    }
  };
  prefs.subscribe(render);
  ui.subscribe(render);
  render();
}
