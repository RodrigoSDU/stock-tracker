/*
 * Edit mode, dragging, resizing and keyboard layout controls.
 *
 * Normal mode: the layout is locked and widgets are interactive.
 *   Long-press a widget → edit mode starts and that widget is picked up.
 *
 * Edit mode: widget content is covered by a "shield" so it can't be used.
 *   Short hold (or mouse drag) → move.     Corner handle → resize.
 *   Tap → widget options.                  Tap empty canvas / Done / Esc → leave.
 *   Keyboard on a focused widget: arrows move, Shift+arrows resize,
 *   Enter opens options, D duplicates, L locks, Delete removes.
 *
 * Any mode: right-click (or the menu key) on a widget opens its menu.
 * Locked widgets can't be moved, resized or deleted from here.
 * Overlaps always push the lower widget down (see grid.resolve).
 * Moves and resizes are announced to screen readers.
 */

import { layout, prefs, ui } from './state.js';
import { resolve } from './grid.js';
import { limitsFor, getWidgetType } from './registry.js';
import { commitLayout, placeWidget, isLocked } from './layout.js';
import * as canvas from './canvas.js';
import { openWidgetOptions, openWidgetMenu, requestDelete, duplicate, toggleLock, where } from './actions.js';
import { haptic } from './ui/dom.js';
import { hasOpenSheet } from './ui/sheet.js';
import { announce } from './ui/announce.js';
import { toast } from './ui/toast.js';

const HOLD_NORMAL = 450;  // ms to long-press into edit mode
const HOLD_EDIT = 160;    // ms to pick up a widget while already editing
const TOUCH_SLOP = 8;     // px a finger may wander before a hold turns into a scroll
const MOUSE_SLOP = 4;
const EDGE = 72;          // px from the top/bottom edge where auto-scroll starts
const MAX_SPEED = 16;     // px per frame

let pending = null;       // a press that may become a drag
let drag = null;          // an active move or resize
let rafId = 0;
let lastPointerType = 'mouse';

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const TEXT_FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

/**
 * Should a press on `t` (in normal mode) be left alone instead of starting a long-press?
 * - Anything inside [data-no-drag] opts out completely.
 * - A text field opts out only while it's focused (the user is typing/selecting).
 *   An unfocused field, like a note that fills its widget, can still be long-pressed;
 *   a plain tap still focuses it as usual.
 */
function blocksHold(t) {
  if (t.closest('[data-no-drag]')) return true;
  const field = t.closest(TEXT_FIELD);
  const active = document.activeElement;
  return !!field && !!active && (field === active || field.contains(active));
}

export function setEditMode(on) {
  if (!on && drag) endDrag(true);
  if (!!on === ui.get().editMode) return;
  ui.patch({ editMode: !!on });
  announce(on
    ? 'Editing layout. Drag widgets to move them, or focus one and use the arrow keys. Press Escape when done.'
    : 'Done editing');
}

const nameOf = (item) => getWidgetType(item.type)?.name || item.type;

/** Tell the user (gently) that a locked widget stays put. */
function lockedNudge(id) {
  const el = canvas.getInstance(id)?.el;
  if (el) { el.classList.remove('nudge-locked'); void el.offsetWidth; el.classList.add('nudge-locked'); }
  haptic(20);
  toast('Locked. Unlock it in its options to move it.');
}

