/*
 * End-to-end smoke test: loads index.html?test-id=zz-test-smoke in an iframe
 * and drives it with synthetic pointer events.
 *
 * Browser:  open tests/smoke.html on the local server (or the live site).
 * CI:       headless Chrome dumps the page and looks for "SMOKE: PASS".
 *
 * Only keys starting with "zz-test-" are written or removed.
 */

const ID = 'zz-test-smoke';
const out = document.getElementById('out');
const resultEl = document.getElementById('result');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
const log = (s) => { out.textContent += `${s}\n`; };
function check(name, cond, detail = '') {
  if (!cond) failures++;
  log(`${cond ? '✓' : '✗'} ${name}${!cond && detail ? `  (${detail})` : ''}`);
}

function wipe() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && k.startsWith('zz-test-')) localStorage.removeItem(k);
  }
}

function seed() {
  wipe();
  localStorage.setItem(`${ID}:layout`, JSON.stringify({ v: 1, data: { widgets: [
    { id: 'n1', type: 'note', x: 0, y: 0, w: 2, h: 2, props: { title: 'Ideas', text: 'Hello <b>world</b>' } },
    { id: 'c1', type: 'counter', x: 2, y: 0, w: 1, h: 1, props: { label: 'Coffee', count: 3, step: 1 } },
    { id: 'k1', type: 'clock', x: 2, y: 1, w: 2, h: 1, props: { hour12: false, seconds: false } },
    { id: 'u1', type: 'gone', x: 0, y: 2, w: 2, h: 1, props: {} },
    { id: 'o1', type: 'counter', x: 0, y: 0, w: 1, h: 1, props: { label: 'Overlap', count: 0, step: 1 } }, // overlaps n1
    { id: 'bad', type: 'note', x: 'oops', y: 0, w: 1, h: 1 },                                              // malformed
  ] } }));
}

const saved = () => JSON.parse(localStorage.getItem(`${ID}:layout`)).data.widgets;
const byId = (id) => saved().find((w) => w.id === id);
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const noOverlaps = (list) => list.every((a, i) => list.every((b, j) => i >= j || !overlaps(a, b)));

