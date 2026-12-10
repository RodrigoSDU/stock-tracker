/*
 * Widget type registry.
 *
 * A widget type is a plain object (see widgets/note/note.js for a full example):
 *
 *   {
 *     type: 'note',                 // unique id, saved in the layout, so never rename it
 *     name: 'Note',                 // shown in the picker
 *     description: 'A text note',   // optional, shown in the picker
 *     icon: 'note',                 // name from core/ui/icons.js
 *     size: { w: 2, h: 2, minW, minH, maxW, maxH },   // in grid cells
 *     resizable: true,              // false = always exactly size.w × size.h
 *     fullWidth: false,             // true = always spans every column (only height is resizable)
 *     defaults: () => ({ ... }),    // initial props for a new instance
 *
 *     mount(el, ctx) {              // build the UI inside `el`
 *       ...
 *       return {                    // all optional:
 *         update(props) {},         //   props changed (without it, the widget is re-mounted)
 *         resize(size) {},          //   size in cells or canvas width changed: { w, h }
 *         destroy() {},             //   clean up timers, listeners, ...
 *         visible() {}, hidden() {},//   scrolled into/out of view, page shown/hidden
 *         refresh() {},             //   reload remote data (async; shows the header refresh button)
 *       };
 *     },
 *
 *     expanded(el, ctx) { ... },    // optional: full-screen view, opened with ctx.expand()
 *     settings(ctx) { return node }, // optional: content of the widget's settings sheet
 *   }
 *
 * ctx (see core/canvas.js → makeCtx and core/types.js → WidgetCtx):
 *   ctx.id, ctx.type, ctx.props, ctx.size, ctx.editMode, ctx.visible
 *   ctx.view                        'tile' or 'expanded'
 *   ctx.update(patch, { silent })   save props; silent = don't re-render this view
 *   ctx.every('minute', fn)         clock-aligned timer, paused while hidden, auto-stopped
 *   ctx.onDestroy(fn)               cleanup when this view goes away
 *   ctx.expand() / ctx.close()      open the expanded view / close it (expanded only)
 *   ctx.storage                     storage for this instance (removed with the widget)
 *   ctx.shared                      storage shared by all widgets of this type
 */

const types = new Map();

export function registerWidget(def) {
  if (!def || typeof def.type !== 'string' || !def.type) throw new Error('Widget needs a string `type`.');
  if (typeof def.mount !== 'function') throw new Error(`Widget "${def.type}" needs a mount(el, ctx) function.`);
  if (types.has(def.type)) throw new Error(`Widget type "${def.type}" is registered twice.`);

  const s = def.size || {};
  const fullWidth = !!def.fullWidth;
  // Full width: Infinity is clamped to the column count everywhere (grid.clampItem).
  const w = fullWidth ? Infinity : Math.max(1, s.w ?? 1);
  const h = Math.max(1, s.h ?? 1);
  const resizable = !!def.resizable;
  const size = {
    w, h,
    minW: fullWidth ? Infinity : resizable ? s.minW ?? 1 : w,
    maxW: fullWidth ? Infinity : resizable ? s.maxW ?? Infinity : w,
    minH: resizable ? s.minH ?? 1 : h,
    maxH: resizable ? s.maxH ?? Infinity : h,
  };

  types.set(def.type, Object.freeze({
    name: def.type,
    description: '',
    icon: 'widget',
    defaults: () => ({}),
    ...def,
    size: Object.freeze(size),
    resizable,
    fullWidth,
  }));
}

export const getWidgetType = (type) => types.get(type);

export const listWidgetTypes = () => [...types.values()].filter((d) => !d.hidden);

/** Size limits for a layout item; unknown types (e.g. removed from a clone) are left alone. */
export function limitsFor(item) {
  const def = types.get(item.type);
  return def ? def.size : {};
}
