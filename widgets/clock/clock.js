/*
 * Clock: sample widget. Resizable within limits, ticks with ctx.every()
 * (shared, clock-aligned, paused off screen), and scales its text with container queries.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { toggle } from '../../core/ui/form.js';

loadCSS(new URL('./clock.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'clock',
  name: 'Clock',
  description: 'Current time and date.',
  icon: 'clock',
  size: { w: 2, h: 1, minW: 2, minH: 1, maxW: 6, maxH: 3 },
  resizable: true,
  defaults: () => ({ hour12: false, seconds: false }),

  mount(el, ctx) {
    const time = h('div', { class: 'clock-time' });
    const date = h('div', { class: 'clock-date' });
    el.append(h('div', { class: 'clock' }, time, date));

    const tick = () => {
      const now = new Date();
      const { hour12, seconds } = ctx.props;
      time.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, hour12 });
      date.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    };
    // ctx.every: shared clock-aligned timer, paused while off screen, stopped on removal.
    let stop = null;
    const start = () => {
      stop?.();
      stop = ctx.every(ctx.props.seconds ? 'second' : 'minute', tick);
    };
    tick();
    start();

    return {
      update: () => { tick(); start(); },  // the seconds setting changes the tick rate
    };
  },

  settings(ctx) {
    return h('div', null,
      toggle({ label: '12-hour clock', checked: ctx.props.hour12, onChange: (v) => ctx.update({ hour12: v }) }),
      toggle({ label: 'Show seconds', checked: ctx.props.seconds, onChange: (v) => ctx.update({ seconds: v }) }));
  },
};