async function main() {
  seed();
  const frame = document.createElement('iframe');
  frame.src = `../index.html?test-id=${ID}`;
  frame.style.cssText = 'width:390px;height:780px;border:1px solid #2e2e40;border-radius:12px';
  document.querySelector('.frame-wrap').append(frame);
  await new Promise((r) => frame.addEventListener('load', r));

  const win = /** @type {any} */ (frame.contentWindow);
  const doc = frame.contentDocument;
  const errors = [];
  win.addEventListener('error', (e) => errors.push(e.message));
  win.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  doc.addEventListener('securitypolicyviolation', (e) => errors.push(`CSP: ${e.violatedDirective} ${e.blockedURI}`));
  await sleep(400);

  const $ = (sel) => doc.querySelector(sel);
  const ev = (el, type, x, y) => el.dispatchEvent(new win.PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, button: 0,
  }));
  const center = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const editing = () => doc.body.classList.contains('edit-mode');

  // ── Startup ──
  check('app started', !$('.fatal'), $('.fatal')?.textContent);
  check('theme applied', ['dark', 'light'].includes(doc.documentElement.dataset.theme));
  check('broken widget removed on load', !byId('bad') && saved().length === 5, `${saved().length} saved`);
  check('overlaps repaired on load', noOverlaps(saved()));
  check('widgets rendered', doc.querySelectorAll('.widget').length === 5);
  check('user text is not parsed as HTML', doc.querySelectorAll('.widget b').length === 0 && $('.note-text').value.includes('<b>'));
  check('unknown widget type shows a placeholder', !!$('.widget--unknown .widget-message'));

  // ── Normal mode ──
  $('[data-id="c1"] .counter-hit').click();
  await sleep(50);
  check('counter tap counts', $('[data-id="c1"] .counter-value').textContent === '4');

  // ── Long-press the (unfocused) note text → edit mode, drag right 2 columns ──
  const pitch = ($('#canvas').clientWidth - 10) / 4;
  const ta = $('[data-id="n1"] .note-text');
  let [x, y] = center(ta);
  ev(ta, 'pointerdown', x, y);
  await sleep(600);
  check('long-press on note text enters edit mode and lifts it', editing() && doc.body.classList.contains('is-dragging'));
  ev(win, 'pointermove', x + pitch * 2, y);
  await sleep(50);
  check('drop preview shown', !$('.drop-preview').hidden);
  ev(win, 'pointerup', x + pitch * 2, y);
  await sleep(450);
  const n1 = byId('n1');
  check('note dropped at column 2', n1.x === 2 && n1.y === 0, JSON.stringify(n1));
  check('lower widgets pushed down, no overlaps', noOverlaps(saved()) && byId('c1').y >= 2);

  // ── Done right after a drop still works ──
  $('.edit-btn').click();
  await sleep(80);
  check('Done works right after a drag', !editing());

  // ── Resize the clock ──
  $('.edit-btn').click();
  await sleep(80);
  const before = byId('k1');
  const handle = $('[data-id="k1"] .widget-resize');
  [x, y] = center(handle);
  ev(handle, 'pointerdown', x, y);
  ev(win, 'pointermove', x, y + pitch * 1.1);
  await sleep(50);
  ev(win, 'pointerup', x, y + pitch * 1.1);
  await sleep(450);
  check('clock resized by one row', byId('k1').h === before.h + 1, JSON.stringify(byId('k1')));

  // ── Tap on empty canvas leaves edit mode ──
  const cr = $('#canvas').getBoundingClientRect();
  ev($('#canvas'), 'pointerdown', cr.left + 5, cr.bottom - 20);
  ev(win, 'pointerup', cr.left + 5, cr.bottom - 20);
  await sleep(80);
  check('tap on empty canvas leaves edit mode', !editing());

  // ── Long-press while typing keeps text selection ──
  ta.focus();
  [x, y] = center(ta);
  ev(ta, 'pointerdown', x, y);
  await sleep(600);
  check('long-press in a focused text field does not enter edit mode', !editing());
  ev(win, 'pointerup', x, y);

  // ── Typing saves silently and keeps focus ──
  ta.value = 'typed';
  ta.dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(800);
  check('note text saved', byId('n1').props.text === 'typed');
  check('focus kept while typing', doc.activeElement === ta);
  ta.blur();

  // ── Settings: storage section, columns ──
  $('[aria-label="Settings"]').click();
  await sleep(350);
  check('settings shows storage usage', /This app: /.test($('.sheet .storage-usage')?.textContent || ''));
  const dec = $('[aria-label="Decrease Columns"]');
  dec.click(); dec.click();
  await sleep(450);
  check('2 columns: everything fits, no overlaps', saved().every((w) => w.x + w.w <= 2) && noOverlaps(saved()));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  check('Escape closes the sheet', !$('.sheet'));

  // ── Picker ──
  $('[aria-label="Add widget"]').click();
  await sleep(350);
  const cards = doc.querySelectorAll('.picker-card');
  check('picker lists widget types', cards.length >= 3);
  const count = doc.querySelectorAll('.widget').length;
  /** @type {HTMLElement} */ (cards[1]).click();
  await sleep(450);
  check('adding a widget renders it', doc.querySelectorAll('.widget').length === count + 1);

  // ── Expanded view (note) ──
  $('[data-id="n1"] .note-expand').click();
  await sleep(350);
  const big = $('.sheet-expanded .note-text--large');
  check('expanded view opens', !!big && big.value === 'typed');
  big.value = 'from expanded';
  big.dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(800);
  check('expanded edit saves and updates the tile', byId('n1').props.text === 'from expanded' && ta.value === 'from expanded');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  check('expanded view closes', !$('.sheet-expanded'));

  // ── Header slots ──
  const app = win.__testApi;
  app.header.setSubtitle('3 due today');
  app.header.setBadge('settings', 2);
  await sleep(50);
  check('header subtitle shows', $('.brand-subtitle')?.textContent === '3 due today' && !$('.brand-subtitle').hidden);
  check('header badge shows a count', $('[data-id="settings"] .badge')?.textContent === '2' && !$('[data-id="settings"] .badge').hidden);
  app.header.setSubtitle(''); app.header.setBadge('settings', 0);
  await sleep(50);
  check('header slots clear', $('.brand-subtitle').hidden && $('[data-id="settings"] .badge').hidden);

  // ── Refresh hook + full-width type ──
  check('refresh button hidden with no refreshable widgets', $('[data-id="refresh"]').hidden);
  let refreshed = 0;
  app.widgets.register({ type: 'zz-refresh', name: 'Refresh test', size: { w: 1, h: 1 }, hidden: true,
    mount: () => ({ refresh: async () => { refreshed++; } }) });
  app.widgets.register({ type: 'zz-full', name: 'Full test', size: { w: 1, h: 1 }, fullWidth: true, hidden: true, mount: () => {} });
  app.widgets.add('zz-refresh');
  app.widgets.add('zz-full');
  await sleep(450);
  check('refresh button appears', !$('[data-id="refresh"]').hidden);
  $('[data-id="refresh"]').click();
  await sleep(100);
  check('refresh runs the hook', refreshed === 1);
  const full = saved().find((w) => w.type === 'zz-full');
  check('full-width widget spans every column', full && full.x === 0 && full.w === 2 && !!$(`[data-id="${full?.id}"].widget--full`), JSON.stringify(full));

  // ── Data collection ──
  const tasks = app.data.collection('zz-smoke-tasks');
  const t = tasks.add({ title: 'Buy milk' });
  tasks.update(t.id, { done: true });
  await sleep(500);
  const stored = JSON.parse(localStorage.getItem(`${ID}:data/zz-smoke-tasks`) || 'null');
  check('collection saves under data/', stored?.data?.[0]?.done === true, JSON.stringify(stored));

  // ── Charts ──
  const { sparkline, donut, ring } = app.ui.charts;
  const box = doc.createElement('div');
  box.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:300px;display:grid;grid-template-rows:80px 120px 80px';
  doc.body.append(box);
  const s = sparkline({ values: [1, 3, 2, 5], labels: ['a', 'b', 'c', 'd'] });
  const d = donut({ segments: [{ label: 'Rent', value: 5 }, { label: 'Food', value: 3 }, { label: 'Fun', value: 2 }] });
  const r = ring({ value: 0.4 });
  box.append(s.el, d.el, r.el);
  await sleep(200);
  check('sparkline draws', s.el.querySelectorAll('path').length >= 2, (() => { const v = s.el.querySelector('svg'); const b = v.getBoundingClientRect(); return `svg ${v.clientWidth}x${v.clientHeight} rect ${b.width}x${b.height} vb=${v.getAttribute('viewBox')}`; })());
  check('donut draws a part per segment + legend', d.el.querySelectorAll('circle.chart-mark').length === 3 && d.el.querySelectorAll('.chart-legend li').length === 3);
  check('ring shows its value', r.el.querySelector('.chart-center-value')?.textContent === '40%');
  check('charts have a data table for screen readers', s.el.querySelectorAll('table tr').length === 4);
  s.destroy(); d.destroy(); r.destroy(); box.remove();

  check('no errors or security-policy violations', errors.length === 0, errors.join(' | '));

  // ── First launch seeds defaultLayout ──
  const fresh = document.createElement('iframe');
  fresh.src = '../index.html?test-id=zz-test-smoke-fresh';
  fresh.style.cssText = 'width:390px;height:400px;border:0';
  document.querySelector('.frame-wrap').append(fresh);
  await new Promise((res) => fresh.addEventListener('load', res));
  await sleep(400);
  const seeded = JSON.parse(localStorage.getItem('zz-test-smoke-fresh:layout') || 'null')?.data?.widgets || [];
  check('first launch creates the default layout', seeded.length === 4 && fresh.contentDocument.querySelectorAll('.widget').length === 4, `${seeded.length} saved`);
}

main()
  .catch((err) => { failures++; log(`✗ crashed: ${err.stack || err}`); })
  .finally(() => {
    wipe();
    const pass = failures === 0;
    resultEl.textContent = `SMOKE: ${pass ? 'PASS' : 'FAIL'}`;
    resultEl.className = pass ? 'pass' : 'fail';
    document.title = pass ? '✓ smoke passed' : '✗ smoke failed';
  });
