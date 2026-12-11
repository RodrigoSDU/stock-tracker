/*
 * Watchlist: live price and today's change for tickers you follow,
 * optionally with the stocks you own too (a ticker tile).
 * Tap a row for its details: add a buy, or take it off the watchlist.
 */

import { h, loadCSS, append } from '../../../core/ui/dom.js';
import { icon } from '../../../core/ui/icons.js';
import { segmented } from '../../../core/ui/form.js';
import { openSheet } from '../../../core/ui/sheet.js';
import { toast } from '../../../core/ui/toast.js';
import { sharePrice, percent, direction, money } from '../../lib/portfolio.js';
import { getQuotes, getStatus, subscribe, heldSymbols } from '../../lib/live.js';
import { refreshPrices } from '../../lib/prices.js';
import { openPriceSetup } from '../../lib/price-setup.js';
import { openLotForm, input } from '../../lib/lot-form.js';
import { watchlist, watchedSymbols, addWatch, removeWatch, MAX_WATCH } from '../../lib/watchlist.js';

loadCSS(new URL('./watchlist.css', import.meta.url));

const fill = (el, ...children) => { el.replaceChildren(); append(el, children); };
const time = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** Today's move for a quote: { amount, pct } or null. */
function dayMove(q) {
  if (!q?.price || !q.prevClose) return null;
  return { amount: q.price - q.prevClose, pct: (q.price - q.prevClose) / q.prevClose };
}

/** The sheet for adding a ticker. */
function openAdd() {
  const f = input('Ticker', {
    placeholder: 'AAPL', maxlength: 8, autocapitalize: 'characters', enterkeyhint: 'done',
    onInput: (e) => { e.target.value = e.target.value.toUpperCase(); f.setError(''); },
  }, `US stocks and ETFs. Up to ${MAX_WATCH}.`);
  const save = () => {
    const err = addWatch(f.el.value);
    if (err) { f.setError(err); f.el.focus(); return; }
    sheet.close();
    toast('Added to the watchlist');
  };
  const form = h('form', { class: 'lf', novalidate: true, onSubmit: (e) => { e.preventDefault(); save(); } },
    f.wrap, h('button', { type: 'submit', hidden: true, tabindex: -1 }));
  const sheet = openSheet({
    title: 'Watch a ticker',
    content: form,
    actions: [
      h('button', { class: 'btn', type: 'button', onClick: () => sheet.close() }, 'Cancel'),
      h('button', { class: 'btn btn-primary', type: 'button', onClick: save }, 'Add'),
    ],
  });
  requestAnimationFrame(() => f.el.focus());
}

/** Details for one ticker. */
function openDetails(symbol) {
  const q = getQuotes()[symbol];
  const move = dayMove(q);
  const watched = watchedSymbols().includes(symbol);
  const held = heldSymbols().includes(symbol);
  const row = (k, v) => h('div', { class: 'wl-d-row' }, h('span', null, k), h('strong', null, v));
  const sheet = openSheet({
    title: symbol,
    content: h('div', { class: 'wl-d' },
      q ? row('Price', sharePrice(q.price)) : h('p', { class: 'form-hint' }, 'No price yet.'),
      move ? row('Today', `${money(move.amount, { signed: true })} (${percent(move.pct)})`) : null,
      q?.prevClose ? row('Previous close', sharePrice(q.prevClose)) : null,
      q?.at ? row('As of', time(q.at)) : null,
      held ? h('p', { class: 'form-hint' }, 'You own this stock: see Holdings for your buys.') : null),
    actions: [
      watched ? h('button', {
        class: 'btn btn-danger', type: 'button',
        onClick: () => { removeWatch(symbol); sheet.close(); toast(`${symbol} removed from the watchlist`); },
      }, 'Remove') : null,
      h('button', { class: 'btn btn-primary', type: 'button', onClick: () => { sheet.close(); openLotForm({ symbol }); } }, 'Add a buy'),
    ].filter(Boolean),
  });
}

/** @type {import('../../../core/types.js').WidgetDef} */
export default {
  type: 'watchlist',
  name: 'Watchlist',
  description: 'Prices and today’s change for tickers you follow.',
  icon: 'stat',
  size: { w: 2, h: 2, minW: 2, minH: 1, maxW: 10, maxH: 8 },
  resizable: true,
  defaults: () => ({ include: 'watch' }),   // watch | all (watchlist and the stocks you own)

  mount(el, ctx) {
    const count = h('span', { class: 'wl-count' });
    const add = h('button', {
      class: 'wl-icon-btn', type: 'button', 'aria-label': 'Watch a ticker', title: 'Watch a ticker', onClick: openAdd,
    }, icon('plus', { size: 18 }));
    const list = h('ul', { class: 'wl-list' });
    const note = h('div', { class: 'wl-note' });
    el.append(h('div', { class: 'wl' }, h('div', { class: 'wl-head' }, h('span', { class: 'wl-title' }, 'Watchlist'), count, add), list, note));

    const render = () => {
      const watched = watchedSymbols();
      const held = heldSymbols();
      const symbols = ctx.props.include === 'all' ? [...new Set([...watched, ...held])] : watched;
      const quotes = getQuotes();
      const st = getStatus();
      count.textContent = symbols.length ? String(symbols.length) : '';
      fill(list, symbols.map((s) => {
        const q = quotes[s];
        const move = dayMove(q);
        const dir = move ? direction(Math.round(move.amount * 100) / 100) : 'flat';
        const right = q
          ? [h('span', { class: 'wl-price' }, sharePrice(q.price)), move ? h('span', { class: ['wl-move', `is-${dir}`] }, percent(move.pct)) : null]
          : [h('span', { class: 'wl-move' }, st.unknown.includes(s) ? 'no price: check ticker' : '—')];
        return h('li', null, h('button', {
          class: 'wl-row', type: 'button',
          'aria-label': `${s}${q ? `: ${sharePrice(q.price)}${move ? `, ${percent(move.pct)} today` : ''}` : ', no price'}. Details.`,
          onClick: () => openDetails(s),
        },
        h('span', { class: 'wl-symbol' }, s, held.includes(s) && ctx.props.include === 'all' ? h('span', { class: 'wl-owned', title: 'You own this' }, '•') : null),
        h('span', { class: 'wl-right' }, right)));
      }));
      list.hidden = !symbols.length;
      const setup = (text) => h('button', { class: 'wl-setup', type: 'button', onClick: () => openPriceSetup() }, text);
      fill(note,
        !symbols.length ? h('span', null, 'Add tickers to follow their price.')
          : st.state === 'nokey' && !symbols.some((s) => quotes[s]) ? setup('Set up live prices →')
            : st.state === 'error' ? h('span', { class: 'is-warn' }, st.message)
              : null);
      note.hidden = !note.childNodes.length;
    };
    render();
    ctx.onDestroy(subscribe(render));
    ctx.onDestroy(watchlist.subscribe(render));
    return { update: render, refresh: () => refreshPrices({ force: true }) };
  },

  settings(ctx) {
    return h('div', null,
      segmented({
        label: 'Show', value: ctx.props.include,
        hint: 'The watchlist is shared by all Watchlist tiles.',
        options: [{ value: 'watch', label: 'Watchlist' }, { value: 'all', label: 'Watchlist + my stocks' }],
        onChange: (v) => ctx.update({ include: v }),
      }));
  },
};
