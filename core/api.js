/*
 * The API object passed to app.config.js → setup(api) and to header buttons.
 * Everything an app built on the baseline should need, in one place.
 */

import { layout, prefs, ui } from './state.js';
import { registerWidget, getWidgetType, listWidgetTypes } from './registry.js';
import { addWidget, removeWidget, updateProps, getWidget, placeWidget } from './layout.js';
import { scoped } from './storage.js';
import { setEditMode } from './interact.js';
import { setAppSetting } from './settings.js';
import { h, loadCSS } from './ui/dom.js';
import { icon, registerIcon } from './ui/icons.js';
import { openSheet } from './ui/sheet.js';
import { confirmDialog } from './ui/confirm.js';
import { toast } from './ui/toast.js';
import * as form from './ui/form.js';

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
    },

    /** App-wide storage, namespaced under "<id>:app/…". */
    storage: scoped('app'),

    getAppSetting: (key) => prefs.get().app?.[key],
    setAppSetting,
    setEditMode,

    ui: { h, loadCSS, icon, registerIcon, openSheet, confirm: confirmDialog, toast, form },
  };
}
