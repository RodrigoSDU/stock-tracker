/*
 * Link: sample widget. A tile that opens a website in a new tab.
 *
 * Safety: only http(s) URLs are saved (see normalizeUrl in link-data.js),
 * links open with rel="noopener noreferrer" (the site gets no handle on the
 * app and no referrer), and no favicon is fetched: that would contact the
 * site on every load and need a looser img-src in the CSP, so a letter
 * badge stands in for it.
 */

import { h, loadCSS } from '../../core/ui/dom.js';
import { icon } from '../../core/ui/icons.js';
import { field } from '../../core/ui/form.js';
import { normalizeUrl, hostOf, initial, colorSlot } from './link-data.js';

loadCSS(new URL('./link.css', import.meta.url));

/** @type {import('../../core/types.js').WidgetDef} */
export default {
  type: 'link',
  name: 'Link',
  description: 'Opens a website.',
  icon: 'link',
  size: { w: 2, h: 1, minW: 1, minH: 1, maxW: 4, maxH: 2 },
  resizable: true,
  defaults: () => ({ url: '', title: '', note: '' }),

  mount(el, ctx) {
    const badge = h('span', { class: 'lk-badge', 'aria-hidden': 'true' });
    const title = h('span', { class: 'lk-title' });
    const host = h('span', { class: 'lk-host' });
    const note = h('span', { class: 'lk-note' });
    const go = h('span', { class: 'lk-go', 'aria-hidden': 'true' }, icon('external', { size: 15 }));
    const a = h('a', { class: 'lk', target: '_blank', rel: 'noopener noreferrer' },
      badge, h('span', { class: 'lk-text' }, title, host, note), go);
    const empty = h('div', { class: 'lk-empty' },
      icon('link', { size: 18 }),
      h('span', null, 'No link yet. Set one in its settings.'));
    el.append(a, empty);

    const render = (p) => {
      const url = normalizeUrl(p.url);   // re-checked on every render, also for imported layouts
      a.hidden = !url;
      empty.hidden = !!url;
      if (!url) { a.removeAttribute('href'); return; }
      const hst = hostOf(url);
      const name = p.title || hst;
      a.href = url;
      a.setAttribute('aria-label', `${name} (opens ${hst} in a new tab)`);
      a.title = url;
      badge.textContent = initial(name);
      badge.style.setProperty('--lk-color', `var(--chart-${colorSlot(hst) + 1})`);
      title.textContent = name;
      host.textContent = hst;
      host.hidden = !p.title;   // no title: the host already is the title
      note.textContent = p.note;
      note.hidden = !p.note;
    };
    render(ctx.props);
    return { update: render };
  },

  settings(ctx) {
    const p = ctx.props;
    const url = field({
      label: 'Web address', type: 'url', value: p.url, placeholder: 'example.com',
      hint: 'http:// or https:// only.',
      attrs: { inputMode: 'url', autocapitalize: 'off' },
      onChange: (v) => {
        const ok = normalizeUrl(v);
        hint.textContent = ok || !v.trim() ? 'http:// or https:// only.' : 'That doesn’t look like a web address (http:// or https://).';
        hint.classList.toggle('warn-text', !ok && !!v.trim());
        if (ok) { ctx.update({ url: ok }); input.value = ok; }
        else if (!v.trim()) ctx.update({ url: '' });
      },
    });
    const input = /** @type {HTMLInputElement} */ (url.querySelector('input'));
    const hint = /** @type {HTMLElement} */ (url.querySelector('.form-hint'));
    return h('div', null,
      url,
      field({ label: 'Title', value: p.title, placeholder: 'Defaults to the site name', onInput: (v) => ctx.update({ title: v.trim() }) }),
      field({ label: 'Note', value: p.note, placeholder: 'Optional, shown on bigger tiles', onInput: (v) => ctx.update({ note: v.trim() }) }));
  },
};
