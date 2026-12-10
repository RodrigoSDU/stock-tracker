/*
 * Section heading: sample widget. A full-width label that splits the canvas
 * into sections ("Today", "Bills", "Shopping"…). Shows the fullWidth option:
 * it always spans every column, whatever the column count, and only its
 * height can be stretched.
 *
 * Outside edit mode it has no card, so it reads as a heading, not a tile.
 * Leave the title empty for a plain divider line.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { field, segmented, toggle } from '../../core/ui/form.js';

loadCSS(new URL('./heading.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'heading',
  name: 'Section heading',
  description: 'A full-width title that splits the canvas into sections.',
  icon: 'heading',
  fullWidth: true,
  size: { w: 1, h: 1, minH: 1, maxH: 2 },   // w is ignored: full width wins
  resizable: true,                            // height only
  defaults: () => ({ title: 'Section', subtitle: '', align: 'left', line: true }),

  mount(el, ctx) {
    const title = h('h2', { class: 'hd-title' });
    const subtitle = h('p', { class: 'hd-subtitle' });
    const text = h('div', { class: 'hd-text' }, title, subtitle);
    const root = h('div', { class: 'hd' }, text, h('div', { class: 'hd-line', 'aria-hidden': 'true' }));
    el.append(root);

    const render = (p) => {
      title.textContent = p.title;
      title.hidden = !p.title;
      subtitle.textContent = p.subtitle;
      subtitle.hidden = !p.subtitle;
      text.hidden = !p.title && !p.subtitle;
      root.classList.toggle('hd--center', p.align === 'center');
      root.classList.toggle('hd--line', p.line);
      // Nothing to show: an edit-mode placeholder keeps it findable (see heading.css).
      root.classList.toggle('hd--empty', !p.title && !p.subtitle && !p.line);
    };
    render(ctx.props);
    return { update: render };
  },

  settings(ctx) {
    return h('div', null,
      field({
        label: 'Title', value: ctx.props.title, placeholder: 'Section',
        hint: 'Leave empty for a plain divider line.',
        onInput: (v) => ctx.update({ title: v.trim() }),
      }),
      field({ label: 'Subtitle', value: ctx.props.subtitle, placeholder: 'Optional', onInput: (v) => ctx.update({ subtitle: v.trim() }) }),
      segmented({
        label: 'Alignment', value: ctx.props.align,
        options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }],
        onChange: (v) => ctx.update({ align: v }),
      }),
      toggle({ label: 'Divider line', checked: ctx.props.line, onChange: (v) => ctx.update({ line: v }) }));
  },
};