export function initInteract(canvasEl) {
  canvasEl.addEventListener('pointerdown', onPointerDown);
  canvasEl.addEventListener('keydown', onKeyDown);

  canvasEl.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType; }, true);

  // Mouse right-click / menu key → widget menu. Touch long-press is ours (drag), so no callout there.
  // In normal mode a text field keeps the browser's own menu (copy, paste…).
  canvasEl.addEventListener('contextmenu', (e) => {
    const wEl = e.target.closest('.widget');
    if (!wEl) return;
    const edit = ui.get().editMode;
    // contextmenu is a PointerEvent in current browsers ('' = keyboard); older ones: use the last press.
    const type = typeof e.pointerType === 'string' ? e.pointerType : lastPointerType;
    const keyboard = type === '' || (e.clientX === 0 && e.clientY === 0);
    if (!edit && blocksHold(e.target)) return;
    if (!edit && !keyboard && type === 'mouse' && e.target.closest(TEXT_FIELD)) return; // copy/paste menu
    e.preventDefault();
    if (drag) return;
    if (type !== 'mouse' && !keyboard) return; // touch long-press: handled as a hold
    cancelPending();
    const r = wEl.getBoundingClientRect();
    openWidgetMenu(wEl.dataset.id, keyboard ? r.left + 12 : e.clientX, keyboard ? r.top + 12 : e.clientY);
  });

  // While dragging, a non-passive touchmove handler is the reliable way to stop the page scrolling on mobile.
  document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.get().editMode && !hasOpenSheet()) {
      if (drag) endDrag(false);
      else setEditMode(false);
    }
  });

  let nudgeTimer = 0;
  ui.subscribe((s, prev) => {
    document.body.classList.toggle('edit-mode', s.editMode);
    document.body.classList.toggle('is-dragging', s.dragging);
    // One short nudge when edit mode starts (unless "wiggle while editing" is on).
    if (s.editMode && !prev?.editMode) {
      document.body.classList.add('edit-enter');
      clearTimeout(nudgeTimer);
      nudgeTimer = setTimeout(() => document.body.classList.remove('edit-enter'), 700);
    }
  });
  prefs.subscribe((p) => document.body.classList.toggle('wiggle', p.wiggle));
  document.body.classList.toggle('wiggle', prefs.get().wiggle);
}

/* ── Press → hold → drag ───────────────────────────────────────────────── */

function onPointerDown(e) {
  if (drag || pending || !e.isPrimary) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const edit = ui.get().editMode;
  const wEl = e.target.closest('.widget');

  if (!wEl) {
    if (edit) watchEmptyTap(e);
    return;
  }
  const id = wEl.dataset.id;
  if (e.target.closest('.widget-btn')) return;
  if (e.target.closest('.widget-resize')) {
    if (edit && !isLocked(id)) { e.preventDefault(); startResize(e, id); }
    return;
  }
  if (!edit && blocksHold(e.target)) return;
  if (edit && e.pointerType === 'mouse') e.preventDefault(); // no text selection while dragging with a mouse

  pending = {
    id, edit,
    pointerId: e.pointerId,
    mouse: e.pointerType === 'mouse',
    sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
    t: performance.now(),
    timer: setTimeout(onHold, edit ? HOLD_EDIT : HOLD_NORMAL),
  };
  addEventListener('pointermove', onPendingMove, { passive: true });
  addEventListener('pointerup', onPendingUp);
  addEventListener('pointercancel', cancelPending);
}

function onPendingMove(e) {
  if (!pending || e.pointerId !== pending.pointerId) return;
  pending.x = e.clientX;
  pending.y = e.clientY;
  const dist = Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy);
  if (pending.mouse && pending.edit && dist > MOUSE_SLOP) {
    const p = pending;
    cancelPending();
    startMove(p);
  } else if (dist > (pending.mouse ? MOUSE_SLOP : TOUCH_SLOP)) {
    cancelPending(); // it's a scroll, not a hold
  }
}

function onPendingUp(e) {
  if (!pending || e.pointerId !== pending.pointerId) return;
  const p = pending;
  cancelPending();
  if (p.edit) openWidgetOptions(p.id); // a tap in edit mode
}

function cancelPending() {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending = null;
  removeEventListener('pointermove', onPendingMove);
  removeEventListener('pointerup', onPendingUp);
  removeEventListener('pointercancel', cancelPending);
}

function onHold() {
  const p = pending;
  cancelPending();
  if (!p) return;
  // A press on a text field may have focused it (mouse) — drop that so no caret/keyboard lingers.
  const active = /** @type {HTMLElement | null} */ (document.activeElement);
  if (active && active !== document.body && canvas.getInstance(p.id)?.el.contains(active)) active.blur();
  if (!p.edit) setEditMode(true);
  if (isLocked(p.id)) { lockedNudge(p.id); return; }
  haptic();
  startMove(p);
}

/** In edit mode, a tap on empty canvas leaves edit mode. */
function watchEmptyTap(e) {
  const sx = e.clientX, sy = e.clientY, t = performance.now();
  const up = (ev) => {
    removeEventListener('pointerup', up);
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < TOUCH_SLOP && performance.now() - t < 400 && !drag) setEditMode(false);
  };
  addEventListener('pointerup', up);
}

/* ── Move ──────────────────────────────────────────────────────────────── */

