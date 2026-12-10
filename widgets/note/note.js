/*
 * Note: sample widget. Shows the full widget contract:
 * resizable, props, silent updates while typing, update(), and a settings sheet.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { field } from '../../core/ui/form.js';

loadCSS(new URL('./note.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'note',
  name: 'Note',
  description: 'A text note.',
  icon: 'note',
  size: { w: 2, h: 2, minW: 1, minH: 1, maxW: 10, maxH: 8 },
  resizable: true,
  defaults: () => ({ title: '', text: '' }),

  mount(el, ctx) {
    const title = h('div', { class: 'note-title' });
    const text = h('textarea', { class: 'note-text', placeholder: 'Write something…', 'aria-label': 'Note' });
    el.append(h('div', { class: 'note' }, title, text));

    const render = (props) => {
      title.textContent = props.title;
      title.hidden = !props.title;
      if (text.value !== props.text) text.value = props.text;
    };
    render(ctx.props);

    // Save while typing without re-rendering (silent), debounced.
    let timer = 0;
    const save = () => { clearTimeout(timer); ctx.update({ text: text.value }, { silent: true }); };
    text.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 300); });
    text.addEventListener('blur', save);

    return {
      update: render,
      destroy: () => { if (timer) save(); },
    };
  },

  settings(ctx) {
    return field({
      label: 'Title',
      value: ctx.props.title,
      placeholder: 'Optional',
      onInput: (v) => ctx.update({ title: v.trim() }),
    });
  },
};
