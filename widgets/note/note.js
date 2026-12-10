/*
 * Note: sample widget. Shows the full widget contract:
 * resizable, props, silent updates while typing, update(), a settings sheet,
 * and an expanded (full-screen) view that stays in sync with the tile.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field } from '../../core/ui/form.js';

loadCSS(new URL('./note.css', import.meta.url));

/**
 * A textarea bound to props.text: saves silently while typing (debounced),
 * and follows changes made elsewhere (the other view, an import…).
 * @param {import('../../core/types.js').WidgetCtx} ctx
 */
function textEditor(ctx, className) {
  const text = h('textarea', { class: className, placeholder: 'Write something…', 'aria-label': 'Note' });
  text.value = ctx.props.text;

  let timer = 0;
  const save = () => {
    clearTimeout(timer);
    timer = 0;
    if (text.value !== ctx.props.text) ctx.update({ text: text.value }, { silent: true });
  };
  text.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 300); });
  text.addEventListener('blur', save);

  return {
    el: text,
    sync: (props) => { if (text.value !== props.text) text.value = props.text; },
    flush: save,
  };
}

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
    const editor = textEditor(ctx, 'note-text');
    const expand = h('button', {
      class: 'note-expand', type: 'button', 'aria-label': 'Open full screen', title: 'Open full screen',
      onClick: () => { editor.flush(); ctx.expand(); },
    }, icon('expand', { size: 15 }));
    el.append(h('div', { class: 'note' }, h('div', { class: 'note-head' }, title, expand), editor.el));

    const render = (props) => {
      title.textContent = props.title;
      title.hidden = !props.title;
      editor.sync(props);
    };
    render(ctx.props);

    return {
      update: render,
      destroy: editor.flush,
    };
  },

  /** Full-screen editor. Edits show up in the tile and vice versa. */
  expanded(el, ctx) {
    const editor = textEditor(ctx, 'note-text note-text--large');
    el.append(editor.el);
    requestAnimationFrame(() => editor.el.focus());
    return {
      update: editor.sync,
      destroy: editor.flush,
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
