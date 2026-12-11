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
import { validateLot, shareCount, sharePrice, money } from './portfolio.js';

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
  const fields = {
    symbol: input('Ticker', {
      value: lot?.symbol || symbol, placeholder: 'AAPL', maxlength: 8,
      autocapitalize: 'characters', enterkeyhint: 'next',
      onInput: (e) => { e.target.value = e.target.value.toUpperCase(); },
    }, 'US stocks and ETFs.'),
    shares: input('Shares', { value: lot ? String(lot.shares) : '', placeholder: '10', inputmode: 'decimal', enterkeyhint: 'next' }),
    price: input('Price paid per share ($)', { value: lot ? String(lot.price) : '', placeholder: '182.50', inputmode: 'decimal', enterkeyhint: 'next' }),
    date: input('Date bought', { type: 'date', value: lot ? lot.date : today, max: today }, 'Optional.'),
    note: input('Note', { value: lot?.note || '', placeholder: 'Optional', maxlength: 200, enterkeyhint: 'done' }),
  };
  const total = h('p', { class: 'lf-total', 'aria-live': 'polite' });
  const showTotal = () => {
    const { lot: l } = validateLot(read(), today);
    total.textContent = l ? `${shareCount(l.shares)} × ${sharePrice(l.price)} = ${money(l.shares * l.price)}` : '';
  };
  const read = () => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.el.value]));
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
  }, fields.symbol.wrap, h('div', { class: 'lf-pair' }, fields.shares.wrap, fields.price.wrap), fields.date.wrap, fields.note.wrap, total,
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