function startMove(p) {
  if (isLocked(p.id)) { lockedNudge(p.id); return; }
  const inst = canvas.getInstance(p.id);
  const snapshot = layout.get().widgets;
  const item = snapshot.find((w) => w.id === p.id);
  if (!inst || !item) return;
  const r = inst.el.getBoundingClientRect();
  drag = {
    kind: 'move', id: p.id, pointerId: p.pointerId, el: inst.el, snapshot, item,
    offX: p.sx - r.left, offY: p.sy - r.top,
    x: p.x, y: p.y, key: null, result: null,
  };
  beginDrag();
}

function updateMove() {
  const m = canvas.getMetrics();
  const cr = canvas.getCanvasEl().getBoundingClientRect();
  const left = drag.x - drag.offX - cr.left;
  const top = drag.y - drag.offY - cr.top;
  canvas.placeAt(drag.el, left, top);

  const it = drag.item;
  const x = clamp(Math.round((left - m.pad) / m.pitchX), 0, m.cols - it.w);
  const y = Math.max(0, Math.round((top - m.pad) / m.pitchY));
  preview({ ...it, x, y });
}

/* ── Resize ────────────────────────────────────────────────────────────── */

function startResize(e, id) {
  const inst = canvas.getInstance(id);
  const snapshot = layout.get().widgets;
  const item = snapshot.find((w) => w.id === id);
  if (!inst || !item || !getWidgetType(item.type)?.resizable) return;
  const rect = canvas.rectFor(item);
  drag = {
    kind: 'resize', id, pointerId: e.pointerId, el: inst.el, snapshot, item, rect,
    sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, scroll0: scrollY,
    key: null, result: null,
  };
  haptic();
  beginDrag();
}

function updateResize() {
  const { gap, pitchX, pitchY, cols } = canvas.getMetrics();
  const { item, rect } = drag;
  const lim = limitsFor(item);
  const maxW = Math.min(lim.maxW ?? Infinity, cols - item.x);
  const minW = Math.min(lim.minW ?? 1, maxW);
  const minH = lim.minH ?? 1;
  const maxH = lim.maxH ?? Infinity;

  // Follow the pointer smoothly, within the widget's limits…
  const dx = drag.x - drag.sx;
  const dy = drag.y - drag.sy + (scrollY - drag.scroll0);
  const pxW = clamp(rect.width + dx, minW * pitchX - gap, maxW * pitchX - gap);
  const pxH = clamp(rect.height + dy, minH * pitchY - gap, maxH === Infinity ? Infinity : maxH * pitchY - gap);
  canvas.placeAt(drag.el, rect.left, rect.top, pxW, pxH);

  // …and snap the preview to whole cells.
  const w = clamp(Math.round((pxW + gap) / pitchX), minW, maxW);
  const h = clamp(Math.round((pxH + gap) / pitchY), minH, maxH);
  preview({ ...item, w, h });
}

/* ── Shared drag plumbing ──────────────────────────────────────────────── */

function beginDrag() {
  drag.el.classList.add('dragging');
  if (drag.kind === 'resize') drag.el.classList.add('resizing');
  canvas.setOverride(drag.id);
  ui.patch({ dragging: true });
  addEventListener('pointermove', onDragMove, { passive: false });
  addEventListener('pointerup', onDragUp);
  addEventListener('pointercancel', onDragCancel);
  update();
  rafId = requestAnimationFrame(autoScroll);
}

function update() {
  if (drag.kind === 'move') updateMove();
  else updateResize();
}

/** Show where the widget will land and move the others out of the way (not saved yet). */
function preview(target) {
  const key = `${target.x},${target.y},${target.w},${target.h}`;
  if (key === drag.key) return;
  drag.key = key;
  drag.result = resolve(drag.snapshot.map((w) => (w.id === drag.id ? target : w)), drag.id);
  canvas.positionAll(drag.result);
  canvas.showPreview(drag.result.find((w) => w.id === drag.id));
}

function onDragMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  e.preventDefault();
  drag.x = e.clientX;
  drag.y = e.clientY;
  update();
}

function onDragUp(e) {
  if (drag && e.pointerId === drag.pointerId) endDrag(true);
}

function onDragCancel(e) {
  if (drag && e.pointerId === drag.pointerId) endDrag(false);
}

