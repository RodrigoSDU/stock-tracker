/*
 * Checklist: sample widget. Shows shared data collections (core/data.js).
 *
 * The items don't live in the widget: they're in two app-level collections,
 *   checklists        { id, title }               one record per list
 *   checklist-items   { id, list, text, done }    every item of every list
 * and the widget only remembers which list it shows (props.list). So:
 *   - Two widgets showing the same list stay in sync (Duplicate makes one).
 *   - Lists are app data: they're in backups, and deleting the widget keeps
 *     the list. Settings → List can show it again, or delete it for good.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, toggle, button, segmented } from '../../core/ui/form.js';
import { confirmDialog } from '../../core/ui/confirm.js';
import { collection } from '../../core/data.js';

loadCSS(new URL('./checklist.css', import.meta.url));

const lists = collection('checklists');
const items = collection('checklist-items');

const TEXT_MAX = 200;
const DEFAULT_TITLE = 'Checklist';

/* ── Data helpers (exported for tests and for other widgets) ─────────────── */

export const itemsOf = (listId) => items.filter((i) => i.list === listId);

/** Display order: stored order, with done items last if asked. */
export function ordered(list, doneLast) {
  return doneLast ? [...list.filter((i) => !i.done), ...list.filter((i) => i.done)] : [...list];
}

export function addItem(listId, text) {
  const t = text.trim().slice(0, TEXT_MAX);
  return t ? items.add({ list: listId, text: t, done: false }) : null;
}

export function clearDone(listId) {
  items.replace(items.filter((i) => i.list !== listId || !i.done));
}

/** Swap an item with its neighbour in the same list (dir -1 = up, +1 = down). */
export function moveItem(id, dir) {
  const all = items.all();
  const from = all.findIndex((i) => i.id === id);
  if (from < 0) return;
  const same = (i) => i.list === all[from].list;
  let j = from + dir;
  while (j >= 0 && j < all.length && !same(all[j])) j += dir;
  if (j < 0 || j >= all.length) return;
  items.move(id, j); // up: lands before the neighbour; down: after it (see collection.move)
}

export function deleteList(listId) {
  items.replace(items.filter((i) => i.list !== listId)); // one write, one re-render
  lists.remove(listId);
}

/** The list this widget shows; creates one on first use (or if it was deleted). */
function ensureList(ctx) {
  const found = ctx.props.list && lists.get(ctx.props.list);
  if (found) return found;
  const created = lists.add({ title: DEFAULT_TITLE });
  // Saved after mount() returns: an update during mount would re-mount the widget.
  queueMicrotask(() => ctx.update({ list: created.id }));
  return created;
}

/** A small progress ring (SVG; h() only makes HTML elements). */
function progressRing() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', 'cl-ring');
  svg.setAttribute('aria-hidden', 'true');
  const circle = (cls) => {
    const c = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: 10, cy: 10, r: 8, pathLength: 100, class: cls })) c.setAttribute(k, String(v));
    svg.append(c);
    return c;
  };
  circle('cl-ring-track');
  const fill = circle('cl-ring-fill');
  return { el: svg, set: (pct) => fill.setAttribute('stroke-dasharray', `${pct} 100`) };
}

const countText = (list) => `${list.filter((i) => i.done).length}/${list.length}`;

/* ── Shared pieces of the tile and the expanded view ─────────────────────── */

function checkRow(it, extra) {
  const box = h('input', {
    type: 'checkbox', class: 'cl-check', checked: it.done,
    onChange: (e) => items.update(it.id, { done: e.target.checked }),
  });
  return h('li', { class: ['cl-item', it.done && 'is-done'], dataset: { id: it.id } },
    h('label', { class: 'cl-label' }, box, h('span', { class: 'cl-text' }, it.text)),
    extra);
}

