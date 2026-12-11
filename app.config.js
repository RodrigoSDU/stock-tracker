/*
 * ─────────────────────────────────────────────────────────────────────────────
 *  APP CONFIG: the one file a cloned app is expected to edit.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 *  ⚠️  CLONING THIS APP? CHANGE `id` BEFORE ANYTHING ELSE.
 *
 *  Every GitHub Pages site under <user>.github.io shares ONE localStorage,
 *  because the browser treats them as the same origin:
 *
 *      https://<user>.github.io/finance/   ┐
 *      https://<user>.github.io/todo/      ├─ same origin → same localStorage
 *      https://<user>.github.io/baseline/  ┘
 *
 *  All storage keys are prefixed with `id` (e.g. "finance:layout"), so this
 *  is the only thing keeping apps from reading and overwriting each other's
 *  data. Two apps with the same `id` WILL clobber each other.
 *  Use lowercase letters, digits, "-" or "_" only.
 *
 *  When you change `id`, also change in index.html:
 *    • <meta name="app-id">: must equal `id` (the app refuses to start otherwise)
 *    • <meta name="apple-mobile-web-app-title">: the iOS Home Screen label
 *  …and `name` / `short_name` in manifest.webmanifest (and the icons/ if you like).
 *
 *  Other rules for clones (so you can keep merging baseline updates):
 *    • Don't edit files in core/ or styles/. Add your own code in app/.
 *    • Register your own widgets in `widgets` below.
 *    • Don't want a sample widget in the picker? Keep it registered but hidden,
 *      `{ ...counter, hidden: true }`, so the smoke test (which uses the
 *      samples) still runs. Old layouts that used it keep working too.
 *    • Your own tests go in app/tests/ (unit tests: index.js; smoke: smoke.js).
 */

import note from './widgets/note/note.js';
import counter from './widgets/counter/counter.js';
import clock from './widgets/clock/clock.js';
import heading from './widgets/heading/heading.js';
import checklist from './widgets/checklist/checklist.js';
import stat from './widgets/stat/stat.js';
import progress from './widgets/progress/progress.js';
import countdown from './widgets/countdown/countdown.js';
import timer from './widgets/timer/timer.js';
import link from './widgets/link/link.js';
import calendar from './widgets/calendar/calendar.js';
import template from './widgets/_template/template.js'; // copy this one to start a new widget type

/** @type {import('./core/types.js').AppConfig} */
export default {
  /** Storage prefix. MUST be unique per app on the same origin (see above). */
  id: 'baseline',

  /** Shown in the header and the browser tab. */
  name: 'Baseline',

  /** Shown in Settings → About. Bump it when you ship. */
  version: '0.1.0',

  grid: {
    /** Default column count; the user can change it in Settings. */
    columns: 4,
    /** Default on a first launch on a wide screen (≥ 1000px); null = same as `columns`. */
    wideColumns: 6,
    minColumns: 2,
    maxColumns: 10,
    /** Space between cells, in px. Also used as the canvas edge padding. */
    gap: 10,
    /** Default row height in px; null makes cells square. The user can change it in Settings. */
    rowHeight: null,
    /** On wide screens the canvas stops growing here and is centred, in px. */
    maxWidth: 760,
  },

  /** Widget types available in the "Add widget" picker. */
  widgets: [note, counter, clock, heading, checklist, stat, progress, countdown, timer, link, calendar, template],

  /**
   * Widgets created on the very first launch (an empty layout afterwards stays empty).
   * { type, x?, y?, w?, h?, props? }: omit x/y to stack them top to bottom.
   */
  defaultLayout: [
    { type: 'note', x: 0, y: 0, w: 4, h: 2, props: { title: 'Welcome', text: 'Long-press a widget to move it.\nThe pencil button edits the layout; + adds widgets.' } },
    { type: 'clock', x: 0, y: 2, w: 2, h: 1 },
    { type: 'counter', x: 2, y: 2, props: { label: 'Coffee' } },
    { type: 'counter', x: 3, y: 2, props: { label: 'Water' } },
  ],

  /** Minutes away after which widgets with a refresh() hook reload on return (0 = never). */
  refreshOnResume: 5,

  /**
   * Backup reminder: a banner (Back up / Later) when the last backup is
   * `days` old, or `firstDays` after data first appeared if there's never
   * been one. hasData() says whether there's anything worth saving
   * (default: any widget on the canvas). days: 0 turns it off.
   * Browsers can clear a site's storage (Safari: after 7 days without a
   * visit), so apps that hold data people can't re-create should turn it on.
   */
  backupReminder: { days: 0, firstDays: 3 },

  /**
   * Extra header buttons, placed before the built-in ones.
   * { id, icon, title, onClick(api) }: `icon` is a name from core/ui/icons.js.
   */
  headerButtons: [],

  /**
   * App-level settings shown in Settings → App.
   * type: 'toggle' | 'text' | 'number' | 'secret'
   * Values marked `secret: true` (or type 'secret') are NEVER included in exports.
   * Read them with api.getAppSetting(key).
   */
  settings: [
    // { key: 'apiKey', label: 'API key', type: 'secret', default: '', hint: 'Stored on this device only.' },
  ],

  /**
   * Called once after the app has started. Use it to wire app-specific code
   * (e.g. import and call something from app/).
   * @param {import('./core/api.js').Api} api
   */
  setup(api) {},
};
