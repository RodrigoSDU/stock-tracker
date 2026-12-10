/*
 * Form controls styled to match the app. Used by Settings and widget settings sheets.
 * Each returns a DOM node; callbacks receive the new value.
 */

import { h } from './dom.js';
import { icon } from './icons.js';

let uid = 0;
const nextId = () => `f${++uid}`;

/**
 * A labelled row: label (+ optional hint) on the left, control on the right.
 * @param {string} label @param {Node} control @param {string | Node} [hint]
 */
export function row(label, control, hint) {
  return h('div', { class: 'form-row' },
    h('div', { class: 'form-row-text' },
      h('div', { class: 'form-label' }, label),
      hint && h('div', { class: 'form-hint' }, hint)),
    control);
}

/** A titled group of rows. */
export function section(title, ...rows) {
  return h('section', { class: 'form-section' }, title && h('h3', { class: 'form-section-title' }, title), rows);
}

/**
 * @param {{ label: string, hint?: string, checked?: boolean, onChange?: (checked: boolean) => void }} opts
 */
export function toggle({ label, hint, checked = false, onChange }) {
  const input = h('input', {
    type: 'checkbox', class: 'switch', checked, role: 'switch', 'aria-label': label,
    onChange: (e) => onChange?.(e.target.checked),
  });
  return row(label, input, hint);
}

/**
 * A text-like field stacked under its label.
 * @param {{ label: string, hint?: string, value?: string, type?: string, placeholder?: string,
 *   onInput?: (value: string) => void, onChange?: (value: string) => void, attrs?: Record<string, any> }} opts
 */
export function field({ label, hint, value = '', type = 'text', placeholder = '', onInput, onChange, attrs = {} }) {
  const id = nextId();
  const input = h('input', {
    id, type, class: 'input', value, placeholder, autocomplete: 'off', spellcheck: false,
    onInput: (e) => onInput?.(e.target.value),
    onChange: (e) => onChange?.(e.target.value),
    ...attrs,
  });
  return h('div', { class: 'form-field' },
    h('label', { class: 'form-label', for: id }, label),
    input,
    hint && h('div', { class: 'form-hint' }, hint));
}

/**
 * Segmented control.
 * @param {{ label: string, hint?: string, options: { value: any, label: string }[], value: any, onChange?: (value: any) => void }} opts
 */
export function segmented({ label, hint, options, value, onChange }) {
  const buttons = options.map((o) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(o.value === value),
    onClick: (e) => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      onChange?.(o.value);
    },
  }, o.label));
  return row(label, h('div', { class: 'segmented', role: 'group', 'aria-label': label }, buttons), hint);
}

/**
 * − value + stepper for integers.
 * @param {{ label: string, hint?: string, value: number, min?: number, max?: number, onChange?: (value: number) => void }} opts
 */
export function stepper({ label, hint, value, min = -Infinity, max = Infinity, onChange }) {
  let v = value;
  const out = h('output', { class: 'stepper-value', 'aria-live': 'polite' }, String(v));
  const set = (n) => {
    n = Math.min(Math.max(n, min), max);
    if (n === v) return;
    v = n;
    out.textContent = String(v);
    dec.disabled = v <= min;
    inc.disabled = v >= max;
    onChange?.(v);
  };
  const dec = h('button', { type: 'button', class: 'icon-btn stepper-btn', 'aria-label': `Decrease ${label}`, disabled: v <= min, onClick: () => set(v - 1) }, icon('minus', { size: 18 }));
  const inc = h('button', { type: 'button', class: 'icon-btn stepper-btn', 'aria-label': `Increase ${label}`, disabled: v >= max, onClick: () => set(v + 1) }, icon('plus', { size: 18 }));
  return row(label, h('div', { class: 'stepper' }, dec, out, inc), hint);
}

/**
 * Button.
 * @param {{ label: string, iconName?: string, variant?: '' | 'primary' | 'danger', onClick?: (e: MouseEvent) => void, attrs?: Record<string, any> }} opts
 */
export function button({ label, iconName, variant = '', onClick, attrs = {} }) {
  return h('button', { type: 'button', class: ['btn', variant && `btn-${variant}`], onClick, ...attrs },
    iconName && icon(iconName, { size: 18 }), h('span', null, label));
}