function addField(getListId, placeholder = 'Add item…') {
  const input = h('input', {
    class: 'cl-add-input', type: 'text', placeholder, maxlength: TEXT_MAX,
    enterkeyhint: 'done', 'aria-label': 'Add item', autocomplete: 'off',
    onKeydown: (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (addItem(getListId(), input.value)) input.value = ''; // focus stays: add the next one
    },
  });
  return input;
}

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'checklist',
  name: 'Checklist',
  description: 'Tick things off. Lists can be shown in more than one widget.',
  icon: 'check',
  size: { w: 2, h: 2, minW: 1, minH: 1, maxH: 10 },
  resizable: true,
  defaults: () => ({ list: null, hideDone: false, doneLast: true, progress: 'ring' }),   // progress: ring | bar | none

  mount(el, ctx) {
    let listId = ensureList(ctx).id;

    const title = h('div', { class: 'cl-title' });
    const count = h('div', { class: 'cl-count' });
    const bar = h('div', { class: 'cl-bar' }, h('div', { class: 'cl-bar-fill' }));
    const ring = progressRing();
    const root = h('div', { class: 'cl' });
    const open = h('button', {
      class: 'cl-open', type: 'button', 'aria-label': 'Open list', title: 'Open list',
      onClick: () => ctx.expand(),
    }, icon('expand', { size: 15 }));
    const ul = h('ul', { class: 'cl-list' });
    const empty = h('p', { class: 'cl-empty' });
    root.append(h('div', { class: 'cl-head' }, title, h('div', { class: 'cl-progress' }, ring.el, count), open), bar, ul, empty, addField(() => listId));
    el.append(root);

    let replacing = false;
    const render = () => {
      const list = lists.get(listId);
      if (!list) {
        // Deleted (here or in another widget): start a new one. Creating it notifies
        // subscribers (this render too) before listId is set, hence the guard.
        if (replacing) return;
        replacing = true;
        try { listId = ensureList(ctx).id; } finally { replacing = false; }
        render();
        return;
      }
      const all = itemsOf(listId);
      const shown = ordered(ctx.props.hideDone ? all.filter((i) => !i.done) : all, ctx.props.doneLast);
      title.textContent = list.title;
      const done = all.filter((i) => i.done).length;
      const pct = all.length ? (100 * done) / all.length : 0;
      count.textContent = all.length ? countText(all) : '';
      count.setAttribute('aria-label', all.length ? `${done} of ${all.length} done` : '');
      /** @type {HTMLElement} */ (bar.firstChild).style.width = `${pct}%`;
      ring.set(pct);
      const progress = ctx.props.progress || 'ring'; // older widgets have no prop: ring
      root.classList.toggle('cl--ring', progress === 'ring' && all.length > 0);
      root.classList.toggle('cl--bar', progress === 'bar' && all.length > 0);
      root.classList.toggle('cl--complete', all.length > 0 && done === all.length);
      ul.replaceChildren(...shown.map((it) => checkRow(it)));
      empty.textContent = !all.length ? 'Nothing here yet.' : !shown.length ? 'All done.' : '';
      empty.hidden = !!shown.length;
    };
    render();
    ctx.onDestroy(items.subscribe(render));
    ctx.onDestroy(lists.subscribe(render));

    return {
      update: (p) => { if (p.list && p.list !== listId && lists.get(p.list)) listId = p.list; render(); },
    };
  },

  /** Full-screen view: edit text, reorder, delete, clear completed. */
  expanded(el, ctx) {
    const listId = () => ctx.props.list;
    const titleInput = h('input', {
      class: 'input cl-title-input', type: 'text', maxlength: 80, 'aria-label': 'List title',
      onChange: () => lists.update(listId(), { title: titleInput.value.trim() || DEFAULT_TITLE }),
    });
    const ul = h('ul', { class: 'cl-list cl-list--edit' });
    const summary = h('p', { class: 'cl-summary' });
    const clear = button({ label: 'Clear completed', iconName: 'check', onClick: () => clearDone(listId()) });
    el.append(h('div', { class: 'cl-expanded' },
      titleInput, summary, ul, addField(listId, 'Add an item and press Enter'), h('div', { class: 'button-row' }, clear)));

    const iconBtn = (name, label, onClick, cls = '') => h('button', {
      class: ['cl-icon-btn', cls], type: 'button', 'aria-label': label, title: label, onClick,
    }, icon(name, { size: 16 }));

    const editRow = (it) => {
      const text = h('input', {
        class: 'cl-edit-text', type: 'text', value: it.text, maxlength: TEXT_MAX, 'aria-label': 'Item text',
        onChange: () => {
          const t = text.value.trim();
          if (t) items.update(it.id, { text: t }); else text.value = it.text;
        },
      });
      const box = h('input', {
        type: 'checkbox', class: 'cl-check', checked: it.done, 'aria-label': `Done: ${it.text}`,
        onChange: (e) => items.update(it.id, { done: e.target.checked }),
      });
      return h('li', { class: ['cl-item', it.done && 'is-done'], dataset: { id: it.id } },
        box, text,
        iconBtn('back', 'Move up', () => moveItem(it.id, -1), 'cl-up'),
        iconBtn('back', 'Move down', () => moveItem(it.id, 1), 'cl-down'),
        iconBtn('trash', 'Delete item', () => items.remove(it.id), 'cl-del'));
    };

    const render = () => {
      const list = lists.get(listId());
      if (!list) { ctx.close?.(); return; }
      if (document.activeElement !== titleInput) titleInput.value = list.title;
      const all = itemsOf(list.id);
      const done = all.filter((i) => i.done).length;
      summary.textContent = all.length ? `${done} of ${all.length} done` : 'Nothing here yet.';
      // Keep the field being typed in: re-render only rows that aren't focused.
      const focused = /** @type {HTMLElement | null} */ (ul.contains(document.activeElement) ? document.activeElement : null);
      const focusedId = focused?.closest('li')?.dataset.id;
      const focusClass = focused?.className;
      ul.replaceChildren(...all.map(editRow));
      if (focusedId) /** @type {HTMLElement | null} */ (ul.querySelector(`li[data-id="${focusedId}"] .${String(focusClass).split(' ')[0]}`))?.focus();
      clear.disabled = !done;
    };
    render();
    ctx.onDestroy(items.subscribe(render));
    ctx.onDestroy(lists.subscribe(render));
    return { update: render };
  },

  settings(ctx) {
    const listOf = () => lists.get(ctx.props.list);
    const title = field({
      label: 'List title', value: listOf()?.title || '',
      onInput: (v) => { const l = listOf(); if (l) lists.update(l.id, { title: v.trim() || DEFAULT_TITLE }); },
    });
    const titleInput = /** @type {HTMLInputElement} */ (title.querySelector('input'));
    const selectId = `cl-list-${ctx.id}`;
    const select = h('select', {
      id: selectId, class: 'input',
      onChange: () => {
        ctx.update({ list: select.value === '__new' ? lists.add({ title: DEFAULT_TITLE }).id : select.value });
        titleInput.value = listOf()?.title || '';
      },
    },
    lists.all().map((l) => h('option', { value: l.id, selected: l.id === ctx.props.list }, `${l.title} (${itemsOf(l.id).length})`)),
    h('option', { value: '__new' }, '+ New empty list'));

    return h('div', null,
      title,
      h('div', { class: 'form-field' },
        h('label', { class: 'form-label', for: selectId }, 'Show list'),
        select,
        h('div', { class: 'form-hint' }, 'Widgets showing the same list stay in sync. Lists are kept when a widget is deleted.')),
      toggle({ label: 'Hide completed', checked: ctx.props.hideDone, onChange: (v) => ctx.update({ hideDone: v }) }),
      toggle({ label: 'Completed at the bottom', checked: ctx.props.doneLast, onChange: (v) => ctx.update({ doneLast: v }) }),
      segmented({
        label: 'Progress', value: ctx.props.progress || 'ring',
        options: [{ value: 'ring', label: 'Ring' }, { value: 'bar', label: 'Bar' }, { value: 'none', label: 'None' }],
        onChange: (v) => ctx.update({ progress: v }),
      }),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Clear done', iconName: 'check', onClick: () => clearDone(ctx.props.list) }),
        button({
          label: 'Delete list', iconName: 'trash', variant: 'danger',
          onClick: async () => {
            const n = itemsOf(ctx.props.list).length;
            const ok = await confirmDialog({
              title: 'Delete this list?',
              message: `“${lists.get(ctx.props.list)?.title}” and its ${n} item${n === 1 ? '' : 's'} will be deleted, also from other widgets showing it.`,
              confirmText: 'Delete', danger: true,
            });
            if (ok) deleteList(ctx.props.list); // the widget then starts a new empty list
          },
        })));
  },
};
