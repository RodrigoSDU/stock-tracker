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
 *     defaults: () => ({ ... }),    // initial props for a new instance
 *
 *     mount(el, ctx) {              // build the UI inside `el`
 *       ...
 *       return {                    // all optional:
 *         update(props) {},         //   props changed (without it, the widget is re-mounted)
 *         resize(size) {},          //   size in cells or canvas width changed: { w, h }
 *         destroy() {},             //   clean up timers, listeners, ...
 *       };
 *     },
 *
 *     settings(ctx) { return node }, // optional: content of the widget's settings sheet
 *   }
 *
 * ctx (see core/canvas.js → makeCtx):
 *   ctx.id, ctx.type, ctx.props, ctx.size, ctx.editMode
 *   ctx.update(patch, { silent })   save props; silent = don't call update()/re-mount
 *   ctx.storage                     storage for this instance (removed with the widget)
 *   ctx.shared                      storage shared by all widgets of this type
 */

const types = new Map();

export function registerWidget(def) {
  if (!def || typeof def.type !== 'string' || !def.type) throw new Error('Widget needs a string `type`.');
  if (typeof def.mount !== 'function') throw new Error(`Widget "${def.type}" needs a mount(el, ctx) function.`);
  if (types.has(def.type)) throw new Error(`Widget type "${def.type}" is registered twice.`);

  const s = def.size || {};
  const w = Math.max(1, s.w ?? 1);
  const h = Math.max(1, s.h ?? 1);
  const resizable = !!def.resizable;
  const size = resizable
    ? { w, h, minW: s.minW ?? 1, minH: s.minH ?? 1, maxW: s.maxW ?? Infinity, maxH: s.maxH ?? Infinity }
    : { w, h, minW: w, minH: h, maxW: w, maxH: h };

  types.set(def.type, Object.freeze({
    name: def.type,
    description: '',
    icon: 'widget',
    defaults: () => ({}),
    ...def,
    size: Object.freeze(size),
    resizable,
  }));
}

export const getWidgetType = (type) => types.get(type);

export const listWidgetTypes = () => [...types.values()].filter((d) => !d.hidden);

/** Size limits for a layout item; unknown types (e.g. removed from a clone) are left alone. */
export function limitsFor(item) {
  const def = types.get(item.type);
  return def ? def.size : {};
}
