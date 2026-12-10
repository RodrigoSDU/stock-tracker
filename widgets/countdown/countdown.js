/*
 * Countdown: sample widget. Days (or hours, minutes, seconds) until a date,
 * optionally every year (birthdays). Shows ctx.every() switching speed:
 * it redraws once a minute, and every second only in the last hour. Like all
 * ctx.every timers it pauses while off screen or while the app is hidden.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { field, toggle } from '../../core/ui/form.js';
import { describe, targetDate, dateIn } from './countdown-data.js';

loadCSS(new URL('./countdown.css', import.meta.url));

/** "Sat, Jan 9", "Sat, Jan 9 · 09:00", "Every year · Dec 25". */
function dateLine(p, now = new Date()) {
  const t = targetDate(p.date, p.time, p.yearly, now);
  if (!t) return 'Pick a date in settings';
  const day = t.toLocaleDateString([], {
    weekday: p.yearly ? undefined : 'short', month: 'short', day: 'numeric',
    year: !p.yearly && t.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
  const time = p.time ? ` · ${t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';
  return p.yearly ? `Every year · ${day}${time}` : `${day}${time}`;
}

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'countdown',
  name: 'Countdown',
  description: 'Days until a date. Can repeat every year.',
  icon: 'hourglass',
  size: { w: 2, h: 1, minW: 1, minH: 1, maxW: 4, maxH: 3 },
  resizable: true,
  defaults: () => ({
    label: 'Vacation',
    date: dateIn(30),   // 'YYYY-MM-DD', local
    time: '',           // 'HH:MM', or '' for all day
    yearly: false,      // birthdays, anniversaries
  }),

  mount(el, ctx) {
    const label = h('div', { class: 'cd-label' });
    const value = h('span', { class: 'cd-value' });
    const unit = h('span', { class: 'cd-unit' });
    const when = h('div', { class: 'cd-when' });
    const root = h('div', { class: 'cd', role: 'timer' }, label, h('div', { class: 'cd-figure' }, value, unit), when);
    el.append(root);

    let tick = '';
    let stop = () => {};
    const render = () => {
      const p = ctx.props;
      const d = describe(p.date, p.time, p.yearly);
      label.textContent = p.label;
      label.hidden = !p.label;
      value.textContent = d?.value ?? '–';
      unit.textContent = d?.unit ?? '';
      unit.hidden = !d?.unit;
      when.textContent = dateLine(p);
      root.className = `cd is-${d?.state ?? 'future'}`;
      root.classList.toggle('is-word', !!d && !d.unit && !/\d/.test(d.value));   // "Today", "Tomorrow", "Now"
      root.setAttribute('aria-label', `${p.label ? `${p.label}: ` : ''}${d?.spoken ?? 'no date'}. ${when.textContent}`);
      // Redraw as often as the display needs: every second only in the last hour.
      const next = d?.tick ?? 'minute';
      if (next !== tick) { stop(); tick = next; stop = ctx.every(next, render); }
    };
    render();
    return { update: render };
  },

  settings(ctx) {
    const p = ctx.props;
    const time = field({
      label: 'Time', type: 'time', value: p.time || '09:00',
      onChange: (v) => { if (v) ctx.update({ time: v }); },
    });
    time.hidden = !p.time;
    return h('div', null,
      field({ label: 'Label', value: p.label, placeholder: 'Vacation', onInput: (v) => ctx.update({ label: v.trim() }) }),
      field({ label: 'Date', type: 'date', value: p.date, onChange: (v) => { if (v) ctx.update({ date: v }); } }),
      toggle({
        label: 'All day', hint: 'Off: count down to a time, down to the second in the last hour.', checked: !p.time,
        onChange: (allDay) => {
          time.hidden = allDay;
          ctx.update({ time: allDay ? '' : /** @type {HTMLInputElement} */ (time.querySelector('input')).value || '09:00' });
        },
      }),
      time,
      toggle({ label: 'Every year', hint: 'For birthdays and anniversaries: moves to next year once the day has passed.', checked: p.yearly, onChange: (v) => ctx.update({ yearly: v }) }));
  },
};
