# Stocks

A personal US stock portfolio tracker: add a ticker, share count and buy
price; see value, gain and today's change with live prices from
[Finnhub](https://finnhub.io) (bring your own free API key, stored only in
your browser). A value history chart (one point saved per trading day
while the app is open) and an allocation donut show how it's doing and how
it's split. A watchlist follows tickers you don't own. Everything stays on
your device, and the app reminds you to download a backup (Settings → Data).

Built on [widget-baseline](https://github.com/RodrigoSDU/widget-baseline);
the baseline's own documentation follows.

---

# widget-baseline

A mobile-first starting point for small personal apps: a header, an endless vertical canvas, and a grid of widgets you can add, drag, resize and configure.

Plain JavaScript (ES modules), no dependencies, no build step. Data lives in `localStorage`. It's hosted on GitHub Pages.

Clone it and build a specific app on top (finance, to-do, habits…) by writing widgets.

## Run it locally

ES modules don't load from `file://`, so serve the folder:

```sh
python -m http.server 8000        # or: npm run serve
# open http://localhost:8000
```

`package.json` has no dependencies. It only tells Node the files are ES modules and names these commands.

**Tests**
- Unit tests (grid math, storage, backups): `npm test`, or open <http://localhost:8000/tests/>.
- Smoke test (drives the real app with simulated touches): open <http://localhost:8000/tests/smoke.html>. It uses its own `zz-test-` storage, so it's safe to run on the live site too.
- GitHub Actions runs both on every push (`.github/workflows/test.yml`).

**Editor help:** `jsconfig.json` turns on VS Code's type-checking, using the JSDoc types in `core/types.js`. Add `/** @type {import('../../core/types.js').WidgetDef} */` above a widget's `export default` to get autocomplete for the widget contract and `ctx`.

## Using the app

| Action | Phone | Desktop |
| --- | --- | --- |
| Add a widget | **+** in the header. It goes near the spot you last tapped, if that's still on screen | same, or **A** |
| Rearrange | Long-press a widget, which enters **edit mode** and picks it up | Edit button (**E**), then drag, or arrow keys |
| Resize | In edit mode, drag the corner handle (resizable widgets only) | same, or Shift + arrow keys |
| Widget options (settings, duplicate, lock) | In edit mode, tap the widget or its ⚙/⋯ badge | same, Enter, or right-click a widget in any mode |
| Duplicate / lock | From the widget's options | same, or **D** / **L** on a focused widget |
| Delete | In edit mode, the red × | same, or Delete |
| Tidy up (close the gaps) | In edit mode, the ⤒ button in the header | same, or **T** |
| Leave edit mode | **Done**, or tap empty space | same, Esc or **E** |
| Theme, columns (2–10), row height, wiggle, export/import | Settings | same, **G** toggles the grid |
| Storage use, protection, install | Settings → Storage | same |

The layout is locked outside edit mode, so widgets can be used without moving them by accident. Dropping a widget onto another one pushes the **lower** widget down. Widgets never float up on their own, so gaps you leave stay where they are until you press **Tidy up**.

A **locked** widget can't be moved, resized or deleted; other widgets flow around it. Edit mode gives one short nudge when it starts. The classic continuous wiggle is a setting.

Accessibility: while a sheet is open, the page behind it is inert and Tab stays inside the sheet. Moves, resizes, duplicates and edit mode are announced to screen readers, and focused widgets describe their keyboard controls.

## Project layout

```
index.html          app shell + Content-Security-Policy (+ app-id meta, iOS title)
app.config.js       ← the file clones edit: id, name, grid, widgets, settings, setup()
manifest.webmanifest  name/icons for "Add to Home Screen"
icons/              PNG app icons (iOS needs PNG)
core/               the engine (don't edit in clones)
  boot.js           tiny pre-paint script: applies the saved theme (no colour flash)
  main.js           startup order
  types.js          JSDoc types for the editor (WidgetDef, WidgetCtx, AppConfig…)
  install.js        Home Screen install prompt + persistent-storage request
  actions.js        widget options sheet, right-click menu, duplicate, lock, tidy up
  time.js           shared clock-aligned timers (every 'minute'…), paused while hidden
  data.js           collections: ordered lists of records shared across widgets
  net.js            getJSON with cache, timeout, retries and CSP check
  storage.js        prefixed + versioned localStorage, migrations
  store.js          tiny state containers (get / set / subscribe), debounced saving
  state.js          layout, prefs and ui stores
  grid.js           pure grid math: collisions, push-down, free spots, reflow
  layout.js         layout actions (add, remove, move, update props, columns)
  registry.js       widget types + the widget contract
  canvas.js         renders widgets, grid overlay, infinite height, widget ctx
  interact.js       edit mode, long-press, drag, resize, auto-scroll, keyboard
  header.js picker.js settings.js theme.js backup.js api.js
  backup-reminder.js backup-schedule.js   the optional "time to back up" banner
  ui/               h() DOM builder, icons, sheet, confirm, toast, form, charts, menu, announce
styles/             tokens.css (colours, radii…) + component styles
widgets/            sample widgets: note, counter (one or several on a tile), clock (any time zone), heading (full width), checklist (shared collections), stat (number + trend, app data sources), progress (ring toward a daily/weekly goal), countdown (days until a date, yearly), timer (countdown timer / stopwatch / Pomodoro), link (http/https only), calendar (month view, marks, app events), and _template/ (copy it to start a new one)
app/                your app's own code (empty in the baseline, apart from test stubs)
tests/              unit tests (browser + Node) and the end-to-end smoke test
.github/workflows/  CI: runs the tests on every push
```

## Starting a new app from the baseline

Clone the baseline instead of using GitHub's "template" feature. A clone keeps the shared history, so you can still pull in baseline fixes later.

```sh
git clone https://github.com/<you>/widget-baseline.git finance
cd finance
git remote rename origin upstream          # the baseline
# create an empty "finance" repo on GitHub, then:
git remote add origin https://github.com/<you>/finance.git
git push -u origin main
```

Then:

1. **Change `id` in `app.config.js`.** All your Pages apps (`<you>.github.io/*`) share **one** localStorage. The `id` prefixes every key, so two apps with the same id overwrite each other's data.
2. **Change the same id in `index.html`** (`<meta name="app-id">`). The app refuses to start if the two differ. Set `apple-mobile-web-app-title` there too.
3. Set `name` and `short_name` in `manifest.webmanifest`, and replace `icons/` and `icon.svg` if you want your own icon.
4. Set `name` and `version` in `app.config.js`, and adjust `grid` if you like.
5. Write your widgets in `app/` (see below) and list them in `widgets`. To drop a sample from the picker, keep it registered as `{ ...counter, hidden: true }`: the smoke test uses the samples. Put your own tests in `app/tests/` (`index.js` for unit tests, `smoke.js` for end-to-end checks); both runners pick them up.
6. Turn on GitHub Pages: repo **Settings → Pages → Deploy from branch → main / root**.

To pull in later baseline improvements:

```sh
git fetch upstream
git merge upstream/main
```

Merges stay clean if you **only edit `app.config.js`, `app/`, and the clone-specific bits of `index.html`, `manifest.webmanifest` and `icons/`**. To restyle, override the tokens from `styles/tokens.css` in your own CSS (for example `app/app.css`, loaded with `api.ui.loadCSS`) instead of editing `styles/`.

## Writing a widget

A widget type is one module. To start one, **copy `widgets/_template/`**: it's a small working widget (a tap counter with a history) that uses every part of the contract, with the optional parts marked so you can delete what you don't need. Its header lists the copy-and-rename steps. `widgets/note/note.js` is a second, real-world reference.

```js
// app/widgets/price/price.js
import { h, loadCSS } from '../../../core/ui/dom.js';
import { field } from '../../../core/ui/form.js';
loadCSS(new URL('./price.css', import.meta.url));

export default {
  type: 'price',                 // saved in the layout, so never rename it
  name: 'Price',
  description: 'Live price for one ticker',
  icon: 'hash',                  // a name from core/ui/icons.js (or registerIcon your own)
  size: { w: 2, h: 1, minW: 1, maxW: 4, minH: 1, maxH: 2 },
  resizable: true,
  defaults: () => ({ ticker: 'AAPL' }),

  mount(el, ctx) {
    const label = h('div', null, ctx.props.ticker);
    el.append(label);
    return {
      update(props) { label.textContent = props.ticker; },  // props changed
      resize({ w, h }) {},                                   // optional
      destroy() {},                                          // clear timers, listeners
    };
  },

  settings(ctx) {                // optional: content of its settings sheet
    return field({ label: 'Ticker', value: ctx.props.ticker,
      onChange: (v) => ctx.update({ ticker: v.toUpperCase() }) });
  },
};
```

What a widget gets in `ctx`:

| | |
| --- | --- |
| `ctx.props` | its saved settings/state (small, JSON) |
| `ctx.update(patch)` | merge and save props. `update()` runs again; if you return no `update`, the widget is re-mounted |
| `ctx.update(patch, { silent: true })` | save without re-rendering this view (use while the user is typing) |
| `ctx.every('minute', fn)` | clock-aligned timer (`'second'`, `'minute'`, `'hour'` or ms). Paused while off screen or the app is hidden, runs once on return, stopped for you |
| `ctx.onDestroy(fn)` | cleanup for listeners and subscriptions |
| `ctx.expand()` | open the widget's full-screen view (see below) |
| `ctx.storage` | storage for this widget only, for bigger data; deleted with the widget |
| `ctx.shared` | storage shared by all widgets of this type (caches, history) |
| `ctx.size`, `ctx.editMode`, `ctx.visible`, `ctx.view`, `ctx.id` | read-only info |

Optional hooks `mount()` can return, besides `update`, `resize` and `destroy`:

- `visible()` / `hidden()`: the widget scrolled into or out of view, or the app was shown or hidden.
- `refresh()`: reload remote data (may be async; throw to report a failure). If any widget has one, the header shows a refresh button, and every `refresh()` also runs when the app comes back after `refreshOnResume` minutes (default 5).

More options on the widget type:

- `fullWidth: true`: always spans every column (section headings, banners); only its height can be resized.
- `expanded(el, ctx)`: a full-screen view for detail and editing, opened with `ctx.expand()`. It gets its own `ctx` (with `ctx.close()`) and can return `{ update, destroy }`. Saving from either view updates the other. The note widget shows how.

Long-press works anywhere on a widget, including on text fields that aren't focused. A focused field (the user is typing) keeps its normal text-selection long-press. To stop an element from ever starting a long-press, such as a slider or a canvas you draw on, add `data-no-drag` to it.

Style only what's inside your widget. `.widget-body` is a CSS size container, so `@container widget (min-width: 200px) { … }` adapts to the widget's size.

### Charts

`core/ui/charts.js` (also `api.ui.charts`) draws small SVG charts that fill their container and redraw when it resizes:

```js
import { sparkline, bars, donut, ring, formatNumber } from '../../../core/ui/charts.js';

const trend = sparkline({ values: [3, 5, 4, 8], labels: ['Mon', 'Tue', 'Wed', 'Thu'] });
el.append(trend.el);
ctx.onDestroy(trend.destroy);
trend.update({ values: next });                      // new data

bars({ data: [{ label: 'W1', value: 4 }, …], highlightLast: true });
donut({ segments: [{ label: 'Rent', value: 1200 }, …], centerValue: '$2.1K', centerLabel: 'this month' });
ring({ value: 6800, max: 10000, caption: 'of 10k steps' });
formatNumber(12480.5, { style: 'currency' });       // compact | currency | percent | plain
```

Series colours are the `--chart-1` to `--chart-8` tokens, used in a fixed order (checked for colour-blind readers in both themes). A donut with more than 8 parts folds the smallest into "Other". Every chart has tap/hover tooltips and a hidden data table for screen readers. Keep the segment order stable so a category keeps its colour.

### Rules that keep it secure

- Build UI with `h()` or `textContent`, never `innerHTML` with data. `h()` refuses `innerHTML` outright, and the page's Trusted Types policy makes the browser block any HTML string written into the page.
- Calling an external API? Add its origin to `connect-src` in the CSP `<meta>` in `index.html`.
- API keys go in `app.config.js → settings` with `type: 'secret'`. They stay on the device and are **never exported**. Read them with `api.getAppSetting(key)`.

## App-level hooks (`app.config.js`)

- `settings`: extra rows in Settings → App (`toggle`, `text`, `number`, `secret`).
- `headerButtons`: extra icon buttons: `{ id, icon, title, onClick(api) }`.
- `defaultLayout`: widgets created on the very first launch, e.g. `[{ type: 'note', x: 0, y: 0, w: 4, h: 2, props: { title: 'Welcome' } }]`. Leave out `x`/`y` to stack them.
- `refreshOnResume`: minutes away before widgets with `refresh()` reload on return (0 = never).
- `backupReminder`: `{ days, firstDays, hasData }`. Shows a banner (Back up / Later) and a dot on Settings when the last backup is `days` old, or `firstDays` after data first appeared if there's never been one. Off by default (`days: 0`); turn it on if your app holds data people can't re-create.
- `setup(api)`: runs once before the first render. `api` exposes:
  - `api.state`, `api.storage` (app storage), `api.widgets` (`add`, `remove`, `update`, `place`, `duplicate`, `lock`, `tidy`, `register`, `expand`, `refreshAll`)
  - `api.header.setSubtitle('3 due today')` and `api.header.setBadge('settings', 2)` (`true` for a dot, 0 to clear)
  - `api.data.collection(name)`: see below
  - `api.net.getJSON(url, options)`: see below
  - `api.every('minute', fn)`: shared, clock-aligned timer
  - `api.backup.export()`, `api.backup.last()` (ms, 0 = never), `api.backup.checkReminder()`
  - the UI kit: `api.ui.h`, `openSheet`, `confirm`, `toast`, `form`, `icon`, `charts`, `menu` (popup menu), `announce` (screen-reader message)

### Collections (`core/data.js`)

For records that several widgets share (tasks, transactions, workouts), instead of putting them in one widget's props:

```js
const tasks = api.data.collection('tasks');          // same object everywhere
const t = tasks.add({ title: 'Buy milk', done: false });
tasks.update(t.id, { done: true });                  // or update(id, (cur) => patch)
tasks.filter((x) => !x.done);  tasks.move(t.id, 0);  tasks.remove(t.id);
const stop = tasks.subscribe((items) => render(items));   // call stop() in destroy
```

Saved under `<id>:data/<name>`, included in export and import. Items are frozen: change them only through the collection. Pass `{ version, migrations }` if the item shape changes later.

To put app data on the mini calendar (due dates, workouts), use `registerCalendarSource()` from `widgets/calendar/calendar.js`: see `calendar-data.js`.

To show an app value (a balance, a total) in a stat tile, register it with `registerStatSource()` from `widgets/stat/stat.js` in `setup()`: see that file's header.

`widgets/checklist/` is a worked example: lists and items live in collections, the widget's props only say which list it shows, and several widgets can show the same list.

### Fetching data (`core/net.js`)

```js
const { data, fromCache, stale, error } = await api.net.getJSON('https://api.example.com/rates', {
  cacheFor: 10 * 60_000,     // reuse a result for 10 minutes
  persist: true,             // keep the cache across reloads (shows old data offline)
});
```

Requests time out (10 s), retry network errors, 429s and 5xx responses twice with backoff, send no cookies or referrer, and share one in-flight request between widgets. When a request fails but an older copy exists, you get that copy with `stale: true` and the `error`. Otherwise it throws a `NetError` whose `kind` is `blocked` (host missing from the CSP), `offline`, `network`, `timeout`, `http` or `parse`. Add the API's origin to `connect-src` in `index.html` first. The cache isn't exported.

## Data and storage

- Keys look like `<id>:layout`, `<id>:prefs`, `<id>:w/<widgetId>/…`, `<id>:t/<type>/…`, `<id>:app/…`, `<id>:data/<collection>` `<id>:net/…` (fetch cache, not exported) and `<id>:meta/…` (this device's backup-reminder times, not exported).
- Each value is saved as `{ v: version, data }`. If you change a saved shape, bump the version and add a migration (see `core/state.js`).
- **Export** downloads every key for this app (secrets left out). **Import** checks the file, asks for confirmation, replaces the app's data and keeps this device's secrets. **Reset** deletes only this app's keys.
- Nothing syncs between devices. Use export and import to move data.
- Settings → Data shows when this device last made a backup. Importing a backup counts as one (its date).
- The saved layout is checked on every load: broken items are dropped, positions are fitted to the grid and to each widget type's current size limits, and overlaps are removed.
- All apps on `<you>.github.io` share one quota of about 5 MB. Settings → Storage shows this app's share and the total.

### Keeping data on iPhone

Safari deletes a site's localStorage after 7 days of Safari use without a visit. **Add the app to the Home Screen** (Share → Add to Home Screen): the installed app keeps its data as long as you keep opening it. The installed app has **separate storage from Safari**, so Export in Safari and Import in the installed app to move existing data. The app also asks the browser for persistent storage (Settings → Storage shows whether it was granted). There's no service worker, so the app needs a connection to open.
