/*
 * Settings sheet: appearance, grid, app settings (from app.config.js), data, about.
 */

import { prefs } from './state.js';
import { setColumns } from './layout.js';
import { exportBackup, importBackup, resetAll } from './backup.js';
import { h } from './ui/dom.js';
import { openSheet } from './ui/sheet.js';
import { section, segmented, stepper, toggle, field, button } from './ui/form.js';

export function setAppSetting(key, value) {
  prefs.patch({ app: { ...prefs.get().app, [key]: value } });
}

function appSettingControl(s) {
  const value = prefs.get().app?.[s.key];
  const secret = s.secret || s.type === 'secret';
  if (s.type === 'toggle') {
    return toggle({ label: s.label, hint: s.hint, checked: !!value, onChange: (v) => setAppSetting(s.key, v) });
  }
  return field({
    label: s.label,
    hint: secret ? [s.hint, 'Never included in exports.'].filter(Boolean).join(' ') : s.hint,
    value: value ?? '',
    type: secret ? 'password' : s.type === 'number' ? 'number' : 'text',
    placeholder: s.placeholder || '',
    onChange: (v) => setAppSetting(s.key, s.type === 'number' ? Number(v) : v.trim()),
  });
}

export function openSettings(config) {
  const p = prefs.get();
  const g = config.grid;

  const fileInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onChange: (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) importBackup(file, config);
    },
  });

  const content = [
    section('Appearance',
      segmented({
        label: 'Theme',
        options: [{ value: 'system', label: 'System' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }],
        value: p.theme,
        onChange: (v) => prefs.patch({ theme: v }),
      })),

    section('Grid',
      stepper({
        label: 'Columns',
        hint: 'Widgets that no longer fit are shrunk or moved down.',
        value: p.columns, min: g.minColumns, max: g.maxColumns,
        onChange: (n) => setColumns(n, { min: g.minColumns, max: g.maxColumns }),
      }),
      toggle({ label: 'Show grid', hint: 'Always shown while editing.', checked: p.showGrid, onChange: (v) => prefs.patch({ showGrid: v }) })),

    config.settings?.length ? section('App', ...config.settings.map(appSettingControl)) : null,

    section('Data',
      h('p', { class: 'form-hint section-hint' }, 'Everything is stored in this browser only. Export a backup to move it or keep it safe.'),
      h('div', { class: 'button-row' },
        button({ label: 'Export', iconName: 'download', onClick: () => exportBackup(config) }),
        button({ label: 'Import', iconName: 'upload', onClick: () => fileInput.click() }),
        button({ label: 'Reset', iconName: 'reset', variant: 'danger', onClick: () => resetAll() })),
      fileInput),

    section('About',
      h('p', { class: 'form-hint section-hint' }, `${config.name} · v${config.version} · storage id “${config.id}”`)),
  ];

  openSheet({ title: 'Settings', content });
}
