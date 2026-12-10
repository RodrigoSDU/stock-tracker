/*
 * Counter: sample widget. Tap to count. One counter, or several on one tile
 * (a tally: coffee / water / push-ups): add them in Settings and resize the
 * tile to give them room.
 *
 * Props: { items: [{ id, label, count }], step }. Older counters saved
 * { label, count } before `items` existed; itemsOf() reads both, and the
 * first change writes `items`.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, button } from '../../core/ui/form.js';
import { itemsOf, columnsFor } from './counter-data.js';

loadCSS(new URL('./counter.css', import.meta.url));

const MAX_ITEMS = 12;
const newId = () => Math.random().toString(36).slice(2, 8);

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'counter',
  name: 'Counter',
  description: 'Tap to count up. One counter or several on a tile.',
  icon: 'hash',
  size: { w: 1, h: 1, minW: 1, minH: 1, maxW: 4, maxH: 4 },
  resizable: true,
  defaults: () => ({ items: [{ id: 'a', label: 'Count', count: 0 }], step: 1 }),

  mount(el, ctx) {
    const root = h('div', { class: 'counter' });
    el.append(root);

    const change = (id, by) => ctx.update({
      items: itemsOf(ctx.props).map((it) => (it.id === id ? { ...it, count: it.count + by } : it)),
    });

    /** One cell per counter, rebuilt only when the set of counters changes. */
    let shape = '';
    /** @type {Map<string, { value: HTMLElement, label: HTMLElement, inc: HTMLElement, dec: HTMLElement }>} */
    let cells = new Map();

    const render = () => {
      const p = ctx.props;
      const items = itemsOf(p);
      const multi = items.length > 1;
      const nextShape = items.map((it) => it.id).join();
      if (nextShape !== shape) {
        shape = nextShape;
        cells = new Map();
        root.replaceChildren(...items.map((it) => {
          const value = h('span', { class: 'counter-value' });
          const label = h('span', { class: 'counter-label' });
          const inc = h('button', { class: 'counter-hit', type: 'button', onClick: () => change(it.id, ctx.props.step) }, value, label);
          const dec = h('button', { class: 'counter-dec', type: 'button', onClick: () => change(it.id, -ctx.props.step) },
            icon('minus', { size: 14, strokeWidth: 2.5 }));
          cells.set(it.id, { value, label, inc, dec });
          return h('div', { class: 'counter-cell' }, inc, dec);
        }));
      }
      const { w, h: rows } = ctx.size;
      root.classList.toggle('is-multi', multi);
      const cols = multi ? columnsFor(items.length, w, rows) : 1;
      root.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      // The last counter takes up any empty slots in the last row.
      const spare = (cols - (items.length % cols)) % cols;
      /** @type {HTMLElement} */ (root.lastElementChild).style.gridColumn = spare ? `span ${spare + 1}` : '';
      for (const it of items) {
        const c = cells.get(it.id);
        c.value.textContent = it.count.toLocaleString();
        c.label.textContent = it.label;
        c.inc.setAttribute('aria-label', `${it.label}: ${it.count}. Tap to add ${p.step}.`);
        c.dec.setAttribute('aria-label', `Decrease ${it.label}`);
      }
    };
    render();
    return { update: render, resize: render };
  },

  settings(ctx) {
    const list = h('div', { class: 'counter-list' });
    const addBtn = button({ label: 'Add a counter', iconName: 'plus', onClick: () => {
      const items = itemsOf(ctx.props);
      ctx.update({ items: [...items, { id: newId(), label: `Count ${items.length + 1}`, count: 0 }] });
      drawList();
      /** @type {HTMLInputElement | null} */ (list.querySelector('.counter-row:last-child input'))?.select();
    } });

    const setItem = (id, patch) => ctx.update({ items: itemsOf(ctx.props).map((it) => (it.id === id ? { ...it, ...patch } : it)) });
    const drawList = () => {
      const items = itemsOf(ctx.props);
      list.replaceChildren(...items.map((it, i) => h('div', { class: 'counter-row' },
        h('input', {
          class: 'input', type: 'text', value: it.label, maxlength: 40, 'aria-label': `Counter ${i + 1} label`,
          onInput: (e) => setItem(it.id, { label: e.target.value.trim() || 'Count' }),
        }),
        items.length > 1 ? h('button', {
          class: 'counter-remove', type: 'button', 'aria-label': `Remove ${it.label}`, title: 'Remove',
          onClick: () => { ctx.update({ items: itemsOf(ctx.props).filter((x) => x.id !== it.id) }); drawList(); },
        }, icon('trash', { size: 16 })) : null)));
      addBtn.hidden = items.length >= MAX_ITEMS;
    };
    drawList();

    return h('div', null,
      h('div', { class: 'form-field' },
        h('div', { class: 'form-label' }, itemsOf(ctx.props).length > 1 ? 'Counters' : 'Label'),
        list,
        h('div', { class: 'form-hint' }, 'Several counters share the tile: resize it to give them room.')),
      h('div', { class: 'button-row' }, addBtn),
      field({
        label: 'Step', type: 'number', value: String(ctx.props.step), attrs: { min: 1, inputMode: 'numeric' },
        onChange: (v) => ctx.update({ step: Math.max(1, Math.round(Number(v)) || 1) }),
      }),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Reset to 0', iconName: 'reset', onClick: () => ctx.update({ items: itemsOf(ctx.props).map((it) => ({ ...it, count: 0 })) }) })));
  },
};
