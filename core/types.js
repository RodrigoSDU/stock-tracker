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
 * @property {'tile' | 'expanded'} view           which view this ctx belongs to
 * @property {Record<string, any>} props          current props (read-only; change with update)
 * @property {{ w: number, h: number }} size      current size in cells
 * @property {boolean} editMode
 * @property {boolean} visible                    on screen and the page is visible
 * @property {(patch: Record<string, any>, opts?: { silent?: boolean }) => void} update
 *   Save props. With { silent: true } this view isn't re-rendered (use while typing);
 *   the other view (tile ↔ expanded) still gets update().
 * @property {(period: 'second' | 'minute' | 'hour' | number, fn: (now: Date) => void) => () => void} every
 *   Clock-aligned timer. Paused while hidden (runs once on return), stopped automatically.
 * @property {(fn: () => void) => void} onDestroy   cleanup for when this view goes away
 * @property {() => void} expand                    open the full-screen view (needs def.expanded)
 * @property {() => void} [close]                   expanded view only: close it
 * @property {ScopedStorage} storage   this instance only; deleted with the widget
 * @property {ScopedStorage} shared    shared by every widget of this type
 */

/**
 * Optional hooks returned by mount().
 * @typedef {object} WidgetHooks
 * @property {(props: Record<string, any>) => void} [update]   props changed (without it the widget is re-mounted)
 * @property {(size: { w: number, h: number }) => void} [resize] size or canvas width changed
 * @property {() => void} [destroy]   clean up timers and listeners
 * @property {() => void} [visible]   scrolled into view / page shown again
 * @property {() => void} [hidden]    scrolled out of view / page hidden
 * @property {() => Promise<void> | void} [refresh]
 *   Reload remote data. Having it shows the header's refresh button; it also runs
 *   after the app was away longer than config.refreshOnResume minutes. Throw to report failure.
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
 * @property {boolean} [fullWidth]  always spans every column; only height can be resized
 * @property {boolean} [hidden]     registered but not shown in the picker
 * @property {() => Record<string, any>} [defaults]   initial props
 * @property {(el: HTMLElement, ctx: WidgetCtx) => WidgetHooks | void} mount
 * @property {(el: HTMLElement, ctx: WidgetCtx) => WidgetHooks | void} [expanded]
 *   Full-screen view (opened with ctx.expand()); returns { update?, destroy? }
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
 * @property {{ columns?: number, wideColumns?: number | null, minColumns?: number, maxColumns?: number, gap?: number, rowHeight?: number | null, maxWidth?: number }} grid
 * @property {WidgetDef[]} widgets
 * @property {HeaderButton[]} [headerButtons]
 * @property {AppSetting[]} [settings]
 * @property {{ type: string, x?: number, y?: number, w?: number, h?: number, props?: Record<string, any> }[]} [defaultLayout]
 *   widgets created on first launch only
 * @property {number} [refreshOnResume]   minutes away before widgets refresh on return (0 = never)
 * @property {{ days: number, firstDays?: number, hasData?: () => boolean }} [backupReminder]   nudge to export (see core/backup-reminder.js)
 * @property {(api: import('./api.js').Api) => void} [setup]
 */

export {};
