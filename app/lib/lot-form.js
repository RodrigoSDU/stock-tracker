/*
 * The "Add a stock" / "Edit buy" sheet: ticker, shares, price paid, date, note.
 * Checks the input with validateLot() and saves to the lots collection.
 */

import { h } from '../../core/ui/dom.js';
import { openSheet } from '../../core/ui/sheet.js';
import { button } from '../../core/ui/form.js';
import { confirmDialog } from '../../core/ui/confirm.js';
import { toast } from '../../core/ui/toast.js';
import { lots, todayKey } from './store.js';
import { validateLot, shareCount, sharePrice, money, parseShares, parsePrice, parseTotal } from './portfolio.js';
import { scoped } from '../../core/storage.js';

const store = scoped('app');
const LABELS = { share: 'Price paid per share ($)', total: 'Total paid ($)' };
const HOLDERS = { share: '182.50', total: '1825.00' };
/** Trim a computed amount for the input: 1825 → "1825", 33.333333 → "33.3333". */
const plain = (n, dp) => String(Math.round(n * 10 ** dp) / 10 ** dp);

let uid = 0;

/** A labelled input with a line for its error message. */
export function input(label, attrs, hint = '') {
  const id = `lf-${++uid}`;
  const el = /** @type {HTMLInputElement} */ (h('input', { id, class: 'input', autocomplete: 'off', spellcheck: false, ...attrs }));
  const error = h('div', { class: 'lf-error', id: `${id}-err`, role: 'alert' });
  const wrap = h('div', { class: 'form-field' },
    h('label', { class: 'form-label', for: id }, label), el,
    hint ? h('div', { class: 'form-hint' }, hint) : null, error);
  const setError = (msg) => {
    error.textContent = msg || '';
    el.toggleAttribute('aria-invalid', !!msg);
    if (msg) el.setAttribute('aria-describedby', error.id); else el.removeAttribute('aria-describedby');
  };
  return { wrap, el, setError };
}

/**
 * Open the sheet.
 * @param {{ lot?: any, symbol?: string }} [opts]  lot: edit that buy; symbol: prefill the ticker
 */
export function openLotForm({ lot = null, symbol = '' } = {}) {
  const today = todayKey();
  // Per share or total: an edited buy keeps the way it was entered; a new one uses the last choice.
  let mode = lot ? (Number.isFinite(lot.total) ? 'total' : 'share') : (store.get('costMode', 'share') === 'total' ? 'total' : 'share');
  const fields = {
    symbol: input('Ticker', {
      value: lot?.symbol || symbol, placeholder: 'AAPL', maxlength: 8,
      autocapitalize: 'characters', enterkeyhint: 'next',
      onInput: (e) => { e.target.value = e.target.value.toUpperCase(); },
    }, 'US stocks and ETFs.'),
    shares: input('Shares', { value: lot ? String(lot.shares) : '', placeholder: '10', inputmode: 'decimal', enterkeyhint: 'next' }),
    price: input(LABELS[mode], { value: lot ? String(mode === 'total' ? lot.total : lot.price) : '', placeholder: HOLDERS[mode], inputmode: 'decimal', enterkeyhint: 'next' }),
    date: input('Date bought', { type: 'date', value: lot ? lot.date : today, max: today }, 'Optional.'),
    note: input('Note', { value: lot?.note || '', placeholder: 'Optional', maxlength: 200, enterkeyhint: 'done' }),
  };
  const total = h('p', { class: 'lf-total', 'aria-live': 'polite' });
  const showTotal = () => {
    const { lot: l } = validateLot(read(), today);
    total.textContent = !l ? ''
      : mode === 'total' ? `${money(l.total)} for ${shareCount(l.shares)} ${l.shares === 1 ? 'share' : 'shares'} = ${sharePrice(l.price)} each`
        : `${shareCount(l.shares)} × ${sharePrice(l.price)} = ${money(l.shares * l.price)}`;
  };
  const read = () => ({ ...Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.el.value])), mode });

  // The switch: converts what's typed when the share count is known.
  const modeBtns = /** @type {HTMLButtonElement[]} */ (['share', 'total'].map((m) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(m === mode),
    onClick: () => setMode(m),
  }, m === 'share' ? 'Per share' : 'Total')));
  const setMode = (m) => {
    if (m === mode) return;
    const shares = parseShares(fields.shares.el.value);
    const amount = mode === 'share' ? parsePrice(fields.price.el.value) : parseTotal(fields.price.el.value);
    if (shares && amount !== null) fields.price.el.value = m === 'total' ? plain(shares * amount, 2) : plain(amount / shares, 4);
    mode = m;
    store.set('costMode', m);
    for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.textContent === (m === 'share' ? 'Per share' : 'Total')));
    fields.price.wrap.querySelector('label').textContent = LABELS[m];
    fields.price.el.placeholder = HOLDERS[m];
    fields.price.setError('');
    showTotal();
  };
  const modeSwitch = h('div', { class: 'lf-mode', role: 'group', 'aria-label': 'Cost entered as' }, h('span', { class: 'lf-mode-label' }, 'Enter the cost'), h('div', { class: 'segmented' }, modeBtns));
  for (const f of Object.values(fields)) f.el.addEventListener('input', () => { f.setError(''); showTotal(); });

  const save = () => {
    const result = validateLot(read(), today);
    for (const [k, f] of Object.entries(fields)) f.setError(result.errors?.[k]);
    if (result.errors) {
      fields[Object.keys(result.errors)[0]].el.focus();
      return;
    }
    if (lot) lots.update(lot.id, result.lot);
    else lots.add(result.lot);
    sheet.close();
    toast(lot ? 'Buy updated' : `${result.lot.symbol} added`);
  };

  const form = h('form', {
    class: 'lf', novalidate: true,
    onSubmit: (e) => { e.preventDefault(); save(); },
  }, fields.symbol.wrap, modeSwitch, h('div', { class: 'lf-pair' }, fields.shares.wrap, fields.price.wrap), fields.date.wrap, fields.note.wrap, total,
  h('button', { type: 'submit', hidden: true, tabindex: -1 }));   // Enter submits

  const actions = [
    lot && button({
      label: 'Delete', iconName: 'trash', variant: 'danger',
      onClick: async () => {
        const ok = await confirmDialog({
          title: 'Delete this buy?',
          message: `${shareCount(lot.shares)} ${lot.symbol} at ${sharePrice(lot.price)}${lot.date ? `, ${lot.date}` : ''}.`,
          confirmText: 'Delete', danger: true,
        });
        if (!ok) return;
        lots.remove(lot.id);
        sheet.close();
        toast('Buy deleted');
      },
    }),
    button({ label: lot ? 'Save' : 'Add', variant: 'primary', onClick: save }),
  ].filter(Boolean);

  const sheet = openSheet({ title: lot ? `Edit ${lot.symbol} buy` : 'Add a stock', content: form, actions, className: 'lf-sheet' });
  showTotal();
  queueMicrotask(() => (lot ? fields.shares.el : symbol ? fields.shares.el : fields.symbol.el).focus());
  return sheet;
}
