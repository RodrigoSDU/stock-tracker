/*
 * Shared JSDoc types. Not runtime code: they power editor autocomplete and
 * type-checking (see jsconfig.json). Use them in your own files like:
 *
 *   /** @type {import('../../core/types.js').WidgetDef} *\/
 *   export default { ... }
 */

/**
 * A widget on the canvas, as saved in the layout. Position and size are in grid cells.
 * @typedef {object} LayoutItem
 * @property {string} id
 * @property {string} type     WidgetDef.type
 * @property {number} x        column, 0-based
 * @property {number} y        row, 0-based
 * @property {number} w        width in columns
 * @property {number} h        height in rows
 * @property {Record<string, any>} props   the widget's own saved settings/state (JSON)
 */

/**
 * @typedef {object} WidgetSize
 * @property {number} w
 * @property {number} h
 * @property {number} [minW]
 * @property {number} [minH]
 * @property {number} [maxW]
 * @property {number} [maxH]
 */

/**
 * Namespaced storage (see core/storage.js → scoped()).
 * @typedef {object} ScopedStorage
 * @property {(key: string, fallback?: any, opts?: { version?: number, migrations?: Record<number, (d: any) => any> }) => any} get
 * @property {(key: string, value: any, version?: number) => boolean} set
 * @property {(key: string) => void} remove
 * @property {() => void} clear
 */

/**
 * What a widget receives in mount() and settings().
 * @typedef {object} WidgetCtx
 * @property {string} id
 * @property {string} type
 * @property {Record<string, any>} props          current props (read-only; change with update)
 * @property {{ w: number, h: number }} size      current size in cells
 * @property {boolean} editMode
 * @property {(patch: Record<string, any>, opts?: { silent?: boolean }) => void} update
 *   Save props. With { silent: true } the widget isn't re-rendered (use while typing).
 * @property {ScopedStorage} storage   this instance only; deleted with the widget
 * @property {ScopedStorage} shared    shared by every widget of this type
 */

/**
 * Optional hooks returned by mount().
 * @typedef {object} WidgetHooks
 * @property {(props: Record<string, any>) => void} [update]   props changed (without it the widget is re-mounted)
 * @property {(size: { w: number, h: number }) => void} [resize] size or canvas width changed
 * @property {() => void} [destroy]   clean up timers and listeners
 */

/**
 * A widget type. Register it in app.config.js → widgets.
 * @typedef {object} WidgetDef
 * @property {string} type          unique, saved in layouts, so never rename it
 * @property {string} name          shown in the picker
 * @property {string} [description]
 * @property {string} [icon]        name from core/ui/icons.js
 * @property {WidgetSize} [size]
 * @property {boolean} [resizable]
 * @property {boolean} [hidden]     registered but not shown in the picker
 * @property {() => Record<string, any>} [defaults]   initial props
 * @property {(el: HTMLElement, ctx: WidgetCtx) => WidgetHooks | void} mount
 * @property {(ctx: WidgetCtx) => Node} [settings]   content of the widget's settings sheet
 */

/**
 * @typedef {object} AppSetting
 * @property {string} key
 * @property {string} label
 * @property {'toggle' | 'text' | 'number' | 'secret'} type
 * @property {any} [default]
 * @property {string} [hint]
 * @property {string} [placeholder]
 * @property {boolean} [secret]     never exported (implied by type 'secret')
 */

/**
 * @typedef {object} HeaderButton
 * @property {string} id
 * @property {string} icon
 * @property {string} title
 * @property {(api: import('./api.js').Api) => void} onClick
 */

/**
 * app.config.js
 * @typedef {object} AppConfig
 * @property {string} id         storage prefix, unique per app on the origin
 * @property {string} name
 * @property {string} version
 * @property {{ columns?: number, minColumns?: number, maxColumns?: number, gap?: number, rowHeight?: number | null, maxWidth?: number }} grid
 * @property {WidgetDef[]} widgets
 * @property {HeaderButton[]} [headerButtons]
 * @property {AppSetting[]} [settings]
 * @property {(api: import('./api.js').Api) => void} [setup]
 */

export {};