function endDrag(commit) {
  if (!drag) return;
  const { el, result, snapshot, id } = drag;
  drag = null;
  cancelAnimationFrame(rafId);
  removeEventListener('pointermove', onDragMove);
  removeEventListener('pointerup', onDragUp);
  removeEventListener('pointercancel', onDragCancel);

  canvas.setOverride(null);
  el.classList.remove('dragging', 'resizing');
  canvas.showPreview(null);
  ui.patch({ dragging: false });

  if (commit && result) {
    commitLayout(result);   // re-renders and animates into place
    announceChange(snapshot.find((w) => w.id === id), result.find((w) => w.id === id));
  } else canvas.positionAll(snapshot);
  if (commit) el.focus({ preventScroll: true });
  suppressClickOn(el);
}

/** "Note moved to row 3, column 2" / "Clock resized to 2 by 3" / nothing if unchanged. */
function announceChange(before, after) {
  if (!before || !after) return;
  if (before.w !== after.w || before.h !== after.h) announce(`${nameOf(after)} resized to ${after.w} by ${after.h}`);
  else if (before.x !== after.x || before.y !== after.y) announce(`${nameOf(after)} moved to ${where(after)}`);
}

/**
 * Touch pointers stay captured by the element first pressed, so releasing a
 * drag that began on a widget's button would "click" it. Swallow that one
 * click, but only inside the dragged widget: taps elsewhere (e.g. Done) still work.
 */
function suppressClickOn(widgetEl) {
  const stop = (e) => {
    if (!widgetEl.contains(e.target)) return;
    e.stopPropagation();
    e.preventDefault();
    done();
  };
  const done = () => { clearTimeout(timer); removeEventListener('click', stop, { capture: true }); };
  const timer = setTimeout(done, 350);
  addEventListener('click', stop, { capture: true });
}

/** Scroll while the pointer is near the top or bottom edge; the canvas grows as needed. */
function autoScroll() {
  if (!drag) return;
  const top = (document.getElementById('app-header')?.getBoundingClientRect().bottom || 0) + EDGE;
  const bot = innerHeight - EDGE;
  let v = 0;
  if (drag.y < top) v = -MAX_SPEED * Math.min(1, (top - drag.y) / EDGE);
  else if (drag.y > bot) v = MAX_SPEED * Math.min(1, (drag.y - bot) / EDGE);
  if (v) {
    const before = scrollY;
    scrollBy(0, v);
    if (scrollY !== before) update();
  }
  rafId = requestAnimationFrame(autoScroll);
}

/* ── Keyboard ──────────────────────────────────────────────────────────── */

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function onKeyDown(e) {
  if (!ui.get().editMode || drag) return;
  const wEl = e.target;
  if (!wEl.classList?.contains('widget')) return;
  const id = wEl.dataset.id;
  const item = layout.get().widgets.find((w) => w.id === id);
  if (!item) return;

  const d = ARROWS[e.key];
  if (d) {
    e.preventDefault();
    if (item.locked) { lockedNudge(id); return; }
    if (e.shiftKey) {
      if (getWidgetType(item.type)?.resizable) placeWidget(id, { w: item.w + d[0], h: item.h + d[1] });
    } else {
      placeWidget(id, { x: item.x + d[0], y: item.y + d[1] });
      // Moving up into a widget above is blocked by "lower one moves down";
      // jump to that widget's row instead so keyboard users can still reorder.
      const after = layout.get().widgets.find((w) => w.id === id);
      if (d[1] < 0 && after.y >= item.y && item.y > 0) {
        const probe = { ...item, y: item.y - 1 };
        const above = layout.get().widgets.filter((w) => w.id !== id &&
          w.x < probe.x + probe.w && probe.x < w.x + w.w && w.y < probe.y + probe.h && probe.y < w.y + w.h);
        if (above.length) placeWidget(id, { y: Math.min(...above.map((w) => w.y)) });
      }
    }
    announceChange(item, layout.get().widgets.find((w) => w.id === id));
    requestAnimationFrame(() => wEl.focus({ preventScroll: false }));
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    requestDelete(id);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openWidgetOptions(id);
  } else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'd' || e.key === 'D')) {
    e.preventDefault();
    duplicate(id);
  } else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'l' || e.key === 'L')) {
    e.preventDefault();
    toggleLock(id);
  }
}
