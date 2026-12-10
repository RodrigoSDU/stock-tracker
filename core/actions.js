/*
 * Widget actions as the user sees them: the options sheet (tap a widget in
 * edit mode, or its ⋯ button), the right-click menu, duplicate, lock, delete
 * and tidy up. Each one confirms or announces what happened.
 *
 * The layout changes themselves live in layout.js; this file adds the UI.
 */

import { ui } from './state.js';
import { getWidgetType } from './registry.js';
import { removeWidget, duplicateWidget, setLocked, isLocked, tidyLayout, getWidget } from './layout.js';
import { getInstance, reveal, openExpanded } from './canvas.js';
import { setEditMode } from './interact.js';
import { h } from './ui/dom.js';
import { openSheet } from './ui/sheet.js';
import { openMenu } from './ui/menu.js';
import { confirmDialog } from './ui/confirm.js';
import { toast } from './ui/toast.js';
import { announce } from './ui/announce.js';
import { button, section } from './ui/form.js';

const nameOf = (id) => {
  const item = getWidget(id);
  return getWidgetType(item?.type)?.name || item?.type || 'Widget';
};

/** "row 3, column 2" (1-based, for people). */
export const where = (item) => `row ${item.y + 1}, column ${item.x + 1}`;

export async function requestDelete(id) {
  if (!getWidget(id)) return;
  if (isLocked(id)) { toast('This widget is locked. Unlock it first.'); return; }
  const name = nameOf(id);
  const ok = await confirmDialog({
    title: 'Delete widget?',
    message: `“${name}” and its data will be removed.`,
    confirmText: 'Delete',
    danger: true,
  });
  if (!ok) return;
  removeWidget(id);
  announce(`${name} deleted`);
}

export function duplicate(id) {
  const copy = duplicateWidget(id);
  if (!copy) return;
  requestAnimationFrame(() => reveal(copy.id));
  announce(`${nameOf(id)} duplicated at ${where(copy)}`);
}

export function toggleLock(id) {
  const locked = !isLocked(id);
  setLocked(id, locked);
  const msg = `${nameOf(id)} ${locked ? 'locked' : 'unlocked'}`;
  toast(msg);
  announce(msg);
}

export function tidy() {
  const moved = tidyLayout();
  const msg = moved ? `Gaps closed: ${moved} widget${moved > 1 ? 's' : ''} moved up` : 'Nothing to tidy';
  toast(msg);
  announce(msg);
}

/**
 * The options sheet: the widget's own settings (if its type has any), then
 * Duplicate / Lock, then Delete.
 */
export function openWidgetOptions(id) {
  const inst = getInstance(id);
  if (!inst || !getWidget(id)) return;
  const def = inst.def;
  const locked = isLocked(id);

  let own = null;
  if (def?.settings) {
    try { own = def.settings(inst.ctx); } catch (err) { console.error(err); toast('Could not open settings', { type: 'error' }); }
  }

  const general = section('Widget',
    h('div', { class: 'button-row' },
      button({ label: 'Duplicate', iconName: 'copy', attrs: { disabled: !def }, onClick: () => { sheet.close(); duplicate(id); } }),
      button({
        label: locked ? 'Unlock' : 'Lock', iconName: locked ? 'unlock' : 'lock',
        attrs: { 'aria-pressed': String(locked) },
        onClick: () => { sheet.close(); toggleLock(id); },
      })),
    h('p', { class: 'form-hint' }, locked
      ? 'Locked: it can’t be moved, resized or deleted, and other widgets flow around it.'
      : 'Lock it to keep it in place while you rearrange the rest.'));

  const sheet = openSheet({
    title: def ? (own ? `${def.name} settings` : def.name) : 'Unknown widget',
    content: [own, general],
    actions: [
      button({
        label: 'Delete', iconName: 'trash', variant: 'danger', attrs: { disabled: locked },
        onClick: () => { sheet.close(); requestDelete(id); },
      }),
      button({ label: 'Done', variant: 'primary', onClick: () => sheet.close() }),
    ],
  });
}

/** Right-click (or the keyboard menu key) on a widget. */
export function openWidgetMenu(id, x, y) {
  const inst = getInstance(id);
  if (!inst) return;
  const locked = isLocked(id);
  const editing = ui.get().editMode;
  openMenu({
    x, y,
    label: `${nameOf(id)} options`,
    items: [
      inst.def?.expanded ? { label: 'Open', icon: 'expand', onClick: () => openExpanded(id) } : undefined,
      editing
        ? { label: 'Done editing', icon: 'check', onClick: () => setEditMode(false) }
        : { label: 'Edit layout', icon: 'edit', onClick: () => setEditMode(true) },
      { label: inst.def?.settings ? 'Settings…' : 'Options…', icon: 'settings', onClick: () => openWidgetOptions(id) },
      null,
      { label: 'Duplicate', icon: 'copy', disabled: !inst.def, onClick: () => duplicate(id) },
      { label: locked ? 'Unlock' : 'Lock', icon: locked ? 'unlock' : 'lock', onClick: () => toggleLock(id) },
      null,
      { label: 'Delete', icon: 'trash', danger: true, disabled: locked, onClick: () => requestDelete(id) },
    ].filter((it) => it !== undefined),
  });
}
