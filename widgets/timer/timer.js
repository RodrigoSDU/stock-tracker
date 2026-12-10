/*
 * Timer: sample widget. A countdown timer (tea), a stopwatch, or Pomodoro
 * (focus and break rounds, see timer-data.js). The state is timestamps (see timer-data.js), so it keeps time
 * while the app is closed: come back and it shows the right time, or Done.
 *
 * Shows two kinds of timing:
 *   ctx.every('second')  redraws the display, only while running and on screen
 *   setTimeout           the "done" alert, which must fire even if the widget
 *                        is scrolled away (cleared on pause and on removal)
 * Without a service worker there's no alert while the app is closed.
 */

import { h, loadCSS, haptic } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field, toggle, segmented, stepper, button } from '../../core/ui/form.js';
import { toast } from '../../core/ui/toast.js';
import {
  elapsedMs, remainingMs, isRunning, isDone, countsDown, durationSec, start, pause, reset, finish, addTime, clock, spoken,
  advance, skip, restartCycle, phaseName,
} from './timer-data.js';

loadCSS(new URL('./timer.css', import.meta.url));

/* ── Sound: a short beep made with Web Audio (no files to load) ───────── */

/** @type {AudioContext | null} */
let audio = null;
/** Browsers only allow sound after a tap: call this from the Start button. */
function unlockAudio() {
  try { audio ||= new AudioContext(); audio.resume(); } catch { /* no audio */ }
}
function beep() {
  if (!audio) return;
  try {
    const t = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = 880;
      osc.connect(gain).connect(audio.destination);
      const s = t + i * 0.28;
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.exponentialRampToValueAtTime(0.25, s + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.2);
      osc.start(s); osc.stop(s + 0.22);
    }
  } catch { /* ignore */ }
}

