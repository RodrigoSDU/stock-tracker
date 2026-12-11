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
  clickAction(sheet, 'Add');
  await sleep(500);
  const lots = savedLots();
  check('adding buys saves them', lots.length === 2 && lots[0].symbol === 'ZZZT' && lots[0].shares === 10 && lots[0].price === 150
    && lots[0].note === 'test buy' && preview === '10 × $150.00 = $1,500.00', JSON.stringify(lots));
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
    && /No prices yet/.test(pfEl.textContent) && /Waiting for data/.test(stEl.textContent), pfEl.textContent);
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
  app.portfolio.setQuotes({});
}
