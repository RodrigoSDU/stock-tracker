/*
 * "Set up live prices": how to get a free Finnhub key, and a place to paste it.
 * The key is checked with one quote request before it's saved.
 */

import { h } from '../../core/ui/dom.js';
import { openSheet } from '../../core/ui/sheet.js';
import { button } from '../../core/ui/form.js';
import { toast } from '../../core/ui/toast.js';
import { setAppSetting } from '../../core/settings.js';
import { prefs } from '../../core/state.js';
import { fetchQuote, KEY_SETTING } from './prices.js';
import { heldSymbols } from './live.js';
import { plausibleKey } from './market.js';

export function openPriceSetup() {
  const current = String(prefs.get().app?.[KEY_SETTING] ?? '');
  const input = /** @type {HTMLInputElement} */ (h('input', {
    id: 'ps-key', class: 'input', type: 'password', value: current, placeholder: 'Paste your key',
    autocomplete: 'off', spellcheck: false, autocapitalize: 'off', enterkeyhint: 'done',
    onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } },
    onInput: () => { error.textContent = ''; },
  }));
  const show = h('button', {
    class: 'btn ps-show', type: 'button', 'aria-pressed': 'false',
    onClick: () => {
      const on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      show.setAttribute('aria-pressed', String(on));
      show.textContent = on ? 'Hide' : 'Show';
    },
  }, 'Show');
  const error = h('div', { class: 'lf-error', role: 'alert' });

  const content = h('div', { class: 'ps' },
    h('p', { class: 'ps-intro' }, 'Prices come from Finnhub. Its free plan covers US stocks; you need your own key.'),
    h('ol', { class: 'ps-steps' },
      h('li', null, 'Create a free account at ',
        h('a', { href: 'https://finnhub.io/register', target: '_blank', rel: 'noopener noreferrer' }, 'finnhub.io'), '.'),
      h('li', null, 'Copy the API key shown on your Finnhub dashboard.'),
      h('li', null, 'Paste it below.')),
    h('div', { class: 'form-field' },
      h('label', { class: 'form-label', for: 'ps-key' }, 'Finnhub API key'),
      h('div', { class: 'ps-row' }, input, show),
      error),
    h('p', { class: 'form-hint ps-privacy' },
      'The key stays on this device and is sent only to finnhub.io. Backups never include it. ',
      'Only ticker symbols are sent; your share counts and prices stay here.'));

  let busy = false;
  const saveBtn = button({ label: 'Save and test', variant: 'primary', onClick: () => save() });
  const save = async () => {
    if (busy) return;
    const key = input.value.trim();
    if (!plausibleKey(key)) { error.textContent = 'That doesn’t look like a Finnhub key (letters and digits).'; input.focus(); return; }
    busy = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Testing…';
    try {
      await fetchQuote(heldSymbols()[0] || 'SPY', key);   // one request: does the key work?
      setAppSetting(KEY_SETTING, key);
      sheet.close();
      toast('Live prices are on');
    } catch (err) {
      error.textContent = err?.status === 401 || /api key/i.test(err?.message || '')
        ? 'Finnhub didn’t accept this key. Check that it was copied whole.'
        : `Couldn’t check the key: ${err?.message || 'unknown error'}`;
    } finally {
      busy = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save and test';
    }
  };

  const actions = [
    current && button({
      label: 'Remove key', iconName: 'trash', variant: 'danger',
      onClick: () => { setAppSetting(KEY_SETTING, ''); sheet.close(); toast('Live prices are off. The last prices stay until you add a key again.'); },
    }),
    saveBtn,
  ].filter(Boolean);

  const sheet = openSheet({ title: 'Live prices', content, actions, className: 'ps-sheet' });
  queueMicrotask(() => input.focus());
  return sheet;
}