const PRESETS = [1, 3, 5, 10, 25];   // minutes

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'timer',
  name: 'Timer',
  description: 'A countdown timer, a stopwatch, or Pomodoro focus rounds.',
  icon: 'timer',
  size: { w: 2, h: 1, minW: 1, minH: 1, maxW: 4, maxH: 3 },
  resizable: true,
  defaults: () => ({
    label: 'Tea',
    mode: 'timer',      // timer | stopwatch | pomodoro
    duration: 300,      // seconds (timer mode)
    elapsed: 0,         // ms counted before the current run
    startedAt: 0,       // epoch ms of the current run, 0 = paused
    sound: true,
    // Pomodoro
    phase: 'focus',     // focus | short | long
    round: 1,           // focus round within the cycle
    focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4,
    autoNext: false,    // start the next phase by itself
  }),

  mount(el, ctx) {
    const label = h('div', { class: 'tm-label' });
    const time = h('button', { class: 'tm-time', type: 'button', onClick: () => toggleRun() });
    const bar = h('div', { class: 'tm-bar', 'aria-hidden': 'true' }, h('div', { class: 'tm-bar-fill' }));
    const playIcon = h('span', { class: 'tm-icon' });
    const play = h('button', { class: 'tm-btn tm-play', type: 'button', onClick: () => toggleRun() }, playIcon);
    const resetBtn = h('button', {
      class: 'tm-btn', type: 'button', 'aria-label': 'Reset', title: 'Reset',
      onClick: () => ctx.update(ctx.props.mode === 'pomodoro' && !isRunning(ctx.props) && !elapsedMs(ctx.props) ? restartCycle() : reset()),
    }, icon('reset', { size: 16 }));
    const plus = h('button', {
      class: 'tm-btn tm-plus', type: 'button', 'aria-label': 'Add 1 minute', title: 'Add 1 minute',
      onClick: () => ctx.update(addTime(ctx.props, 60)),
    }, '+1');
    const skipBtn = h('button', {
      class: 'tm-btn tm-plus tm-skip', type: 'button', 'aria-label': 'Skip to the next phase', title: 'Skip',
      onClick: () => ctx.update(skip(ctx.props)),
    }, icon('skip', { size: 16 }));
    const root = h('div', { class: 'tm' },
      h('div', { class: 'tm-main' }, label, time, bar),
      h('div', { class: 'tm-controls' }, play, plus, skipBtn, resetBtn));
    el.append(root);

    const toggleRun = () => {
      const p = ctx.props;
      unlockAudio();
      if (isRunning(p)) ctx.update(pause(p));
      else if (isDone(p) && p.mode === 'pomodoro') ctx.update({ ...advance(p), startedAt: Date.now() });
      else if (isDone(p)) ctx.update({ ...reset(), ...start(p) });   // run it again
      else ctx.update(start(p));
    };

    // The "done" alert: its own timeout, so it fires even while off screen.
    let alarm = 0;
    const armAlarm = () => {
      clearTimeout(alarm);
      const p = ctx.props;
      if (!countsDown(p) || !isRunning(p)) return;
      alarm = setTimeout(() => {
        const q = ctx.props;
        if (!isDone(q)) { armAlarm(); return; }
        if (q.mode === 'pomodoro') {
          const next = advance(q);
          ctx.update(next);
          toast(q.phase === 'focus' ? `Focus done: time for a ${next.phase === 'long' ? 'long ' : ''}break` : 'Break over: back to focus');
        } else {
          ctx.update(finish(q));
          toast(`${q.label || 'Timer'} is done`);
        }
        if (q.sound) beep();
        haptic(400);
      }, remainingMs(p) + 30);
    };
    ctx.onDestroy(() => clearTimeout(alarm));

    // Redraw every second only while running.
    let stopTick = () => {};
    let ticking = false;

    const render = () => {
      const p = ctx.props;
      const running = isRunning(p);
      const timerMode = countsDown(p);
      const pomodoro = p.mode === 'pomodoro';
      const done = isDone(p);
      const ms = timerMode ? remainingMs(p) : elapsedMs(p);
      const name = pomodoro ? [p.label, phaseName(p)].filter(Boolean).join(' · ') : p.label;
      label.textContent = name;
      label.hidden = !name;
      time.textContent = clock(ms, timerMode);
      const frac = timerMode ? 1 - ms / (durationSec(p) * 1000) : 0;
      root.classList.toggle('is-break', pomodoro && p.phase !== 'focus');
      /** @type {HTMLElement} */ (bar.firstChild).style.width = `${Math.min(100, frac * 100)}%`;
      bar.hidden = !timerMode;
      root.classList.toggle('is-running', running);
      root.classList.toggle('is-done', done);
      root.classList.toggle('is-paused', !running && elapsedMs(p) > 0 && !done);
      const action = running ? 'Pause' : done ? 'Start again' : elapsedMs(p) > 0 ? 'Resume' : 'Start';
      playIcon.replaceChildren(icon(running ? 'pause' : 'play', { size: 18 }));
      play.setAttribute('aria-label', action);
      play.title = action;
      plus.hidden = p.mode !== 'timer';
      skipBtn.hidden = !pomodoro;
      resetBtn.disabled = !running && elapsedMs(p) === 0 && !(pomodoro && (p.phase !== 'focus' || p.round > 1));
      resetBtn.setAttribute('aria-label', pomodoro && !running && !elapsedMs(p) ? 'Restart from focus 1' : 'Reset');
      const state = done ? 'done' : running ? 'running' : elapsedMs(p) > 0 ? 'paused' : 'ready';
      time.setAttribute('aria-label', `${name || 'Timer'}: ${timerMode ? `${spoken(Math.ceil(ms / 1000))} left` : spoken(Math.floor(ms / 1000))}, ${state}. ${action}.`);

      if (running !== ticking) {
        ticking = running;
        stopTick();
        stopTick = running ? ctx.every('second', render) : () => {};
      }
    };

    // Ran out while the app was closed: settle quietly (deferred: we're in mount).
    if (countsDown(ctx.props) && isRunning(ctx.props) && isDone(ctx.props)) {
      queueMicrotask(() => ctx.update(ctx.props.mode === 'pomodoro' ? advance(ctx.props) : finish(ctx.props)));
    }
    render();
    armAlarm();
    return { update: () => { render(); armAlarm(); } };
  },

  settings(ctx) {
    const p = ctx.props;
    const setDuration = (sec) => ctx.update({ duration: Math.max(1, Math.round(sec)), ...reset() });
    const mins = field({
      label: 'Minutes', type: 'number', value: String(Math.floor(p.duration / 60)), attrs: { min: 0, max: 999, inputMode: 'numeric' },
      onChange: (v) => setDuration((Number(v) || 0) * 60 + (ctx.props.duration % 60)),
    });
    const secs = field({
      label: 'Seconds', type: 'number', value: String(p.duration % 60), attrs: { min: 0, max: 59, inputMode: 'numeric' },
      onChange: (v) => setDuration(Math.floor(ctx.props.duration / 60) * 60 + Math.min(59, Number(v) || 0)),
    });
    const timerOnly = h('div', null,
      h('div', { class: 'tm-duration' }, mins, secs),
      h('div', { class: 'button-row tm-presets' }, PRESETS.map((m) => button({
        label: `${m} min`, onClick: () => {
          setDuration(m * 60);
          /** @type {HTMLInputElement} */ (mins.querySelector('input')).value = String(m);
          /** @type {HTMLInputElement} */ (secs.querySelector('input')).value = '0';
        },
      }))),
      toggle({ label: 'Beep when done', hint: 'Only while the app is open.', checked: p.sound, onChange: (v) => ctx.update({ sound: v }) }));
    timerOnly.hidden = p.mode !== 'timer';

    // Pomodoro: phase lengths apply from the next phase (or now, if this one hasn't started).
    const setPomo = (patch) => ctx.update(patch);
    const pomoOnly = h('div', null,
      stepper({ label: 'Focus (min)', value: p.focusMin, min: 1, max: 180, onChange: (v) => setPomo({ focusMin: v }) }),
      stepper({ label: 'Short break (min)', value: p.shortMin, min: 1, max: 60, onChange: (v) => setPomo({ shortMin: v }) }),
      stepper({ label: 'Long break (min)', value: p.longMin, min: 1, max: 120, onChange: (v) => setPomo({ longMin: v }) }),
      stepper({ label: 'Long break after', hint: 'Focus rounds per cycle.', value: p.longEvery, min: 1, max: 12, onChange: (v) => setPomo({ longEvery: v, round: Math.min(ctx.props.round, v) }) }),
      toggle({ label: 'Start the next phase by itself', hint: 'Off: it waits for you to tap play.', checked: p.autoNext, onChange: (v) => ctx.update({ autoNext: v }) }),
      toggle({ label: 'Beep between phases', hint: 'Only while the app is open.', checked: p.sound, onChange: (v) => ctx.update({ sound: v }) }));
    pomoOnly.hidden = p.mode !== 'pomodoro';

    const labelField = field({ label: 'Label', value: p.label, placeholder: 'Optional', onInput: (v) => ctx.update({ label: v.trim() }) });
    const labelInput = /** @type {HTMLInputElement} */ (labelField.querySelector('input'));
    return h('div', null,
      labelField,
      segmented({
        label: 'Mode', value: p.mode,
        options: [{ value: 'timer', label: 'Timer' }, { value: 'stopwatch', label: 'Stopwatch' }, { value: 'pomodoro', label: 'Pomodoro' }],
        onChange: (v) => {
          // The default "Tea" label means little on focus rounds
          ctx.update({ mode: v, ...restartCycle(), ...(v === 'pomodoro' && ctx.props.label === 'Tea' ? { label: '' } : {}) });
          if (v === 'pomodoro' && !ctx.props.label) labelInput.value = '';
          timerOnly.hidden = v !== 'timer';
          pomoOnly.hidden = v !== 'pomodoro';
        },
      }),
      timerOnly, pomoOnly);
  },
};
