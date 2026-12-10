/*
 * Bottom sheets (a centred dialog on wide screens).
 *
 *   const sheet = openSheet({ title: 'Edit', content: node, actions: [btn1, btn2], onClose })
 *   sheet.close()
 *
 * Close it by tapping the backdrop, pressing Escape, the × button, or swiping the grip down.
 */

import { h } from './dom.js';
import { icon } from './icons.js';

const stack = [];

function root() {
  return document.getElementById('overlay-root') || document.body;
}

/**
 * @param {{ title?: string, content?: any, actions?: any, onClose?: () => void, className?: string }} [opts]
 */
export function openSheet({ title = '', content = null, actions = null, onClose, className = '' } = {}) {
  const returnFocus = /** @type {HTMLElement | null} */ (document.activeElement);
  let closed = false;

  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onClick: () => close() }, icon('close'));
  const grip = h('div', { class: 'sheet-grip-area' }, h('div', { class: 'sheet-grip' }));
  const header = h('div', { class: 'sheet-header' }, h('h2', { class: 'sheet-title' }, title), closeBtn);
  const body = h('div', { class: 'sheet-body' }, content);
  const sheet = h('div', {
    class: ['sheet', className], role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog', tabindex: '-1',
  }, grip, header, body, actions && h('div', { class: 'sheet-actions' }, actions));
  const backdrop = h('div', { class: 'sheet-backdrop', onClick: () => close() });

  root().append(backdrop, sheet);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => { backdrop.classList.add('open'); sheet.classList.add('open'); sheet.focus({ preventScroll: true }); });

  // Swipe down on the grip/header to dismiss.
  const onDown = (e) => {
    if (e.target.closest('button')) return;
    const startY = e.clientY;
    let dy = 0;
    sheet.style.transition = 'none';
    const move = (ev) => { dy = Math.max(0, ev.clientY - startY); sheet.style.transform = `translateY(${dy}px)`; };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 90) close();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };
  grip.addEventListener('pointerdown', onDown);
  header.addEventListener('pointerdown', onDown);

  const api = { el: sheet, body, close };
  stack.push(api);

  function close() {
    if (closed) return;
    closed = true;
    stack.splice(stack.indexOf(api), 1);
    if (!stack.length) document.body.classList.remove('sheet-open');
    sheet.classList.remove('open');
    backdrop.classList.remove('open');
    setTimeout(() => { sheet.remove(); backdrop.remove(); }, 260);
    if (returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
    onClose?.();
  }

  return api;
}

export const hasOpenSheet = () => stack.length > 0;

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) {
    e.stopImmediatePropagation();
    stack[stack.length - 1].close();
  }
}, true);
