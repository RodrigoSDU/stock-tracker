/*
 * DOM helpers.
 *
 * Build UI with h() instead of innerHTML: text is always inserted as text,
 * so user content can never inject markup or scripts.
 *
 *   h('button', { class: 'btn', onClick: save, 'aria-label': 'Save' }, 'Save')
 *
 * attrs:
 *   class     string or array (falsy entries skipped)
 *   style     object, e.g. { width: '20px' }
 *   dataset   object → data-* attributes
 *   onXxx     event listener (onClick → 'click')
 *   other     DOM property if one exists (value, checked, disabled...), else attribute
 * children: strings, numbers, nodes, arrays, null/false (skipped)
 */

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) setAttrs(el, attrs);
  append(el, children);
  return el;
}

export function setAttrs(el, attrs) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (v === false) {                       // false clears a property (spellcheck, disabled…) or omits an attribute
      if (!k.includes('-') && k in el) el[k] = false;
      continue;
    }
    if (k === 'innerHTML' || k === 'outerHTML') throw new Error('h(): innerHTML is not allowed; pass children instead.');
    if (k === 'class') el.className = Array.isArray(v) ? v.filter(Boolean).join(' ') : v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (!k.includes('-') && k in el) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

/** Remove all children. */
export function clear(el) {
  el.replaceChildren();
  return el;
}

const loadedCSS = new Set();

/**
 * Load a stylesheet once. From a widget module:
 *   loadCSS(new URL('./note.css', import.meta.url))
 */
export function loadCSS(href) {
  const url = String(href);
  if (loadedCSS.has(url)) return;
  loadedCSS.add(url);
  document.head.append(h('link', { rel: 'stylesheet', href: url }));
}

/** Vibrate briefly where supported. */
export function haptic(ms = 10) {
  if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ }
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
