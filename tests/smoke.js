/*
 * End-to-end smoke test: loads index.html?test-id=zz-test-smoke in an iframe
 * and drives it with synthetic pointer events.
 *
 * Browser:  open tests/smoke.html on the local server (or the live site).
 * CI:       headless Chrome dumps the page and looks for "SMOKE: PASS".
 *
 * Only keys starting with "zz-test-" are written or removed.
 *
 * An app's own checks go in app/tests/smoke.js (run after the baseline's).
 * The baseline's checks use the sample widget types: an app that doesn't
 * offer them keeps them registered but out of the picker, e.g.
 * `{ ...counter, hidden: true }` in app.config.js → widgets.
 */

import appSmoke from '../app/tests/smoke.js';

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
  win.__testApi.widgets.remove(saved().at(-1).id);   // apps' types may have hooks (refresh…) later checks don't expect
  await sleep(450);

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

  // ═══ Phase C ═══
  const btnByText = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  const live = () => [...doc.querySelectorAll('.sr-only[aria-live]')].map((e) => e.textContent).join(' ');
  const tapEl = async (el) => { const [tx, ty] = center(el); ev(el, 'pointerdown', tx, ty); ev(win, 'pointerup', tx, ty); await sleep(350); };

  // ── Keyboard shortcut E enters edit mode; tidy replaces the grid button ──
  doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'e', bubbles: true }));
  await sleep(100);
  check('E toggles edit mode', editing());
  check('tidy button shows in edit mode', !$('[data-id="tidy"]').hidden);
  check('entering edit mode is announced', /Editing layout/.test(live()), live());

  // ── Tap a widget → options sheet with Duplicate / Lock ──
  const before2 = saved().length;
  await tapEl($('[data-id="c1"]'));
  const opts = $('.sheet');
  check('tapping a widget in edit mode opens its options', !!opts && !!btnByText(opts, 'Duplicate') && !!btnByText(opts, 'Lock'));
  check('the page behind a sheet is inert', $('#app-header').inert === true && $('.canvas-wrap').inert === true);
  btnByText(opts, 'Duplicate').click();
  await sleep(500);
  const copy = saved().find((w) => w.id !== 'c1' && w.type === 'counter' && w.props.label === byId('c1').props.label);
  check('duplicate adds a copy with the same props', saved().length === before2 + 1 && !!copy && copy.props.count === byId('c1').props.count);
  check('closing the sheet restores the page', $('#app-header').inert === false);
  check('duplicate is announced', /duplicated/.test(live()), live());

  // ── Lock ──
  await tapEl($('[data-id="c1"]'));
  btnByText($('.sheet'), 'Lock').click();
  await sleep(450);
  check('lock saves locked: true', byId('c1').locked === true);
  check('locked widget shows its lock badge', $('[data-id="c1"]').classList.contains('is-locked'));
  const c1Before = { ...byId('c1') };
  [x, y] = center($('[data-id="c1"]'));
  ev($('[data-id="c1"] .widget-shield'), 'pointerdown', x, y);
  await sleep(300);
  check('a locked widget cannot be picked up', !doc.body.classList.contains('is-dragging'));
  ev(win, 'pointerup', x, y);
  await sleep(300);
  if ($('.sheet')) { win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(350); }
  $('[data-id="c1"]').focus();
  $('[data-id="c1"]').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  $('[data-id="c1"]').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
  await sleep(450);
  check('locked widget ignores keyboard move and delete', !$('.sheet') && byId('c1')?.x === c1Before.x && byId('c1')?.y === c1Before.y);

  // Dropping another widget onto the locked one doesn't push it
  app.widgets.place(copy.id, { x: c1Before.x, y: c1Before.y });
  await sleep(400);
  check('other widgets flow around a locked one', byId('c1').y === c1Before.y && noOverlaps(saved()));
  app.widgets.lock('c1', false);
  await sleep(450);
  check('unlock clears the flag', !('locked' in byId('c1')));

  // ── Keyboard move is announced ──
  const k1 = $('[data-id="k1"]');
  k1.focus();
  k1.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  await sleep(200);
  check('keyboard moves are announced', /moved to row \d+, column \d+/.test(live()), live());

  // ── Tidy up ──
  app.widgets.place(copy.id, { y: 40 });
  await sleep(100);
  $('[data-id="tidy"]').click();
  await sleep(450);
  check('tidy up closes the gaps', byId(copy.id).y < 40 && noOverlaps(saved()));

  // ── Right-click menu ──
  // The menu closes on scroll (correct). In a headless frame, scroll events from earlier
  // steps can arrive late and close it right away, so retry a few times.
  [x, y] = center($('[data-id="k1"]'));
  for (let i = 0; i < 5 && !$('.menu'); i++) {
    $('[data-id="k1"] .widget-shield').dispatchEvent(new win.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'mouse', button: 2, clientX: x, clientY: y }));
    await sleep(150);
  }
  check('right-click opens the widget menu', !!$('.menu') && $('.menu').querySelectorAll('[role="menuitem"]').length >= 5, `menu=${!!$('.menu')} items=${$('.menu')?.querySelectorAll('[role="menuitem"]').length} edit=${editing()}`);
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(50);
  check('Escape closes the menu', !$('.menu'));

  $('.edit-btn').click();
  await sleep(100);

  // ── Row height ──
  $('[aria-label="Settings"]').click();
  await sleep(350);
  btnByText($('.sheet'), 'Short').click();
  await sleep(200);
  const kh = byId('k1').h;
  check('row height setting applies', parseFloat($('[data-id="k1"]').style.height) === kh * 82 - 10, $('[data-id="k1"]').style.height);
  btnByText($('.sheet'), 'Square').click();
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── New widget goes near the last tap ──
  const m = { pitch: ($('#canvas').clientWidth - 10) / 2 };
  const lowRow = Math.max(...saved().map((w) => w.y + w.h)) + 1;
  // The canvas grows with a height transition, which can stall in a headless frame
  // (no render frames), leaving the page too short to scroll there. Skip it here.
  $('#canvas').style.transition = 'none';
  win.dispatchEvent(new win.Event('resize'));   // re-applies the canvas height
  await sleep(50);
  win.scrollTo(0, $('#canvas').offsetTop + 10 + lowRow * m.pitch - 200);
  await sleep(50);
  $('#canvas').style.transition = '';
  const cr2 = $('#canvas').getBoundingClientRect();
  const tx = cr2.left + 10 + 1 * m.pitch + m.pitch / 2, ty = cr2.top + 10 + lowRow * m.pitch + m.pitch / 2;
  ev($('#canvas'), 'pointerdown', tx, ty);
  ev(win, 'pointerup', tx, ty);
  $('[aria-label="Add widget"]').click();
  await sleep(350);
  // The narrowest type in the picker (Counter in the baseline; apps may hide it)
  const pickCards = [...doc.querySelectorAll('.picker-card')]
    .map((c) => ({ c, w: Number(/^(\d+)×/.exec(c.querySelector('.picker-size')?.textContent || '')?.[1] || 99) }))
    .sort((a, b) => a.w - b.w);
  /** @type {HTMLElement} */ ((pickCards.find(({ c }) => /Counter/.test(c.textContent)) || pickCards[0]).c).click();
  await sleep(450);
  const added = saved().at(-1);
  const wantX = Math.max(0, Math.min(1, 2 - added.w));   // 2 columns here; wider widgets shift left to fit
  check('a new widget goes where you last tapped', added.x === wantX && added.y === lowRow, `${JSON.stringify(added)} lowRow=${lowRow} scrollY=${win.scrollY} ty=${ty} ih=${win.innerHeight}`);

  // ═══ Phase D ═══

  // ── Template widget: props, storage, expanded view, settings ──
  const tpl = app.widgets.add('template');
  await sleep(450);
  const tplEl = $(`[data-id="${tpl.id}"]`);
  check('template widget renders', !!tplEl?.querySelector('.tpl-value') && tplEl.querySelector('.tpl-value').textContent === '0');
  tplEl.querySelector('.tpl-tap').click();
  tplEl.querySelector('.tpl-tap').click();
  await sleep(450);
  const tplHistory = JSON.parse(localStorage.getItem(`${ID}:w/${tpl.id}/history`) || 'null');
  check('template taps update props and its own storage', byId(tpl.id).props.count === 2 && tplHistory?.data?.length === 2);
  check('template shows the last tap time', /just now/.test(tplEl.querySelector('.tpl-when').textContent));
  tplEl.querySelector('.tpl-open').click();
  await sleep(350);
  check('template expanded view lists the history', $('.sheet-expanded')?.querySelectorAll('.tpl-history li').length === 2);
  btnByText($('.sheet-expanded'), 'Clear history').click();
  await sleep(450);
  check('clearing from the expanded view resets the tile', tplEl.querySelector('.tpl-value').textContent === '0' && !localStorage.getItem(`${ID}:w/${tpl.id}/history`));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── Section heading: full width, no card, settings ──
  app.setEditMode(false);
  const hd = app.widgets.add('heading');
  await sleep(450);
  const hdEl = /** @type {HTMLElement} */ ($(`[data-id="${hd.id}"]`));
  const hdCols = app.state.prefs.get().columns;
  check('heading spans every column', byId(hd.id).x === 0 && byId(hd.id).w === hdCols, `w=${byId(hd.id).w} of ${hdCols}`);
  check('heading renders an h3 (size H2) with the default title', hdEl.querySelector('h3.hd-title')?.textContent === 'Section' && hdEl.querySelector('.hd-subtitle').hasAttribute('hidden'));
  check('heading has no card outside edit mode', win.getComputedStyle(hdEl).backgroundColor === 'rgba(0, 0, 0, 0)');
  /** @type {HTMLElement} */ (hdEl.querySelector('.widget-cfg')).click();
  await sleep(350);
  const hdInputs = /** @type {HTMLInputElement[]} */ ([...doc.querySelectorAll('.sheet input.input')]);
  hdInputs[0].value = 'Bills'; hdInputs[0].dispatchEvent(new win.Event('input', { bubbles: true }));
  hdInputs[1].value = 'Due this month'; hdInputs[1].dispatchEvent(new win.Event('input', { bubbles: true }));
  btnByText($('.sheet'), 'Center').click();
  btnByText($('.sheet'), 'H1').click();
  btnByText($('.sheet'), 'Top').click();
  btnByText($('.sheet'), 'Accent').click();
  await sleep(450);
  const hdRoot = hdEl.querySelector('.hd');
  check('heading size, vertical position and color apply',
    !!hdEl.querySelector('h2.hd-title') && ['hd--l1', 'hd--v-top', 'hd--c-accent'].every((c) => hdRoot.classList.contains(c))
    && byId(hd.id).props.level === 1 && byId(hd.id).props.valign === 'top', hdRoot.className);
  check('heading settings update title, subtitle and alignment',
    hdEl.querySelector('.hd-title').textContent === 'Bills' && hdEl.querySelector('.hd-subtitle').textContent === 'Due this month'
    && hdEl.querySelector('.hd').classList.contains('hd--center') && byId(hd.id).props.title === 'Bills');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  app.widgets.update(hd.id, { title: '', subtitle: '', line: false });
  await sleep(100);
  check('an empty heading gets a placeholder', hdEl.querySelector('.hd').classList.contains('hd--empty') && hdEl.querySelector('.hd-text').hasAttribute('hidden'));

  // ── Checklist: shared collections, synced views, expanded editing, delete list ──
  const clItems = () => JSON.parse(localStorage.getItem(`${ID}:data/checklist-items`) || 'null')?.data || [];
  const clLists = () => JSON.parse(localStorage.getItem(`${ID}:data/checklists`) || 'null')?.data || [];
  const cl = app.widgets.add('checklist', { props: {} });
  app.widgets.place(cl.id, { w: 2, h: 3 });
  await sleep(450);
  const clEl = /** @type {HTMLElement} */ ($(`[data-id="${cl.id}"]`));
  const clList = byId(cl.id).props.list;
  check('checklist creates its own list', !!clList && clLists().some((l) => l.id === clList));
  const clAdd = /** @type {HTMLInputElement} */ (clEl.querySelector('.cl-add-input'));
  for (const t of ['Milk', 'Eggs', 'Bread']) {
    clAdd.value = t;
    clAdd.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  await sleep(450);
  check('items are added to the shared collection', clItems().filter((i) => i.list === clList).map((i) => i.text).join() === 'Milk,Eggs,Bread'
    && clEl.querySelectorAll('.cl-item').length === 3 && clAdd.value === '');
  /** @type {HTMLInputElement} */ (clEl.querySelector('.cl-check')).click();
  await sleep(100);
  check('ticking an item counts it and moves it to the bottom',
    clEl.querySelector('.cl-count').textContent === '1/3' && clEl.querySelector('.cl-item:last-child .cl-text').textContent === 'Milk');
  const clRoot = clEl.querySelector('.cl');
  check('progress ring shows the share done', clRoot.classList.contains('cl--ring') && !clRoot.classList.contains('cl--bar')
    && /^33\.3/.test(clEl.querySelector('.cl-ring-fill').getAttribute('stroke-dasharray')) && win.getComputedStyle(clEl.querySelector('.cl-ring')).display !== 'none');
  app.widgets.update(cl.id, { progress: 'bar' });
  await sleep(100);
  check('progress can be a bar instead', clRoot.classList.contains('cl--bar') && !clRoot.classList.contains('cl--ring')
    && /** @type {HTMLElement} */ (clEl.querySelector('.cl-bar-fill')).style.width.startsWith('33.3'));
  app.widgets.update(cl.id, { progress: 'ring' });
  await sleep(100);
  const clCopy = app.widgets.duplicate(cl.id);
  await sleep(450);
  const clCopyEl = $(`[data-id="${clCopy.id}"]`);
  clAdd.value = 'Jam';
  clAdd.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await sleep(100);
  check('two widgets on one list stay in sync', byId(clCopy.id).props.list === clList && clCopyEl.querySelectorAll('.cl-item').length === 4);
  /** @type {HTMLElement} */ (clEl.querySelector('.cl-open')).click();
  await sleep(350);
  const clSheet = $('.sheet-expanded');
  const eggsRow = [...clSheet.querySelectorAll('.cl-item')].find((li) => /** @type {HTMLInputElement} */ (li.querySelector('.cl-edit-text')).value === 'Eggs');
  /** @type {HTMLElement} */ (eggsRow.querySelector('.cl-down')).click();
  await sleep(50);
  const jamRow = [...clSheet.querySelectorAll('.cl-item')].find((li) => /** @type {HTMLInputElement} */ (li.querySelector('.cl-edit-text')).value === 'Jam');
  /** @type {HTMLElement} */ (jamRow.querySelector('.cl-del')).click();
  await sleep(450);
  check('expanded view reorders and deletes', clItems().filter((i) => i.list === clList).map((i) => i.text).join() === 'Milk,Bread,Eggs');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  app.widgets.update(cl.id, { hideDone: true });
  await sleep(100);
  check('hide completed', clEl.querySelectorAll('.cl-item').length === 2 && clCopyEl.querySelectorAll('.cl-item').length === 3);
  /** @type {HTMLElement} */ (clEl.querySelector('.widget-cfg')).click();
  await sleep(350);
  btnByText($('.sheet'), 'Delete list').click();
  await sleep(350);
  btnByText([...doc.querySelectorAll('.sheet')].at(-1), 'Delete').click();
  await sleep(500);
  const clNew = byId(cl.id).props.list;
  check('deleting a list removes its items; the widgets start new lists',
    !clLists().some((l) => l.id === clList) && !clItems().some((i) => i.list === clList)
    && !!clNew && clNew !== clList && clLists().some((l) => l.id === clNew) && clEl.querySelectorAll('.cl-item').length === 0);
  while ($('.sheet')) { win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(400); }

  // ── Stat tile: manual values, change, format, trend ──
  const st = app.widgets.add('stat');
  app.widgets.place(st.id, { w: 2, h: 2 });
  await sleep(450);
  const stEl = /** @type {HTMLElement} */ ($(`[data-id="${st.id}"]`));
  check('stat starts empty', stEl.querySelector('.st-value').textContent === '–' && /Tap to add/.test(stEl.querySelector('.st-delta').textContent));
  /** @type {HTMLElement} */ (stEl.querySelector('.st-tap')).click();
  await sleep(350);
  const stInput = /** @type {HTMLInputElement} */ ($('.sheet-expanded input[type="number"]'));
  for (const v of ['100', '120']) {
    stInput.value = v;
    stInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await sleep(50);
  }
  await sleep(450);
  const stHist = JSON.parse(localStorage.getItem(`${ID}:w/${st.id}/history`) || 'null')?.data || [];
  check('stat values added in the full view reach the tile', stHist.map((e) => e.v).join() === '100,120'
    && stEl.querySelector('.st-value').textContent === '120' && $('.sheet-expanded').querySelectorAll('.st-history li').length === 2);
  const stDelta = stEl.querySelector('.st-delta');
  check('stat shows the change, coloured by which way is better', /▲ \+20 · 20%/.test(stDelta.textContent) && stDelta.classList.contains('is-good'), stDelta.textContent);
  check('stat draws a trend line', !stEl.querySelector('.st-chart').hasAttribute('hidden') && !!stEl.querySelector('.st-chart svg path'));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  app.widgets.update(st.id, { better: 'down', format: 'currency', currency: 'EUR' });
  await sleep(100);
  check('stat format and direction settings apply', /€/.test(stEl.querySelector('.st-value').textContent) && stDelta.classList.contains('is-bad'), stEl.querySelector('.st-value').textContent);

  // ── Progress ring: tap, goal, period, history ──
  const pg = app.widgets.add('progress');
  app.widgets.place(pg.id, { w: 2, h: 2 });
  await sleep(450);
  const pgEl = /** @type {HTMLElement} */ ($(`[data-id="${pg.id}"]`));
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  check('progress starts the current day', byId(pg.id).props.periodKey === today && /0\/8/.test(pgEl.querySelector('.chart-center-value')?.textContent || ''));
  const pgTap = /** @type {HTMLElement} */ (pgEl.querySelector('.pg-tap'));
  for (let i = 0; i < 3; i++) pgTap.click();
  /** @type {HTMLElement} */ (pgEl.querySelector('.pg-dec')).click();
  await sleep(450);   // saved() reads storage: wait for the debounced save
  check('tapping the ring adds a step, − takes one off', byId(pg.id).props.value === 2 && pgEl.querySelector('.chart-center-value').textContent === '2/8'
    && /6 glasses to go/.test(pgEl.querySelector('.pg-sub').textContent),
    `${byId(pg.id).props.value} ${pgEl.querySelector('.chart-center-value').textContent} ${pgEl.querySelector('.pg-sub').textContent}`);
  app.widgets.update(pg.id, { goal: 2 });
  await sleep(100);
  check('reaching the goal turns it green', pgEl.querySelector('.pg').classList.contains('is-met') && /Goal reached/.test(pgEl.querySelector('.pg-sub').textContent));
  // Pretend the widget was last used two days ago with yesterday filed as met: a new day files the old one.
  const yesterday = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  localStorage.setItem(`${ID}:w/${pg.id}/past`, JSON.stringify({ v: 1, data: [{ key: 'old', value: 1, goal: 2 }] }));
  app.widgets.update(pg.id, { periodKey: yesterday, value: 2 });   // the tile re-checks the period on every update
  await sleep(450);
  /** @type {HTMLElement} */ (pgEl.querySelector('.pg-open')).click();
  await sleep(350);
  const pgPast = JSON.parse(localStorage.getItem(`${ID}:w/${pg.id}/past`) || 'null')?.data || [];
  check('a new period files the old one and starts at 0', pgPast[0]?.key === yesterday && pgPast[0]?.value === 2 && byId(pg.id).props.periodKey === today && byId(pg.id).props.value === 0,
    JSON.stringify({ past: pgPast[0], key: byId(pg.id).props.periodKey, value: byId(pg.id).props.value }));
  check('the full view lists past periods', $('.sheet-expanded')?.querySelectorAll('.pg-past li').length === 2);
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── Countdown: days, the last hour in seconds, yearly ──
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const cd = app.widgets.add('countdown', { props: { label: 'Trip', date: inDays(12) } });
  await sleep(450);
  const cdEl = /** @type {HTMLElement} */ ($(`[data-id="${cd.id}"]`));
  check('countdown shows whole days', cdEl.querySelector('.cd-value').textContent === '12' && cdEl.querySelector('.cd-unit').textContent === 'days'
    && /Trip: 12 days to go/.test(cdEl.querySelector('.cd').getAttribute('aria-label')));
  const soon = new Date(Date.now() + 10 * 60_000 + 30_000);
  app.widgets.update(cd.id, { date: ymd(soon), time: `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}` });
  await sleep(100);
  // Only the format: under --virtual-time-budget, IntersectionObserver never reports, so
  // widgets never count as "on screen" and ctx.every() ticks are held back. (Ticking was
  // checked in real time over the DevTools protocol: 10:06 → 10:04 in 2 s.)
  const cdLast = cdEl.querySelector('.cd-value').textContent;
  check('in the last hour it shows minutes and seconds', /^(9|10):\d{2}$/.test(cdLast), cdLast);
  app.widgets.update(cd.id, { date: inDays(-1).replace(/^\d{4}/, '1990'), time: '', yearly: true });
  await sleep(100);
  check('yearly dates roll on to next year', /^3(64|65)$/.test(cdEl.querySelector('.cd-value').textContent) && /Every year/.test(cdEl.querySelector('.cd-when').textContent),
    cdEl.querySelector('.cd-value').textContent);
  app.widgets.update(cd.id, { date: inDays(-3), yearly: false });
  await sleep(100);
  check('past dates count up', cdEl.querySelector('.cd-value').textContent === '3' && cdEl.querySelector('.cd-unit').textContent === 'days ago');

  // ── Timer: start/pause, done alarm, finished while away, stopwatch ──
  const tm = app.widgets.add('timer');
  await sleep(450);
  const tmEl = /** @type {HTMLElement} */ ($(`[data-id="${tm.id}"]`));
  const tmPlay = /** @type {HTMLElement} */ (tmEl.querySelector('.tm-play'));
  check('timer starts at its duration', tmEl.querySelector('.tm-time').textContent === '5:00' && tmPlay.getAttribute('aria-label') === 'Start');
  tmPlay.click();
  await sleep(1300);
  tmPlay.click();
  await sleep(450);
  const tmP = byId(tm.id).props;
  check('start and pause keep the time counted', tmP.startedAt === 0 && tmP.elapsed >= 1200 && tmP.elapsed < 2000
    && tmEl.querySelector('.tm-time').textContent === '4:59' && tmEl.querySelector('.tm').classList.contains('is-paused'), JSON.stringify(tmP));
  /** @type {HTMLElement} */ (tmEl.querySelector('.tm-plus')).click();
  await sleep(50);
  check('+1 adds a minute', tmEl.querySelector('.tm-time').textContent === '5:59');
  app.widgets.update(tm.id, { duration: 1, elapsed: 0, startedAt: 0 });
  await sleep(50);
  tmPlay.click();
  await sleep(1400);
  check('when it runs out: done state and a message', tmEl.querySelector('.tm').classList.contains('is-done') && tmEl.querySelector('.tm-time').textContent === '0:00'
    && [...doc.querySelectorAll('.toast')].some((t) => /Tea is done/.test(t.textContent)) && tmPlay.getAttribute('aria-label') === 'Start again');
  app.widgets.update(tm.id, { duration: 300, elapsed: 0, startedAt: Date.now() - 10 * 60_000 });   // started 10 min ago
  await sleep(500);
  check('a timer that ran out while away shows done', tmEl.querySelector('.tm').classList.contains('is-done') && byId(tm.id).props.startedAt === 0);
  app.widgets.update(tm.id, { mode: 'stopwatch', elapsed: 0, startedAt: Date.now() - 65_000 });
  await sleep(50);
  check('stopwatch counts up', tmEl.querySelector('.tm-time').textContent === '1:05' && tmEl.querySelector('.tm-bar').hasAttribute('hidden'));
  app.widgets.update(tm.id, { mode: 'pomodoro', phase: 'focus', round: 1, focusMin: 1 / 60, autoNext: false, elapsed: 0, startedAt: 0 });
  await sleep(50);
  const pomoLabel = tmEl.querySelector('.tm-label').textContent;
  tmPlay.click();
  await sleep(1400);
  const tmQ = byId(tm.id).props;
  check('pomodoro: focus ends, the break waits for play', pomoLabel === 'Tea · Focus 1/4' && tmQ.phase === 'short' && tmQ.startedAt === 0
    && tmEl.querySelector('.tm').classList.contains('is-break') && tmEl.querySelector('.tm-time').textContent === '5:00'
    && [...doc.querySelectorAll('.toast')].some((t) => /Focus done/.test(t.textContent)), JSON.stringify(tmQ));
  /** @type {HTMLElement} */ (tmEl.querySelector('.tm-skip')).click();
  await sleep(50);
  const skipped = tmEl.querySelector('.tm-label').textContent;
  app.widgets.update(tm.id, { phase: 'focus', round: 1, focusMin: 25, autoNext: true, elapsed: 0, startedAt: Date.now() - 40 * 60_000 });   // away 40 min
  await sleep(500);
  const tmR = byId(tm.id).props;
  check('pomodoro: skip, and catching up after being away', skipped === 'Tea · Focus 2/4' && tmR.phase === 'focus' && tmR.round === 2 && tmR.startedAt > 0
    && /^1[45]:\d\d$/.test(tmEl.querySelector('.tm-time').textContent), JSON.stringify(tmR));
  app.widgets.update(tm.id, { mode: 'timer', ...{ elapsed: 0, startedAt: 0 } });

  // ── Link: safe URLs only, new tab, no referrer ──
  const lk = app.widgets.add('link', { props: { url: 'example.com/docs', title: 'Docs' } });
  await sleep(450);
  const lkEl = /** @type {HTMLElement} */ ($(`[data-id="${lk.id}"]`));
  const lkA = /** @type {HTMLAnchorElement} */ (lkEl.querySelector('a.lk'));
  check('link renders a safe new-tab anchor', !!lkA && lkA.href === 'https://example.com/docs' && lkA.target === '_blank'
    && lkA.rel === 'noopener noreferrer' && lkEl.querySelector('.lk-badge').textContent === 'D' && lkEl.querySelector('.lk-host').textContent === 'example.com');
  app.widgets.update(lk.id, { url: 'javascript:alert(1)' });   // e.g. from a hand-edited backup
  await sleep(50);
  check('a non-http(s) URL is never used', lkA.hidden && !lkA.hasAttribute('href') && !lkEl.querySelector('.lk-empty').hasAttribute('hidden'));
  /** @type {HTMLElement} */ (lkEl.querySelector('.widget-cfg')).click();
  await sleep(350);
  const lkInput = /** @type {HTMLInputElement} */ ($('.sheet input[type="url"]'));
  lkInput.value = 'data:text/html,hi';
  lkInput.dispatchEvent(new win.Event('change', { bubbles: true }));
  await sleep(50);
  const lkWarn = /warn-text/.test($('.sheet .form-hint').className);
  lkInput.value = 'github.com';
  lkInput.dispatchEvent(new win.Event('change', { bubbles: true }));
  await sleep(450);
  check('settings refuse bad URLs and complete good ones', lkWarn && byId(lk.id).props.url === 'https://github.com/' && lkInput.value === 'https://github.com/' && lkA.href === 'https://github.com/');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── Mini calendar: month, browse, marks, week / day sizes, day view ──
  const cal = app.widgets.add('calendar');
  app.widgets.place(cal.id, { w: 2, h: 2 });
  await sleep(450);
  const calEl = /** @type {HTMLElement} */ ($(`[data-id="${cal.id}"]`));
  const nowD = new Date();
  const todayKey = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
  const monthName = nowD.toLocaleDateString([], { month: 'short', year: 'numeric' });   // 2-column tile: short month
  check('calendar shows this month with today highlighted', calEl.querySelector('.cal-title').textContent === monthName
    && calEl.querySelector('.cal-day.is-today')?.getAttribute('data-key') === todayKey && [28, 35, 42].includes(calEl.querySelectorAll('.cal-day').length));
  /** @type {HTMLElement} */ (calEl.querySelector('.cal-next')).click();
  await sleep(50);
  const nextName = calEl.querySelector('.cal-title').textContent;
  /** @type {HTMLElement} */ (calEl.querySelector('.cal-title')).click();
  await sleep(50);
  check('‹ › browse months, the title goes back to today', nextName !== monthName && calEl.querySelector('.cal-title').textContent === monthName);
  app.widgets.update(cal.id, { tap: 'mark' });
  await sleep(50);
  /** @type {HTMLElement} */ (calEl.querySelector(`.cal-day[data-key="${todayKey}"]`)).click();
  await sleep(450);
  const calMarks = JSON.parse(localStorage.getItem(`${ID}:w/${cal.id}/marks`) || 'null')?.data || [];
  const todayCell = calEl.querySelector(`.cal-day[data-key="${todayKey}"]`);
  check('marking a day', calMarks.includes(todayKey) && todayCell.classList.contains('is-marked') && todayCell.getAttribute('aria-pressed') === 'true'
    && /1 ✓/.test(calEl.querySelector('.cal-count')?.textContent || ''));
  app.widgets.place(cal.id, { w: 2, h: 1 });
  await sleep(450);
  const weekOk = calEl.querySelector('.cal').classList.contains('cal--week') && calEl.querySelectorAll('.cal-day').length === 7;
  app.widgets.place(cal.id, { w: 1, h: 1 });
  await sleep(450);
  check('1 row shows the week, 1 column shows today', weekOk && calEl.querySelector('.cal-tc-day')?.textContent === String(nowD.getDate()));
  app.widgets.update(cal.id, { title: 'Workouts' });
  await sleep(50);
  const dayLabel = calEl.querySelector('.cal-label')?.textContent;
  app.widgets.place(cal.id, { w: 2, h: 2 });
  app.widgets.update(cal.id, { tap: 'open' });
  await sleep(450);
  check('calendar title shows at every size', dayLabel === 'Workouts' && calEl.querySelector('.cal--month > .cal-label')?.textContent === 'Workouts');
  app.widgets.update(cal.id, { title: '' });
  await sleep(50);
  check('an empty calendar title takes no room', !calEl.querySelector('.cal-label'));
  const clockEl = /** @type {HTMLElement} */ ($('[data-id="k1"]'));
  app.widgets.update('k1', { title: 'Office' });
  await sleep(50);
  const clockTitled = clockEl.querySelector('.clock-title');
  const clockOk = clockTitled?.textContent === 'Office' && !clockTitled.hasAttribute('hidden');
  app.widgets.update('k1', { title: '' });
  await sleep(50);
  check('clock title shows, and hides when empty', clockOk && clockEl.querySelector('.clock-title').hasAttribute('hidden'));
  app.widgets.update('k1', { tz: 'Asia/Kolkata', hour12: false });
  await sleep(50);
  const kolkata = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  const tzOk = clockEl.querySelector('.clock-title').textContent === 'Kolkata' && clockEl.querySelector('.clock-time').textContent === kolkata;
  app.widgets.update('k1', { tz: 'Nowhere/Gone' });
  await sleep(50);
  const fallbackOk = clockEl.querySelector('.clock-title').hasAttribute('hidden');
  app.widgets.update('k1', { tz: '' });
  await sleep(50);
  check('clock time zone: city title and its time; unknown zone falls back', tzOk && fallbackOk);
  /** @type {HTMLElement} */ (calEl.querySelector(`.cal-day[data-key="${todayKey}"]`)).click();
  await sleep(350);
  const calPanel = $('.sheet-expanded .cal-panel');
  const longToday = nowD.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  check('tapping a day opens it in the full view', calPanel?.querySelector('.cal-panel-title').textContent === longToday
    && /Marked/.test(calPanel.querySelector('button').textContent));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── Counter: several on one tile ──
  const mc = app.widgets.add('counter', { props: { items: [
    { id: 'a', label: 'Coffee', count: 1 }, { id: 'b', label: 'Water', count: 5 }, { id: 'c', label: 'Tea', count: 0 },
  ] } });
  app.widgets.place(mc.id, { w: 2, h: 2 });
  await sleep(450);
  const mcEl = /** @type {HTMLElement} */ ($(`[data-id="${mc.id}"]`));
  /** @type {HTMLElement} */ (mcEl.querySelectorAll('.counter-hit')[1]).click();
  /** @type {HTMLElement} */ (mcEl.querySelectorAll('.counter-dec')[0]).click();
  await sleep(450);
  const mcItems = byId(mc.id).props.items;
  check('several counters on a tile count on their own', mcEl.querySelectorAll('.counter-cell').length === 3
    && mcItems.map((i) => i.count).join() === '0,6,0' && mcEl.querySelectorAll('.counter-value')[1].textContent === '6'
    && /Water: 6/.test(mcEl.querySelectorAll('.counter-hit')[1].getAttribute('aria-label')), JSON.stringify(mcItems));

  // ── Backup reminder (turned on here; apps choose in app.config.js) ──
  const prevReminder = app.config.backupReminder;
  const metaKey = (k) => `${ID}:meta/${k}`;
  localStorage.removeItem(metaKey('lastBackup'));
  localStorage.removeItem(metaKey('backupSnooze'));
  localStorage.removeItem(metaKey('dataSince'));
  app.config.backupReminder = { days: 30, firstDays: 0 };
  app.backup.checkReminder();
  await sleep(100);
  const banner = () => doc.querySelector('.backup-banner');
  const settingsBadge = () => doc.querySelector('[data-id="settings"] .badge');
  check('backup reminder: a banner and a dot on settings', !!banner() && /only in this browser/.test(banner().textContent)
    && !!settingsBadge() && !settingsBadge().hasAttribute('hidden'), banner()?.textContent);
  /** @type {HTMLElement} */ ([...banner().querySelectorAll('button')].find((b) => b.textContent === 'Later')).click();
  await sleep(100);
  check('"Later" hides it for a week', !banner() && JSON.parse(localStorage.getItem(metaKey('backupSnooze'))).data > Date.now() + 6 * 86_400_000);
  localStorage.removeItem(metaKey('backupSnooze'));
  app.backup.checkReminder();
  await sleep(100);
  // "Back up": catch the file instead of downloading it
  /** @type {Blob | null} */
  let exported = null;
  const realCreate = win.URL.createObjectURL;
  const realClick = win.HTMLAnchorElement.prototype.click;
  win.URL.createObjectURL = (blob) => { exported = blob; return 'blob:zz-test'; };
  win.HTMLAnchorElement.prototype.click = function () {};
  const clickedAt = Date.now();
  try {
    /** @type {HTMLElement} */ ([...banner().querySelectorAll('button')].find((b) => b.textContent === 'Back up')).click();
    await sleep(100);
  } finally {
    win.URL.createObjectURL = realCreate;
    win.HTMLAnchorElement.prototype.click = realClick;
  }
  await sleep(300);
  const file = exported ? JSON.parse(await exported.text()) : null;
  check('"Back up" exports, then the reminder goes', !banner() && app.backup.last() >= clickedAt && settingsBadge()?.hasAttribute('hidden') !== false
    && !!file?.data?.layout && !Object.keys(file.data).some((k) => k.startsWith('meta/')),
  `banner: ${!!banner()}, last: ${app.backup.last() - clickedAt}ms after the click, badge hidden: ${settingsBadge()?.hasAttribute('hidden')}, keys: ${file ? Object.keys(file.data).join() : 'no file'}`);
  app.config.backupReminder = prevReminder;
  for (const k of ['lastBackup', 'backupSnooze', 'dataSince']) localStorage.removeItem(metaKey(k));
  app.backup.checkReminder();
  await sleep(100);

  // ── The app's own checks ──
  await appSmoke({ app, win, doc, $, check, sleep, byId, saved });

  check('no errors or security-policy violations', errors.length === 0, errors.join(' | '));

  // ── First launch seeds defaultLayout ──
  const fresh = document.createElement('iframe');
  fresh.src = '../index.html?test-id=zz-test-smoke-fresh';
  fresh.style.cssText = 'width:390px;height:400px;border:0';
  document.querySelector('.frame-wrap').append(fresh);
  await new Promise((res) => fresh.addEventListener('load', res));
  await sleep(400);
  const seeded = JSON.parse(localStorage.getItem('zz-test-smoke-fresh:layout') || 'null')?.data?.widgets || [];
  const expected = app.config.defaultLayout.length;
  check('first launch creates the default layout', seeded.length === expected && fresh.contentDocument.querySelectorAll('.widget').length === expected, `${seeded.length} saved`);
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
