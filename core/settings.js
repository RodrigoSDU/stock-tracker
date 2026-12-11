/*
 * Settings sheet: appearance, grid, app settings (from app.config.js),
 * storage & install, data, about, developer.
 */

import { prefs, layout } from './state.js';
import { setColumns, orphanedKeys, cleanOrphans } from './layout.js';
import { exportBackup, importBackup, resetAll } from './backup.js';
import { lastBackup, ago } from './backup-reminder.js';
import { usage, STORAGE_LIMIT } from './storage.js';
import { isStandalone, isIOS, canPromptInstall, promptInstall, isPersisted, requestPersistence } from './install.js';
import { h, clear } from './ui/dom.js';
import { openSheet } from './ui/sheet.js';
import { toast } from './ui/toast.js';
import { section, segmented, stepper, toggle, field, button, row } from './ui/form.js';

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

/** "12.3 KB" style sizes (storage sizes are counted in characters ≈ bytes). */
export function formatSize(n) {
  if (n < 1000) return `${n} B`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} KB`;
  return `${+(n / 1_000_000).toFixed(2)} MB`;
}

function storageSection() {
  const u = usage();
  const pct = Math.min(100, (u.all / STORAGE_LIMIT) * 100);
  const others = u.all - u.app;
  const bar = h('div', { class: ['meter', pct > 80 && 'meter-warn'], role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)), 'aria-label': 'Storage used' },
    h('div', { class: 'meter-fill', style: { width: `${Math.max(pct, 1)}%` } }));

  const protection = h('span', null, 'Checking…');
  const protectBtn = button({
    label: 'Protect', variant: '',
    onClick: async () => {
      const ok = await requestPersistence();
      toast(ok ? 'Storage is protected' : 'The browser declined. Installing the app usually helps.', { type: ok ? 'info' : 'error' });
      renderProtection();
    },
  });
  protectBtn.hidden = true;
  const renderProtection = async () => {
    const on = await isPersisted();
    protection.textContent = on
      ? 'On: the browser won’t clear this data to free up space.'
      : 'Not guaranteed: the browser may clear data if the device runs low on space.';
    protectBtn.hidden = on;
  };
  renderProtection();

  return section('Storage',
    h('div', { class: 'storage-usage' },
      h('div', { class: 'storage-numbers' },
        h('span', null, `This app: ${formatSize(u.app)}`),
        h('span', { class: 'form-hint' }, `${formatSize(u.all)} of ~${formatSize(STORAGE_LIMIT)} used`)),
      bar,
      others > 0 && h('div', { class: 'form-hint' }, `${formatSize(others)} is used by other apps on this site. All apps here share the same space.`),
      pct > 80 && h('div', { class: 'form-hint warn-text' }, 'Storage is almost full. Export a backup and remove widgets you don’t need.')),
    row('Protection', protectBtn, protection),
    installRows());
}

function installRows() {
  if (isStandalone()) {
    return h('p', { class: 'form-hint section-hint install-hint' }, 'Installed on this device. Keep opening it from your Home Screen so the data isn’t cleared.');
  }
  if (canPromptInstall()) {
    return row('Install app', button({
      label: 'Install', iconName: 'download', variant: 'primary',
      onClick: async () => { if (await promptInstall()) toast('Installed'); },
    }), 'Adds it to your Home Screen or app list, which keeps your data safer.');
  }
  if (isIOS()) {
    return h('div', { class: 'install-hint' },
      h('div', { class: 'form-label' }, 'Add to Home Screen'),
      h('p', { class: 'form-hint' }, 'In Safari, tap Share, then “Add to Home Screen”. Safari clears data from sites you haven’t opened for 7 days; Home Screen apps keep it.'),
      h('p', { class: 'form-hint' }, 'The Home Screen app has its own storage, separate from Safari. To move what you have here, Export it now, then Import it in the installed app.'));
  }
  return h('p', { class: 'form-hint section-hint install-hint' }, 'Tip: use your browser’s “Install” or “Add to Home Screen” option to keep the data safer.');
}

function developerSection() {
  const list = h('div', { class: 'dev-keys' });
  const renderKeys = () => {
    const { keys } = usage();
    clear(list).append(...(keys.length
      ? keys.map((k) => h('div', { class: 'dev-key' }, h('code', null, k.key), h('span', { class: 'form-hint' }, formatSize(k.size))))
      : [h('p', { class: 'form-hint' }, 'Nothing stored yet.')]));
  };
  renderKeys();

  const copyLayout = button({
    label: 'Copy layout JSON',
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(layout.get(), null, 2));
        toast('Layout copied');
      } catch {
        toast('Clipboard not available', { type: 'error' });
      }
    },
  });
  const orphans = orphanedKeys().length;
  const clean = button({
    label: orphans ? `Clean up ${orphans} leftover key${orphans > 1 ? 's' : ''}` : 'No leftover data',
    attrs: { disabled: !orphans },
    onClick: () => {
      const n = cleanOrphans();
      toast(`Removed ${n} key${n === 1 ? '' : 's'}`);
      clean.disabled = true;
      clean.querySelector('span').textContent = 'No leftover data';
      renderKeys();
    },
  });

  const details = h('details', { class: 'form-section dev-section' },
    h('summary', { class: 'form-section-title' }, 'Developer'),
    h('p', { class: 'form-hint section-hint' }, 'Stored keys for this app, largest first. “Leftover” keys belong to widgets that no longer exist.'),
    list,
    h('div', { class: 'button-row' }, copyLayout, clean));
  return details;
}

/** Square cells, or a fixed row height (useful with few columns, where squares get very tall). */
function rowHeightControl(g) {
  const options = [{ value: 'square', label: 'Square' }, { value: '96', label: 'Medium' }, { value: '72', label: 'Short' }];
  if (g.rowHeight && !options.some((o) => o.value === String(g.rowHeight))) options.push({ value: String(g.rowHeight), label: `${g.rowHeight}px` });
  const cur = prefs.get().rowHeight;
  return segmented({
    label: 'Row height',
    hint: 'Square cells match the column width. Fixed rows keep widgets shorter.',
    options,
    value: cur ? String(cur) : 'square',
    onChange: (v) => prefs.patch({ rowHeight: v === 'square' ? null : Number(v) }),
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
      rowHeightControl(g),
      toggle({ label: 'Show grid', hint: 'Always shown while editing.', checked: p.showGrid, onChange: (v) => prefs.patch({ showGrid: v }) }),
      toggle({ label: 'Wiggle while editing', hint: 'Off: widgets nudge once when editing starts.', checked: p.wiggle, onChange: (v) => prefs.patch({ wiggle: v }) })),

    config.settings?.length ? section('App', ...config.settings.map(appSettingControl)) : null,

    storageSection(),

    section('Data',
      h('p', { class: 'form-hint section-hint' }, 'Everything is stored in this browser only. Export a backup to move it or keep it safe.',
        ` Last backup on this device: ${lastBackup() ? ago(lastBackup()) : 'none yet'}.`),
      h('div', { class: 'button-row' },
        button({ label: 'Export', iconName: 'download', onClick: () => exportBackup(config) }),
        button({ label: 'Import', iconName: 'upload', onClick: () => fileInput.click() }),
        button({ label: 'Reset', iconName: 'reset', variant: 'danger', onClick: () => resetAll() })),
      fileInput),

    section('About',
      h('p', { class: 'form-hint section-hint' }, `${config.name} · v${config.version} · storage id “${config.id}”`)),

    developerSection(),
  ];

  openSheet({ title: 'Settings', content });
}
