/*
 * Small popup menu (right-click menus, "more" buttons).
 *
 *   openMenu({ x, y, items: [
 *     { label: 'Duplicate', icon: 'copy', onClick },
 *     { label: 'Delete', icon: 'trash', danger: true, disabled: locked, onClick },
 *     null,                                   // separator
 *   ] })
 *
 * Closes on a pick, a click outside, Escape, scrolling or resizing.
 * Arrow keys / Home / End move between items; focus returns where it was.
 */

import { h } from './dom.js';
import { icon } from './icons.js';

let current = null;

export function closeMenu() {
  current?.close();
}

/**
 * @param {{ x: number, y: number, items: ({ label: string, icon?: string, danger?: boolean, disabled?: boolean, onClick: () => void } | null)[], label?: string }} opts
 */
export function openMenu({ x, y, items, label = 'Menu' }) {
  closeMenu();
  const returnFocus = /** @type {HTMLElement | null} */ (document.activeElement);

  const buttons = [];
  const menu = h('div', { class: 'menu', role: 'menu', 'aria-label': label },
    items.map((it) => {
      if (!it) return h('div', { class: 'menu-sep', role: 'separator' });
      const b = h('button', {
        class: ['menu-item', it.danger && 'menu-item-danger'], type: 'button', role: 'menuitem',
        disabled: !!it.disabled, tabindex: '-1',
        onClick: () => { close(); it.onClick(); },
      }, it.icon && icon(it.icon, { size: 16 }), h('span', null, it.label));
      buttons.push(b);
      return b;
    }));

  (document.getElementById('overlay-root') || document.body).append(menu);

  // Keep it on screen.
  const r = menu.getBoundingClientRect();
  const left = Math.min(Math.max(8, x), innerWidth - r.width - 8);
  const top = y + r.height > innerHeight - 8 ? Math.max(8, y - r.height) : y;
  menu.style.transform = `translate(${left}px, ${top}px)`;
  requestAnimationFrame(() => menu.classList.add('open'));

  const enabled = () => buttons.filter((b) => !b.disabled);
  enabled()[0]?.focus({ preventScroll: true });

  const onKey = (e) => {
    const list = enabled();
    const i = list.indexOf(/** @type {any} */ (document.activeElement));
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); list.at(-1)?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
  };
  const onDown = (e) => { if (!menu.contains(e.target)) close(false); };
  const onAway = () => close(false);

  addEventListener('keydown', onKey, true);
  addEventListener('pointerdown', onDown, true);
  addEventListener('scroll', onAway, { passive: true, capture: true });
  addEventListener('resize', onAway);
  addEventListener('blur', onAway);

  let closed = false;
  function close(restoreFocus = true) {
    if (closed) return;
    closed = true;
    current = null;
    removeEventListener('keydown', onKey, true);
    removeEventListener('pointerdown', onDown, true);
    removeEventListener('scroll', onAway, { capture: true });
    removeEventListener('resize', onAway);
    removeEventListener('blur', onAway);
    menu.remove();
    if (restoreFocus && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }

  current = { close };
  return current;
}

export const isMenuOpen = () => !!current;
