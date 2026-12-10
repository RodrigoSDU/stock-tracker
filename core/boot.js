/*
 * Runs before the page is drawn (a classic, render-blocking script) so the
 * saved theme is applied without a flash of the wrong colours. Everything
 * else waits for the modules (core/main.js).
 *
 * The app id comes from <meta name="app-id"> because app.config.js is a module
 * and isn't loaded yet; main.js checks that the two match.
 */
(function () {
  var theme = 'system';
  try {
    var meta = document.querySelector('meta[name="app-id"]');
    var id = meta && meta.getAttribute('content');
    var saved = id && JSON.parse(localStorage.getItem(id + ':prefs') || 'null');
    if (saved && saved.data && typeof saved.data.theme === 'string') theme = saved.data.theme;
  } catch (e) { /* storage unavailable or corrupt: use the system theme */ }

  var dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  var color = document.querySelector('meta[name="theme-color"]');
  if (color) color.setAttribute('content', dark ? '#0f0f13' : '#f4f4f8');
})();
