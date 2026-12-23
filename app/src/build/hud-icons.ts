// Small monochrome map symbols sized in CSS. Text labels stay in the buttons.
import type { CategoryId } from './categories';

const paths = {
  roads: 'M8 3 3 21 M16 3l5 18 M12 4v3m0 4v3m0 4v3',
  zones:
    'M7 4h10m3 3v10m-3 3H7m-3-3V7 M2 2h5v5H2z M17 2h5v5h-5z M17 17h5v5h-5z M2 17h5v5H2z M8 13l5-5m-2 8 5-5',
  buildings: 'M3 21V8l7-5v18 M10 8h10v13H2 M6 10v1m0 3v1m8-3h2m-2 4h2',
  nature: 'M9 2 3 11h3l-4 6h14l-4-6h3z M9 17v5m10-7v7m-2-6c7 1 6-9 2-9-1 0-2 1-2 2',
  fences: 'M2 10h20M2 16h20M4 20V7l2-3 2 3v13M10 20V7l2-3 2 3v13M16 20V7l2-3 2 3v13',
  bulldozer:
    'M3 14h14l-1-5-3-5H7L6 9H3z M7 9h8 M5 20a3 3 0 0 1 0-6h9a3 3 0 1 1 0 6z M5 17h.1m4 0h.1m4 0h.1 M17 17h3m0-6v9h2',
  map: 'M2 6 9 3l6 3 7-3v15l-7 3-6-3-7 3z M9 3v15m6-12v15',
  save: 'M4 3h13l4 4v14H3V3z M8 3v7h8V3 M8 21v-7h8v7',
  open: 'M3 18V5h7l2 3h8v3 M3 19l3-8h16l-3 8z',
  undo: 'M9 5 3 11l6 6M4 11h10c5 0 7 3 7 8',
  redo: 'M15 5l6 6-6 6m5-6H10c-5 0-7 3-7 8',
} satisfies Record<CategoryId | 'map' | 'save' | 'open' | 'undo' | 'redo', string>;

export function buildIcon(name: keyof typeof paths): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('stroke-linecap', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
