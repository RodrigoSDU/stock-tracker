/*
 * The API object passed to app.config.js → setup(api) and to header buttons.
 * Everything an app built on the baseline should need, in one place.
 */

import { layout, prefs, ui } from './state.js';
import { registerWidget, getWidgetType, listWidgetTypes } from './registry.js';
import { addWidget, removeWidget, updateProps, getWidget, placeWidget, duplicateWidget, setLocked, tidyLayout } from './layout.js';
import { scoped } from './storage.js';
import { setEditMode } from './interact.js';
import { setAppSetting } from './settings.js';
import { h, loadCSS } from './ui/dom.js';
import { icon, registerIcon } from './ui/icons.js';
import { openSheet } from './ui/sheet.js';
import { confirmDialog } from './ui/confirm.js';
import { toast } from './ui/toast.js';
import * as form from './ui/form.js';
import * as charts from './ui/charts.js';
import { openMenu } from './ui/menu.js';
import { announce } from './ui/announce.js';
import { setSubtitle, setBadge } from './header.js';
import { refreshAll, openExpanded } from './canvas.js';
import { every } from './time.js';
import { collection } from './data.js';
import { getJSON, NetError, clearNetCache } from './net.js';
import { exportBackup } from './backup.js';
import { lastBackup, check as checkBackupReminder } from './backup-reminder.js';

/**
 * @typedef {ReturnType<typeof createApi>} Api
 */
export function createApi(config) {
  return {
    config,

    /** Stores: .get(), .set(), .patch(), .subscribe(fn). */
    state: { layout, prefs, ui },

    widgets: {
      register: registerWidget,       // register before the first render (in setup)
      type: getWidgetType,
      types: listWidgetTypes,
      add: addWidget,                 // add(type, { nearY, props })
      remove: removeWidget,
      get: getWidget,
      update: updateProps,            // update(id, propsPatch)
      place: placeWidget,             // place(id, { x, y, w, h })
      duplicate: duplicateWidget,     // duplicate(id) → the copy
      lock: setLocked,                // lock(id, true | false)
      tidy: tidyLayout,               // close the gaps; returns how many moved
      expand: openExpanded,           // open a widget's full-screen view
      refreshAll,                     // run every widget's refresh() hook
    },

    /** Header slots: a line under the app name, and badges on header buttons. */
    header: {
      setSubtitle,                    // setSubtitle('3 due today') / setSubtitle('')
      setBadge,                       // setBadge('settings', true | 3 | 0)
    },

    /**
     * App data that isn't tied to one widget: ordered lists of records that
     * several widgets can read and edit. data.collection('tasks').add({ title })
     */
    data: { collection },

    /** Fetch JSON with cache, timeout and retries. Hosts must be in the CSP connect-src. */
    net: { getJSON, NetError, clearCache: clearNetCache },

    /**
     * Backups: export() downloads one; last() is when this device last made
     * (or imported) one, in ms (0 = never); checkReminder() re-checks the
     * backup reminder now (e.g. after your app's data changed).
     */
    backup: { export: () => exportBackup(config), last: lastBackup, checkReminder: checkBackupReminder },

    /** Clock-aligned shared timer: every('minute', fn) → stop(). Prefer ctx.every in widgets. */
    every,

    /** App-wide storage, namespaced under "<id>:app/…". */
    storage: scoped('app'),

    getAppSetting: (key) => prefs.get().app?.[key],
    setAppSetting,
    setEditMode,

    ui: { h, loadCSS, icon, registerIcon, openSheet, confirm: confirmDialog, toast, form, charts, menu: openMenu, announce },
  };
}
