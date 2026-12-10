/*
 * Counter: sample widget. Fixed size (not resizable), tap to count.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, button } from '../../core/ui/form.js';

loadCSS(new URL('./counter.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'counter',
  name: 'Counter',
  description: 'Tap to count up.',
  icon: 'hash',
  size: { w: 1, h: 1 },
  resizable: false,
  defaults: () => ({ label: 'Count', count: 0, step: 1 }),

  mount(el, ctx) {
    const value = h('div', { class: 'counter-value' });
    const label = h('div', { class: 'counter-label' });
    const inc = h('button', { class: 'counter-hit', type: 'button', onClick: () => ctx.update({ count: ctx.props.count + ctx.props.step }) }, value, label);
    const dec = h('button', {
      class: 'counter-dec', type: 'button', 'aria-label': 'Decrease',
      onClick: () => ctx.update({ count: ctx.props.count - ctx.props.step }),
    }, icon('minus', { size: 14, strokeWidth: 2.5 }));
    el.append(h('div', { class: 'counter' }, inc, dec));

    const render = (p) => {
      value.textContent = p.count.toLocaleString();
      label.textContent = p.label;
      inc.setAttribute('aria-label', `${p.label}: ${p.count}. Tap to add ${p.step}.`);
    };
    render(ctx.props);
    return { update: render };
  },

  settings(ctx) {
    return h('div', null,
      field({ label: 'Label', value: ctx.props.label, onInput: (v) => ctx.update({ label: v.trim() || 'Count' }) }),
      field({
        label: 'Step', type: 'number', value: String(ctx.props.step), attrs: { min: 1, inputMode: 'numeric' },
        onChange: (v) => ctx.update({ step: Math.max(1, Math.round(Number(v)) || 1) }),
      }),
      h('div', { class: 'button-row', style: { marginTop: '10px' } },
        button({ label: 'Reset to 0', iconName: 'reset', onClick: () => ctx.update({ count: 0 }) })));
  },
};
