import { tradingDay } from '../lib/history.js';

/*
 * The app's own end-to-end checks, run by tests/smoke.js after the
 * baseline's, against the same running app (a zz-test- namespace).
 * Only made-up holdings: never put real data in tests.
 *
 * @param {{ app: any, win: any, doc: Document, $: (sel: string) => any,
 *   check: (name: string, cond: any, detail?: string) => void,
 *   sleep: (ms: number) => Promise<void>, byId: (id: string) => any, saved: () => any[] }} t
 */
export default async function appSmoke(t) {
  const { app, win, doc, $, check, sleep } = t;
  const ID = app.config.id;
  const savedLots = () => JSON.parse(localStorage.getItem(`${ID}:data/lots`) || 'null')?.data || [];
  const sheetTop = () => [...doc.querySelectorAll('.sheet')].at(-1);
  const fill = (sheet, values) => {
    const inputs = [...sheet.querySelectorAll('.lf input')];
    for (const [i, v] of values.entries()) {
      if (v === null) continue;
      inputs[i].value = v;
      inputs[i].dispatchEvent(new win.Event('input', { bubbles: true }));
    }
  };
  const clickAction = (sheet, text) => /** @type {HTMLElement} */ ([...sheet.querySelectorAll('.sheet-actions button')].find((b) => b.textContent.trim() === text)).click();

  // ── Holdings: add, check input, edit, delete ──
  const hl = app.widgets.add('holdings');
  await sleep(450);
  const hlEl = /** @type {HTMLElement} */ ($(`[data-id="${hl.id}"]`));
  check('holdings starts empty with an add button', !hlEl.querySelector('.hl-empty').hasAttribute('hidden') && hlEl.querySelectorAll('.hl-row').length === 0);

  /** @type {HTMLElement} */ (hlEl.querySelector('[aria-label="Add a stock"]')).click();
  await sleep(300);
  let sheet = sheetTop();
  fill(sheet, ['not a ticker', '0', 'abc', null, null]);
  clickAction(sheet, 'Add');
  await sleep(100);
  const errs = [...sheet.querySelectorAll('.lf-error')].map((e) => e.textContent).filter(Boolean);
  check('the form refuses bad input and says why', errs.length === 3 && savedLots().length === 0 && sheet.isConnected
    && sheet.querySelectorAll('[aria-invalid]').length === 3, errs.join(' | '));

  fill(sheet, ['zzzt', '10', '150', '2026-01-15', 'test buy']);
  await sleep(50);
  const preview = sheet.querySelector('.lf-total').textContent;
  clickAction(sheet, 'Add');
  await sleep(500);
  /** @type {HTMLElement} */ (hlEl.querySelector('[aria-label="Add a stock"]')).click();
  await sleep(300);
  sheet = sheetTop();
  fill(sheet, ['ZZZT', '5', '180', '', '']);
  // Switch to entering the total: what's typed is converted (5 × $180 = $900)
  /** @type {HTMLElement} */ ([...sheet.querySelectorAll('.lf-mode .seg-btn')].find((b) => b.textContent === 'Total')).click();
  await sleep(50);
  const costIn = /** @type {HTMLInputElement} */ (sheet.querySelectorAll('.lf input')[2]);
  check('switching to a total converts the amount', costIn.value === '900' && /Total paid/.test(sheet.textContent)
    && sheet.querySelector('.lf-total').textContent === '$900.00 for 5 shares = $180.00 each', `${costIn.value} | ${sheet.querySelector('.lf-total').textContent}`);
  fill(sheet, [null, null, '900.10', null, null]);
  clickAction(sheet, 'Add');
  await sleep(500);
  const lots = savedLots();
  check('adding buys saves them; a total is kept exactly', lots.length === 2 && lots[0].symbol === 'ZZZT' && lots[0].shares === 10 && lots[0].price === 150
    && lots[0].note === 'test buy' && preview === '10 × $150.00 = $1,500.00' && lots[0].total === null
    && lots[1].total === 900.1 && lots[1].price === 180.02, JSON.stringify(lots));
  // Put the cost back to the exact $180 a share the checks below expect, through the form in total mode
  /** @type {HTMLElement} */ (hlEl.querySelector('[aria-label="Add a stock"]')).click();
  await sleep(300);
  check('the form remembers total mode', /Total paid/.test(sheetTop().textContent));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(300);
  localStorage.removeItem(`${ID}:app/costMode`);
  app.portfolio.lots.update(lots[1].id, { total: 900, price: 180 });
  await sleep(300);
  const rows = hlEl.querySelectorAll('.hl-row');
  check('two buys of one stock make one position', rows.length === 1 && rows[0].querySelector('.hl-symbol').textContent === 'ZZZT'
    && /15 sh · avg \$160\.00/.test(rows[0].textContent) && rows[0].querySelector('.hl-value').textContent === '$2,400.00'
    && hlEl.querySelector('.hl-total-value').textContent === '$2,400.00', rows[0]?.textContent);

  // Full screen: the buys, edit one
  /** @type {HTMLElement} */ (rows[0]).click();
  await sleep(400);
  const x = doc.querySelector('.sheet-expanded');
  const lotBtns = x?.querySelectorAll('.hl-x-lot') || [];
  check('the full view lists each buy', lotBtns.length === 2 && /2026-01-15/.test(lotBtns[0].textContent) && /No date/.test(lotBtns[1].textContent));
  /** @type {HTMLElement} */ (lotBtns[0]).click();
  await sleep(300);
  sheet = sheetTop();
  fill(sheet, [null, '20', null, null, null]);
  clickAction(sheet, 'Save');
  await sleep(500);
  check('editing a buy updates everything', savedLots().find((l) => l.price === 150)?.shares === 20
    && /25 sh · avg \$156\.00/.test(hlEl.querySelector('.hl-row').textContent)
    && /25 shares/.test(doc.querySelector('.sheet-expanded .hl-x-pos-sum')?.textContent || ''));

  // Delete one, with a confirmation
  /** @type {HTMLElement} */ (doc.querySelectorAll('.sheet-expanded .hl-x-lot')[1]).click();
  await sleep(300);
  clickAction(sheetTop(), 'Delete');
  await sleep(300);
  clickAction(sheetTop(), 'Delete');   // the confirmation
  await sleep(500);
  check('deleting a buy asks first, then removes it', savedLots().length === 1 && /20 sh/.test(hlEl.querySelector('.hl-row').textContent));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);

  // ── Portfolio summary and stat tiles, before and after prices ──
  // Made-up prices through the test hook (live prices come from the price service).
  const pf = app.widgets.add('portfolio');
  const st = app.widgets.add('stat', { props: { source: 'portfolio-value', label: '', format: 'currency', better: 'up' } });
  await sleep(450);
  const pfEl = /** @type {HTMLElement} */ ($(`[data-id="${pf.id}"]`));
  const stEl = /** @type {HTMLElement} */ ($(`[data-id="${st.id}"]`));
  check('portfolio shows the cost until there are prices', pfEl.querySelector('.pf-value').textContent === '$3,000.00'
    && /Set up live prices/.test(pfEl.textContent) && /Waiting for data/.test(stEl.textContent), pfEl.textContent);
  app.portfolio.setQuotes({ ZZZT: { price: 200, prevClose: 190, at: Date.now() } });
  await sleep(450);
  check('with prices: value, today and total gain', pfEl.querySelector('.pf-value').textContent === '$4,000.00'
    && /Today\+\$200\.00\+5\.26%/.test(pfEl.textContent) && /Total gain\+\$1,000\.00\+33\.33%/.test(pfEl.textContent)
    && pfEl.querySelector('.pf-metric.is-up') !== null, pfEl.textContent);
  check('a stat tile follows the portfolio value', stEl.querySelector('.st-value').textContent === '$4,000.00'
    && stEl.querySelector('.st-label').textContent === 'Portfolio value', stEl.textContent);
  check('holdings rows show value and gain', /\$4,000\.00/.test(hlEl.querySelector('.hl-row').textContent)
    && hlEl.querySelector('.hl-row .is-up')?.textContent === '+$1,000.00 (+33.33%)', hlEl.querySelector('.hl-row').textContent);
  app.portfolio.setQuotes({ ZZZT: { price: 120, prevClose: 130, at: Date.now() } });
  await sleep(450);
  check('losses read as losses', /Total gain−\$600\.00−20\.00%/.test(pfEl.textContent) && pfEl.querySelector('.pf-metric.is-down') !== null, pfEl.textContent);

  // Picking a source in a stat tile's settings takes its label and format
  const st2 = app.widgets.add('stat');
  await sleep(450);
  /** @type {HTMLElement} */ ($(`[data-id="${st2.id}"] .widget-cfg`)).click();
  await sleep(300);
  const sel = /** @type {HTMLSelectElement} */ (sheetTop().querySelector('select'));
  sel.value = 'portfolio-gain-pct';
  sel.dispatchEvent(new win.Event('change', { bubbles: true }));
  await sleep(450);
  const st2p = app.widgets.get(st2.id).props;
  check('choosing a portfolio source sets the tile up', st2p.source === 'portfolio-gain-pct' && st2p.format === 'percent' && st2p.label === ''
    && /Total gain \(%\)/.test($(`[data-id="${st2.id}"] .st-label`).textContent) && /[−-]20%/.test($(`[data-id="${st2.id}"] .st-value`).textContent),
  `${JSON.stringify(st2p)} ${$(`[data-id="${st2.id}"]`).textContent}`);
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(300);

  // ── Backup reminder: on in this app, counted from the first stock ──
  check('backup reminder is on, and stocks count as data', app.config.backupReminder.days > 0 && app.config.backupReminder.hasData() === true
    && JSON.parse(localStorage.getItem(`${ID}:meta/dataSince`) || 'null')?.data > 0);

  // ── Value history and allocation (prices: ZZZT at $120, 20 shares, cost $3,000) ──
  const hist = app.portfolio.history;
  const today = tradingDay(Date.now());
  check('today’s value is saved once every stock has a price', hist.size === 1 && hist.all()[0].id === today
    && hist.all()[0].value === 2400 && hist.all()[0].cost === 3000, JSON.stringify(hist.all()));
  const hi = app.widgets.add('history');
  const al = app.widgets.add('allocation');
  await sleep(450);
  const hiEl = /** @type {HTMLElement} */ ($(`[data-id="${hi.id}"]`));
  const alEl = /** @type {HTMLElement} */ ($(`[data-id="${al.id}"]`));
  check('one saved day: the history says what comes next', /Today’s value is saved/.test(hiEl.textContent) && hiEl.querySelector('.hi-chart').hasAttribute('hidden'), hiEl.textContent);
  // An earlier day, made up: $2,000 worth, $2,500 paid. Since then: $500 added, market −$100.
  const earlier = new Date(Date.now() - 10 * 86_400_000);
  hist.add({ id: tradingDay(earlier.getTime()), value: 2000, cost: 2500 });
  await sleep(300);
  check('history: the gain leaves out money added', /Gain, past 3 months/.test(hiEl.textContent)
    && hiEl.querySelector('.hi-big').textContent === '−$100.00' && hiEl.querySelector('.hi-big.is-down') !== null
    && /Value \$2,400 · \+\$500 added/.test(hiEl.textContent) && !hiEl.querySelector('.hi-chart').hasAttribute('hidden')
    && hiEl.querySelectorAll('.hi-chart path').length >= 1, hiEl.textContent);
  /** @type {HTMLElement} */ ([...hiEl.querySelectorAll('.hi-range')].find((b) => b.textContent === '1M')).click();
  await sleep(450);
  check('history ranges', app.widgets.get(hi.id).props.range === '1m' && /Gain, past month/.test(hiEl.textContent)
    && hiEl.querySelector('.hi-range[aria-pressed="true"]')?.textContent === '1M', hiEl.textContent);
  check('allocation by value', /Allocation · value/.test(alEl.textContent) && /\$2,400/.test(alEl.querySelector('.chart-center').textContent)
    && /1 stock/.test(alEl.textContent), alEl.textContent);
  app.portfolio.setQuotes({});
  await sleep(450);
  check('allocation falls back to cost without prices; the history keeps its days', /Allocation · cost/.test(alEl.textContent)
    && /By cost until every stock has a price/.test(alEl.textContent) && /\$3,000/.test(alEl.querySelector('.chart-center').textContent)
    && hist.size === 2 && hist.get(today).value === 2400, alEl.textContent);
  // Clear history from the tile's settings (asks first)
  /** @type {HTMLElement} */ ($(`[data-id="${hi.id}"] .widget-cfg`)).click();
  await sleep(300);
  /** @type {HTMLElement} */ ([...sheetTop().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear history')).click();
  await sleep(300);
  check('clearing history asks first', hist.size === 2 && /2 saved days will be deleted/.test(sheetTop().textContent), sheetTop().textContent);
  clickAction(sheetTop(), 'Clear');
  await sleep(300);
  check('history cleared', hist.size === 0, String(hist.size));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(300);
  app.widgets.remove(hi.id);
  app.widgets.remove(al.id);
  await sleep(300);

  // ── Live prices. Finnhub is replaced by a fake here: no request leaves the test. ──
  const calls = [];
  let httpStatus = 200;
  const fake = {
    ZZZT: { c: 150, d: 10, dp: 7.14, h: 151, l: 140, o: 141, pc: 140, t: 1796913000 },
    ZZZW: { c: 50, d: -2, dp: -3.85, h: 53, l: 49, o: 52, pc: 52, t: 1796913000 },
  };
  const realFetch = win.fetch;
  win.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const sym = new URL(String(url)).searchParams.get('symbol');
    const body = httpStatus === 200 ? (fake[sym] || { c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 }) : { error: 'Invalid API key.' };
    return new win.Response(JSON.stringify(body), { status: httpStatus, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    check('without a key: no requests, and a way to set prices up', calls.length === 0 && /Set up live prices/.test(pfEl.querySelector('.pf-setup')?.textContent || '')
      && !!doc.querySelector('[aria-label="Refresh"]'), pfEl.textContent);

    // A key Finnhub rejects: the sheet says so and keeps nothing
    /** @type {HTMLElement} */ (pfEl.querySelector('.pf-setup')).click();
    await sleep(300);
    let ps = sheetTop();
    const keyInput = /** @type {HTMLInputElement} */ (ps.querySelector('#ps-key'));
    keyInput.value = 'zztestrejected0000';
    httpStatus = 401;
    clickAction(ps, 'Save and test');
    await sleep(400);
    check('a rejected key is not saved', /didn’t accept/.test(ps.querySelector('.lf-error').textContent) && ps.isConnected
      && !app.getAppSetting('finnhubKey'), ps.querySelector('.lf-error').textContent);

    // A good key: saved, prices fetched
    httpStatus = 200;
    keyInput.value = 'zztestkey000000000';
    calls.length = 0;
    clickAction(ps, 'Save and test');
    await sleep(800);
    const req = calls.at(-1);
    const u = req ? new URL(req.url) : null;
    check('requests go only to Finnhub, with just the ticker and key, no cookies or referrer',
      calls.length >= 2 && calls.every((c) => new URL(c.url).origin === 'https://finnhub.io' && new URL(c.url).pathname === '/api/v1/quote')
      && [...u.searchParams.keys()].join() === 'symbol,token' && u.searchParams.get('symbol') === 'ZZZT'
      && req.init?.credentials === 'omit' && req.init?.referrerPolicy === 'no-referrer', calls.map((c) => c.url.replace(/token=[^&]+/, 'token=…')).join(' '));
    check('with a key: live value, today and gain', !ps.isConnected && app.getAppSetting('finnhubKey') === 'zztestkey000000000'
      && pfEl.querySelector('.pf-value').textContent === '$3,000.00' && /Today\+\$200\.00/.test(pfEl.textContent), pfEl.textContent);

    // A ticker Finnhub doesn't know
    /** @type {HTMLElement} */ (hlEl.querySelector('[aria-label="Add a stock"]')).click();
    await sleep(300);
    sheet = sheetTop();
    fill(sheet, ['ZZZU', '1', '1', '', '']);
    clickAction(sheet, 'Add');
    await sleep(800);
    check('an unknown ticker is pointed out', calls.some((c) => /symbol=ZZZU/.test(c.url))
      && /no price: check ticker/.test([...hlEl.querySelectorAll('.hl-row')].find((r) => /ZZZU/.test(r.textContent))?.textContent || '')
      && /No price for ZZZU/.test(pfEl.textContent), pfEl.textContent);

    // ── Watchlist: a ticker you don't own gets a price too ──
    const wl = app.widgets.add('watchlist');
    await sleep(450);
    const wlEl = /** @type {HTMLElement} */ ($(`[data-id="${wl.id}"]`));
    check('watchlist starts empty', /Add tickers to follow their price/.test(wlEl.textContent) && wlEl.querySelectorAll('.wl-row').length === 0, wlEl.textContent);
    /** @type {HTMLElement} */ (wlEl.querySelector('[aria-label="Watch a ticker"]')).click();
    await sleep(300);
    sheet = sheetTop();
    const wIn = /** @type {HTMLInputElement} */ (sheet.querySelector('input'));
    wIn.value = 'zzzt zz';
    wIn.dispatchEvent(new win.Event('input', { bubbles: true }));
    clickAction(sheet, 'Add');
    await sleep(100);
    check('watchlist refuses a bad ticker', sheet.isConnected && /Enter a US ticker/.test(sheet.textContent) && app.portfolio.watchlist.size === 0);
    wIn.value = 'zzzw';
    wIn.dispatchEvent(new win.Event('input', { bubbles: true }));
    clickAction(sheet, 'Add');
    await sleep(800);
    const wRow = () => /** @type {HTMLElement | undefined} */ ([...wlEl.querySelectorAll('.wl-row')].find((r) => /ZZZW/.test(r.textContent)));
    check('a watched ticker is fetched and shown with today’s move', !sheet.isConnected && app.portfolio.watchlist.all()[0]?.symbol === 'ZZZW'
      && calls.some((c) => /symbol=ZZZW/.test(c.url)) && /\$50\.00/.test(wRow()?.textContent || '') && wRow()?.querySelector('.wl-move.is-down')?.textContent === '−3.85%'
      && !/ZZZW/.test(pfEl.textContent) && hlEl.querySelectorAll('.hl-row').length === 2, wlEl.textContent);
    app.widgets.update(wl.id, { include: 'all' });
    await sleep(300);
    check('“Watchlist + my stocks” adds the stocks you own', /ZZZT/.test(wlEl.textContent) && wlEl.querySelectorAll('.wl-row').length === 3, wlEl.textContent);
    wRow().click();
    await sleep(300);
    sheet = sheetTop();
    check('ticker details', /Previous close\$52\.00/.test(sheet.textContent), sheet.textContent);
    clickAction(sheet, 'Remove');
    await sleep(300);
    check('removed from the watchlist', app.portfolio.watchlist.size === 0 && !wRow());
    app.widgets.remove(wl.id);
    await sleep(200);

    // The key stops working: a clear message, the last prices stay
    httpStatus = 401;
    await app.portfolio.refreshPrices({ force: true });
    await sleep(200);
    check('a rejected key later: message, last prices kept', /didn’t accept the key/.test(pfEl.textContent) && pfEl.querySelector('.pf-value').textContent === '$3,000.00', pfEl.textContent);
  } finally {
    win.fetch = realFetch;
    app.setAppSetting('finnhubKey', '');
    await sleep(200);
  }
}
