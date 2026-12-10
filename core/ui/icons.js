/*
 * Inline SVG icons (24×24, stroke = currentColor).
 * Add your own with registerIcon('name', [['path', { d: '...' }], ...]).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  plus:     [['path', { d: 'M12 5v14M5 12h14' }]],
  minus:    [['path', { d: 'M5 12h14' }]],
  close:    [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  check:    [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
  grid:     [['rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 2.5 }], ['path', { d: 'M9.17 3.5v17M14.83 3.5v17M3.5 9.17h17M3.5 14.83h17' }]],
  edit:     [['path', { d: 'M4 20h4L19 9l-4-4L4 16v4z' }], ['path', { d: 'M13.5 6.5l4 4' }]],
  settings: [['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }], ['circle', { cx: 15, cy: 7, r: 2 }], ['circle', { cx: 9, cy: 17, r: 2 }]],
  trash:    [['path', { d: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3' }]],
  widget:   [['rect', { x: 3.5, y: 3.5, width: 7, height: 7, rx: 2 }], ['rect', { x: 13.5, y: 3.5, width: 7, height: 4, rx: 1.5 }], ['rect', { x: 13.5, y: 10.5, width: 7, height: 10, rx: 2 }], ['rect', { x: 3.5, y: 13.5, width: 7, height: 7, rx: 2 }]],
  note:     [['path', { d: 'M6 3h9l4 4v14H6z' }], ['path', { d: 'M14 3v5h5M9 13h7M9 17h5' }]],
  hash:     [['path', { d: 'M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16' }]],
  clock:    [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7v5l3 2' }]],
  download: [['path', { d: 'M12 4v11M7 10l5 5 5-5M5 20h14' }]],
  upload:   [['path', { d: 'M12 15V4M7 9l5-5 5 5M5 20h14' }]],
  alert:    [['path', { d: 'M12 3.5l9.5 17h-19z' }], ['path', { d: 'M12 10v4.5M12 17.5v.01' }]],
  reset:    [['path', { d: 'M4 4v6h6' }], ['path', { d: 'M4.5 15a8 8 0 1 0 1.9-8.3L4 10' }]],
  refresh:  [['path', { d: 'M20 4v6h-6' }], ['path', { d: 'M19.5 10A8 8 0 1 0 20 14' }]],
  expand:   [['path', { d: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7' }]],
  back:     [['path', { d: 'M15 5l-7 7 7 7' }]],
  copy:     [['rect', { x: 8.5, y: 8.5, width: 12, height: 12, rx: 2.5 }], ['path', { d: 'M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5' }]],
  lock:     [['rect', { x: 4.5, y: 10.5, width: 15, height: 10, rx: 2.5 }], ['path', { d: 'M8 10.5V7.5a4 4 0 0 1 8 0v3' }]],
  unlock:   [['rect', { x: 4.5, y: 10.5, width: 15, height: 10, rx: 2.5 }], ['path', { d: 'M8 10.5V7.5a4 4 0 0 1 7.75-1.4' }]],
  more:     [['circle', { cx: 5.5, cy: 12, r: 1.4 }], ['circle', { cx: 12, cy: 12, r: 1.4 }], ['circle', { cx: 18.5, cy: 12, r: 1.4 }]],
  calendar: [['rect', { x: 3.5, y: 5, width: 17, height: 15.5, rx: 2.5 }], ['path', { d: 'M3.5 10h17M8 3v4M16 3v4' }]],
  link:     [['path', { d: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1' }], ['path', { d: 'M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1' }]],
  external: [['path', { d: 'M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }]],
  timer:    [['circle', { cx: 12, cy: 13.5, r: 7.5 }], ['path', { d: 'M12 13.5V10M10 3h4M18 7l1.5-1.5' }]],
  play:     [['path', { d: 'M8 5.5v13l10.5-6.5z' }]],
  pause:    [['path', { d: 'M9 5.5v13M15 5.5v13' }]],
  skip:     [['path', { d: 'M6 6v12l9-6zM18 6v12' }]],
  hourglass: [['path', { d: 'M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5' }]],
  ring:     [['circle', { cx: 12, cy: 12, r: 8.5, opacity: 0.35 }], ['path', { d: 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5' }]],
  stat:     [['path', { d: 'M4 17l5-5 3.5 3.5L20 8' }], ['path', { d: 'M15 8h5v5' }]],
  heading:  [['path', { d: 'M6 5v14M16 5v14M6 12h10M19.5 19h-3' }]],
  tidy:     [['path', { d: 'M4 4h16' }], ['path', { d: 'M12 20V9M7.5 13.5L12 9l4.5 4.5' }]],
};

export function registerIcon(name, shapes) {
  ICONS[name] = shapes;
}

/**
 * @param {string} name
 * @param {{ size?: number, strokeWidth?: number, label?: string }} [opts]
 * @returns {SVGSVGElement}
 */
export function icon(name, { size = 20, strokeWidth = 2, label } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attrs = {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'icon',
  };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, String(v));
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); }
  else svg.setAttribute('aria-hidden', 'true');

  for (const [tag, a] of ICONS[name] || ICONS.widget) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(a)) shape.setAttribute(k, v);
    svg.append(shape);
  }
  return svg;
}
