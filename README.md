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
| Add a widget | **+** in the header | same |
| Rearrange | Long-press a widget, which enters **edit mode** and picks it up | Edit button, then drag |
| Resize | In edit mode, drag the corner handle (resizable widgets only) | same, or Shift + arrow keys |
| Widget settings | In edit mode, tap the widget or its ⚙ badge | same, or Enter |
| Delete | In edit mode, the red × | same, or Delete |
| Leave edit mode | **Done**, or tap empty space | same, or Esc |
| Show grid, theme, columns (2–10), export/import | Header buttons and Settings | same |
| Storage use, protection, install | Settings → Storage | same |

The layout is locked outside edit mode, so widgets can be used without moving them by accident. Dropping a widget onto another one pushes the **lower** widget down. Widgets never float up on their own, so gaps you leave stay where they are.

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
  storage.js        prefixed + versioned localStorage, migrations
  store.js          tiny state containers (get / set / subscribe), debounced saving
  state.js          layout, prefs and ui stores
  grid.js           pure grid math: collisions, push-down, free spots, reflow
  layout.js         layout actions (add, remove, move, update props, columns)
  registry.js       widget types + the widget contract
  canvas.js         renders widgets, grid overlay, infinite height, widget ctx
  interact.js       edit mode, long-press, drag, resize, auto-scroll, keyboard
  header.js picker.js settings.js theme.js backup.js api.js
  ui/               h() DOM builder, icons, sheet, confirm, toast, form controls
styles/             tokens.css (colours, radii…) + component styles
widgets/            sample widgets: note, counter, clock
app/                your app's own code (empty in the baseline)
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
5. Write your widgets in `app/` (see below) and list them in `widgets`. Remove the samples you don't want.
6. Turn on GitHub Pages: repo **Settings → Pages → Deploy from branch → main / root**.

To pull in later baseline improvements:

```sh
git fetch upstream
git merge upstream/main
```

Merges stay clean if you **only edit `app.config.js`, `app/`, and the clone-specific bits of `index.html`, `manifest.webmanifest` and `icons/`**. To restyle, override the tokens from `styles/tokens.css` in your own CSS (for example `app/app.css`, loaded with `api.ui.loadCSS`) instead of editing `styles/`.

## Writing a widget

A widget type is one module. `widgets/note/note.js` is the full reference.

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
| `ctx.update(patch, { silent: true })` | save without re-rendering (use while the user is typing) |
| `ctx.storage` | storage for this widget only, for bigger data; deleted with the widget |
| `ctx.shared` | storage shared by all widgets of this type (caches, history) |
| `ctx.size`, `ctx.editMode`, `ctx.id` | read-only info |

Long-press works anywhere on a widget, including on text fields that aren't focused. A focused field (the user is typing) keeps its normal text-selection long-press. To stop an element from ever starting a long-press, such as a slider or a canvas you draw on, add `data-no-drag` to it.

Style only what's inside your widget. `.widget-body` is a CSS size container, so `@container widget (min-width: 200px) { … }` adapts to the widget's size.

### Rules that keep it secure

- Build UI with `h()` or `textContent`, never `innerHTML` with data. `h()` refuses `innerHTML` outright, and the page's Trusted Types policy makes the browser block any HTML string written into the page.
- Calling an external API? Add its origin to `connect-src` in the CSP `<meta>` in `index.html`.
- API keys go in `app.config.js → settings` with `type: 'secret'`. They stay on the device and are **never exported**. Read them with `api.getAppSetting(key)`.

## App-level hooks (`app.config.js`)

- `settings`: extra rows in Settings → App (`toggle`, `text`, `number`, `secret`).
- `headerButtons`: extra icon buttons: `{ id, icon, title, onClick(api) }`.
- `setup(api)`: runs once before the first render. `api` exposes the stores, widget actions (`api.widgets.add/remove/update/place`), app storage (`api.storage`), and the UI kit (`api.ui.h`, `openSheet`, `confirm`, `toast`, `form`, `icon`).

## Data and storage

- Keys look like `<id>:layout`, `<id>:prefs`, `<id>:w/<widgetId>/…`, `<id>:t/<type>/…` and `<id>:app/…`.
- Each value is saved as `{ v: version, data }`. If you change a saved shape, bump the version and add a migration (see `core/state.js`).
- **Export** downloads every key for this app (secrets left out). **Import** checks the file, asks for confirmation, replaces the app's data and keeps this device's secrets. **Reset** deletes only this app's keys.
- Nothing syncs between devices. Use export and import to move data.
- The saved layout is checked on every load: broken items are dropped, positions are fitted to the grid and to each widget type's current size limits, and overlaps are removed.
- All apps on `<you>.github.io` share one quota of about 5 MB. Settings → Storage shows this app's share and the total.

### Keeping data on iPhone

Safari deletes a site's localStorage after 7 days of Safari use without a visit. **Add the app to the Home Screen** (Share → Add to Home Screen): the installed app keeps its data as long as you keep opening it. The installed app has **separate storage from Safari**, so Export in Safari and Import in the installed app to move existing data. The app also asks the browser for persistent storage (Settings → Storage shows whether it was granted). There's no service worker, so the app needs a connection to open.
