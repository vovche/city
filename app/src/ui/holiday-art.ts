// Pictures of the calendar: a day's theme and each thing, loaded only when shown. A missing file
// leaves no hole. Braille cells are drawn here, so that every dot is where it belongs.
const ART_ROOT = '/assets/quests/';

const BRAILLE: Readonly<Record<string, readonly number[]>> = {
  dots1: [1],
  dots12: [1, 2],
  dots6: [1, 2, 3, 4, 5, 6],
  // The theme of Braille day: drawn too, a generated page of dots would not be readable.
  'theme-01-04': [1, 2, 3, 4, 5, 6],
};

/** Dots 1–3 down the left column, 4–6 down the right one. */
function braille(dots: readonly number[]): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 60 80');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Комірка Брайля, крапки ${dots.join(', ')}`);
  for (let n = 1; n <= 6; n++) {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', n <= 3 ? '18' : '42');
    circle.setAttribute('cy', String(16 + ((n - 1) % 3) * 24));
    circle.setAttribute('r', '8');
    circle.setAttribute('fill', dots.includes(n) ? '#ffd766' : 'none');
    circle.setAttribute('stroke', '#ffffff55');
    svg.append(circle);
  }
  return svg;
}

export function artPicture(key: string): Element {
  const dots = BRAILLE[key];
  if (dots) {
    const svg = braille(dots);
    svg.classList.add('bell-holiday__art', 'bell-holiday__art--drawn');
    return svg;
  }
  const image = document.createElement('img');
  image.className = 'bell-holiday__art';
  image.alt = '';
  image.decoding = 'async';
  image.onerror = () => image.remove();
  image.src = `${ART_ROOT}${key}.webp`;
  return image;
}
