# app/

Your app's own code goes here. It's empty in the baseline, apart from the two test stubs in `tests/`.

Keeping app code in this folder, and leaving `core/`, `styles/` and `widgets/` untouched, means `git merge upstream/main` brings in baseline updates without conflicts.

Suggested layout:

```
app/
  app.css            token overrides / app-wide styles (load with api.ui.loadCSS)
  widgets/
    price/price.js   your widget types: add them to `widgets` in app.config.js
    price/price.css
  lib/               shared helpers (API clients, formatting…)
  tests/index.js     your unit tests (tests/run.js imports it)
  tests/smoke.js     your end-to-end checks (tests/smoke.js runs them)
```
