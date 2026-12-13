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
import clock from './widgets/clock/clock.js';
import heading from './widgets/heading/heading.js';
import checklist from './widgets/checklist/checklist.js';
import stat from './widgets/stat/stat.js';
import progress from './widgets/progress/progress.js';
import link from './widgets/link/link.js';
import calendar from './widgets/calendar/calendar.js';
// Samples not offered in this app: registered but hidden (the baseline smoke test uses them)
import counter from './widgets/counter/counter.js';
import countdown from './widgets/countdown/countdown.js';
import timer from './widgets/timer/timer.js';
import template from './widgets/_template/template.js';
import holdings from './app/widgets/holdings/holdings.js';
import portfolio from './app/widgets/portfolio/portfolio.js';
import historyWidget from './app/widgets/history/history.js';
import allocation from './app/widgets/allocation/allocation.js';
import watchlistWidget from './app/widgets/watchlist/watchlist.js';
import { lots } from './app/lib/store.js';
import { watchlist } from './app/lib/watchlist.js';
import { registerPortfolioSources } from './app/lib/sources.js';
import * as live from './app/lib/live.js';
import { startHistory, history } from './app/lib/history-log.js';
import { startPrices, refreshPrices, KEY_SETTING } from './app/lib/prices.js';

/** @type {import('./core/types.js').AppConfig} */
export default {
  /** Storage prefix. MUST be unique per app on the same origin (see above). */
  id: 'stock-tracker',

  /** Shown in the header and the browser tab. */
  name: 'Stocks',

  /** Shown in Settings → About. Bump it when you ship. */
  version: '0.3.0',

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
  widgets: [
    portfolio, holdings, historyWidget, allocation, watchlistWidget, stat, progress, heading, note, clock, link, checklist, calendar,
    ...[counter, countdown, timer, template].map((w) => ({ ...w, hidden: true })),
  ],

  /**
   * Widgets created on the very first launch (an empty layout afterwards stays empty).
   * { type, x?, y?, w?, h?, props? }: omit x/y to stack them top to bottom.
   */
  defaultLayout: [
    { type: 'portfolio', x: 0, y: 0, w: 4, h: 1 },
    { type: 'holdings', x: 0, y: 1, w: 4, h: 3 },
    { type: 'history', x: 0, y: 4, w: 4, h: 2 },
    { type: 'allocation', x: 0, y: 6, w: 2, h: 2 },
    { type: 'watchlist', x: 2, y: 6, w: 2, h: 2 },
    { type: 'clock', x: 0, y: 8, w: 2, h: 1, props: { title: 'New York', tz: 'America/New_York' } },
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
  // Holdings are typed in by hand and can't be re-created: remind after
  // 2 days with stocks and no backup, then monthly.
  backupReminder: { days: 30, firstDays: 2, hasData: () => lots.size > 0 },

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
    { key: KEY_SETTING, label: 'Finnhub API key', type: 'secret', default: '', hint: 'For live prices: get a free key at finnhub.io. Stored on this device only; sent only to finnhub.io.' },
  ],

  /**
   * Called once after the app has started. Use it to wire app-specific code
   * (e.g. import and call something from app/).
   * @param {import('./core/api.js').Api} api
   */
  setup(api) {
    api.ui.loadCSS(new URL('./app/app.css', import.meta.url));
    registerPortfolioSources();      // portfolio numbers for stat tiles
    startPrices();                   // live prices, once a Finnhub key is set
    startHistory();                  // one value snapshot a day, for the history chart
    lots.subscribe(() => api.backup.checkReminder());   // the first stock starts the backup clock
    /** @type {any} */ (api).portfolio = { ...live, refreshPrices, history, watchlist, lots };   // for tests and the console
  },
};
