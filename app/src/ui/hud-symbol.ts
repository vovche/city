// Shared 24-unit line work. The button or meter supplies the accessible name.
const LINES = {
  candle: 'M12 2c0 2-2.5 3.7-2.5 5.5a2.5 2.5 0 0 0 5 0C14.5 5.5 12 4 12 2ZM9 21v-8h6v8M6 21h12',
  map: 'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21',
  menu: 'M4 5.5h16M4 12h16M4 18.5h16',
  radio:
    'm4 8 15-5M4.5 8h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM11 14a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 0 1 11 14Zm3.5-1.6h3.8m-3.8 3.2h3.8',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink: 'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  place:
    'm12 21-1.3-1.4C7 15.7 4.5 12.7 4.5 9.5a7.5 7.5 0 0 1 15 0c0 3.2-2.5 6.2-6.2 10.1ZM15 9.5a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  heart: 'M12 20.8 3.8 13A5.6 5.6 0 0 1 12 5.4 5.6 5.6 0 0 1 20.2 13Z',
  food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-3.3 2-4.1 6-4 10h4',
  bag: 'M9 6V5a3 3 0 0 1 6 0v1M5 10a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM8 21v-6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6M10 10h4',
  steer:
    'm9 4 3-2 3 2m5 5 2 3-2 3m-5 5-3 2-3-2m-5-5-2-3 2-3m11.5 3a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  signal: 'M3 10v4m4-8v12m5-15v18m5-14v10m4-8v6',
  calendar:
    'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18m-13 5 2.5 2.5L16 13',
};
export type SymbolName = keyof typeof LINES;

export function symbol(name: SymbolName) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'bell-symbol');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', name === 'heart' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.85');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', LINES[name]);
  svg.append(path);
  return svg;
}
