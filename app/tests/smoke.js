/*
 * The app's own end-to-end checks, run by tests/smoke.js after the
 * baseline's, against the same running app (a zz-test- namespace).
 *
 *   t.app     the api (__testApi): t.app.widgets.add('my-widget')…
 *   t.doc     the app's document; t.$(selector) finds one element
 *   t.check(name, condition, detail?)
 *   t.sleep(ms); t.byId(id) / t.saved() read the saved layout (~450 ms after a change)
 *
 * @param {{ app: any, win: any, doc: Document, $: (sel: string) => any,
 *   check: (name: string, cond: any, detail?: string) => void,
 *   sleep: (ms: number) => Promise<void>, byId: (id: string) => any, saved: () => any[] }} t
 */
export default async function appSmoke(t) {}
