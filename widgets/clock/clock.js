/*
 * Clock: sample widget. Resizable within limits, ticks with ctx.every()
 * (shared, clock-aligned, paused off screen), and scales its text with container queries.
 * Optional time zone (a world clock): the city becomes the title unless one is set,
 * and the date line shows how far ahead or behind it is ("+8h").
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { toggle, field } from '../../core/ui/form.js';
import { zoneOrLocal, zoneCity, relativeOffset, utcLabel, zoneGroups } from './clock-data.js';

loadCSS(new URL('./clock.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'clock',
  name: 'Clock',
  description: 'Current time and date, here or in another time zone.',
  icon: 'clock',
  size: { w: 2, h: 1, minW: 2, minH: 1, maxW: 6, maxH: 3 },
  resizable: true,
  defaults: () => ({ title: '', tz: '', hour12: false, seconds: false }),   // tz: IANA zone, '' = this device

  mount(el, ctx) {
    const title = h('div', { class: 'clock-title' });
    const time = h('div', { class: 'clock-time' });
    const date = h('div', { class: 'clock-date' });
    const root = h('div', { class: 'clock' }, title, time, date);
    el.append(root);

    const tick = () => {
      const { hour12, seconds } = ctx.props;
      const timeZone = zoneOrLocal(ctx.props.tz);   // unknown zone: device time
      const name = ctx.props.title || (timeZone ? zoneCity(timeZone) : '');
      title.textContent = name;
      title.hidden = !name;
      root.classList.toggle('has-title', !!name);
      const now = new Date();
      time.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, hour12, timeZone });
      const rel = timeZone ? relativeOffset(timeZone, now) : '';
      date.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone }) + (rel ? ` · ${rel}` : '');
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
    const now = new Date();
    const current = zoneOrLocal(ctx.props.tz) || '';
    const titleField = field({
      label: 'Title', value: ctx.props.title || '', placeholder: current ? zoneCity(current) : 'Optional',
      onInput: (v) => ctx.update({ title: v.trim() }),
    });
    const titleInput = /** @type {HTMLInputElement} */ (titleField.querySelector('input'));
    const selectId = `clock-tz-${ctx.id}`;
    const select = h('select', {
      id: selectId, class: 'input',
      onChange: () => { ctx.update({ tz: select.value }); titleInput.placeholder = select.value ? zoneCity(select.value) : 'Optional'; },
    },
    h('option', { value: '', selected: !current }, 'This device'),
    zoneGroups().map(([region, zones]) => h('optgroup', { label: region },
      zones.map((tz) => h('option', { value: tz, selected: tz === current }, `${zoneCity(tz)} (${utcLabel(tz, now)})`)))));
    return h('div', null,
      titleField,
      h('div', { class: 'form-field' },
        h('label', { class: 'form-label', for: selectId }, 'Time zone'),
        select,
        h('div', { class: 'form-hint' }, 'Daylight saving is handled for you.')),
      toggle({ label: '12-hour clock', checked: ctx.props.hour12, onChange: (v) => ctx.update({ hour12: v }) }),
      toggle({ label: 'Show seconds', checked: ctx.props.seconds, onChange: (v) => ctx.update({ seconds: v }) }));
  },
};
