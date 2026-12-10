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

// Visual sizes H1–H3. The app name in the header is the page's <h1>, so the
// markup is one level lower (h2–h4) to keep a valid outline for screen readers.
const LEVELS = { 1: 'h2', 2: 'h3', 3: 'h4' };

/** Props saved before an option existed fall back to the original look. */
const withDefaults = (p) => ({
  level: 2, align: 'left', valign: 'bottom', color: 'default', caps: false, line: true, ...p,
});

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'heading',
  name: 'Section heading',
  description: 'A full-width title that splits the canvas into sections.',
  icon: 'heading',
  fullWidth: true,
  size: { w: 1, h: 1, minH: 1, maxH: 3 },   // w is ignored: full width wins
  resizable: true,                            // height only
  defaults: () => ({
    title: 'Section', subtitle: '', level: 2,
    align: 'left',        // left | center | right
    valign: 'bottom',     // top | middle | bottom: bottom sits close to the widgets below
    color: 'default',     // default | muted | accent
    caps: false,          // small uppercase label style
    line: true,           // divider line under the text
  }),

  mount(el, ctx) {
    let title = h('h3', { class: 'hd-title' });
    const subtitle = h('p', { class: 'hd-subtitle' });
    const text = h('div', { class: 'hd-text' }, title, subtitle);
    const root = h('div', { class: 'hd' }, text, h('div', { class: 'hd-line', 'aria-hidden': 'true' }));
    el.append(root);

    const render = (raw) => {
      const p = withDefaults(raw);
      const tag = LEVELS[p.level] || 'h3';
      if (title.localName !== tag) {
        const next = h(tag, { class: 'hd-title' });
        title.replaceWith(next);
        title = next;
      }
      title.textContent = p.title;
      title.hidden = !p.title;
      subtitle.textContent = p.subtitle;
      subtitle.hidden = !p.subtitle;
      text.hidden = !p.title && !p.subtitle;
      root.className = [
        'hd', `hd--l${p.level}`, `hd--${p.align}`, `hd--v-${p.valign}`, `hd--c-${p.color}`,
        p.caps && 'hd--caps', p.line && 'hd--line',
        // Nothing to show: an edit-mode placeholder keeps it findable (see heading.css).
        !p.title && !p.subtitle && !p.line && 'hd--empty',
      ].filter(Boolean).join(' ');
    };
    render(ctx.props);
    return { update: render };
  },

  settings(ctx) {
    const p = withDefaults(ctx.props);
    return h('div', null,
      field({
        label: 'Title', value: p.title, placeholder: 'Section',
        hint: 'Leave empty for a plain divider line.',
        onInput: (v) => ctx.update({ title: v.trim() }),
      }),
      field({ label: 'Subtitle', value: p.subtitle, placeholder: 'Optional', onInput: (v) => ctx.update({ subtitle: v.trim() }) }),
      segmented({
        label: 'Size', value: p.level,
        options: [{ value: 1, label: 'H1' }, { value: 2, label: 'H2' }, { value: 3, label: 'H3' }],
        onChange: (v) => ctx.update({ level: v }),
      }),
      segmented({
        label: 'Horizontal', value: p.align,
        options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }],
        onChange: (v) => ctx.update({ align: v }),
      }),
      segmented({
        label: 'Vertical', value: p.valign,
        options: [{ value: 'top', label: 'Top' }, { value: 'middle', label: 'Middle' }, { value: 'bottom', label: 'Bottom' }],
        onChange: (v) => ctx.update({ valign: v }),
      }),
      segmented({
        label: 'Color', value: p.color,
        options: [{ value: 'default', label: 'Default' }, { value: 'muted', label: 'Muted' }, { value: 'accent', label: 'Accent' }],
        onChange: (v) => ctx.update({ color: v }),
      }),
      toggle({ label: 'Uppercase label style', checked: p.caps, onChange: (v) => ctx.update({ caps: v }) }),
      toggle({ label: 'Divider line', checked: p.line, onChange: (v) => ctx.update({ line: v }) }));
  },
};
