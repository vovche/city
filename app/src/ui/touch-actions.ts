// One outline and one short caption per thumb target. Screen readers get the full view name.
// The paths share a 24 px coordinate system and use the button colour in every state.
const CAMERA = 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0';
const ORBIT = 'M4 8C1 9 1 14 6 16s15 1 16-4q0-2-2-3M4 4v5H9M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0';
const DOOR = 'M12 3H4v18h8';
const LADDER = 'M6 2v20M18 2v20M6 5h12M6 10h12M6 15h12M6 20h12';
const BOOST = 'M5 8l7-5 7 5M5 14l7-5 7 5M5 20l7-5 7 5';

const actions = {
  first: ['1-ша', CAMERA, 'Вид від першої особи'],
  third: ['3-тя', CAMERA, 'Вид від третьої особи'],
  close: ['Ззаду', CAMERA, 'Вид ззаду'],
  cockpit: ['Салон', CAMERA, 'Вид з місця водія'],
  wide: ['Здалеку', CAMERA, 'Вид здалеку'],
  orbit: ['Огляд', ORBIT, 'Вид навколо персонажа'],
  carOrbit: ['Огляд', ORBIT, 'Вид навколо машини'],
  exit: ['Вийти', DOOR + 'M9 12h12l-5-5m5 5-5 5'],
  enter: ['Сісти', DOOR + 'M21 12H9l5-5m-5 5 5 5'],
  climb: ['Лізти', LADDER, 'Залізти на драбину'],
  descend: ['Спуск', LADDER, 'Спуститися по драбині'],
  drift: ['Дрифт', 'M5 10l2-6h10l2 6M4 10h16v6H4zM7 13h1m8 0h1M7 16c3 3-5 3-2 6m12-6c3 3-5 3-2 6'],
  gas: ['Газ', 'M9 2h7q2 0 2 2v16q0 2-2 2H9q-2 0-2-2V4q0-2 2-2M11 6v12m3-12v12', 'Газ'],
  brake: [
    'Гальмо / R',
    'M5 6h14q3 0 3 3v6q0 3-3 3H5q-3 0-3-3V9q0-3 3-3M7 10v4m5-4v4m5-4v4',
    'Гальмо. Для руху назад натисніть ще раз після зупинки',
  ],
  nitro: ['Нітро', BOOST],
  boost: ['Прискорення', BOOST],
  turbo: ['Турбо', 'M14 2 4 14h7l-1 8 10-12h-7z'],
  up: ['Вгору', 'M5 11l7-7 7 7m-7-7v16'],
  down: ['Вниз', 'M5 13l7 7 7-7m-7 7V4'],
  run: ['Біг', 'M17 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M5 11l3-4 5 1 3 4h4m-7-4-3 6 5 2 1 5M3 20h4l3-6'],
  jump: ['Стрибок', 'M4 20h7V14h9M4 10l6-6 6 6m-6-6v8'],
  moves: ['Рухи', 'M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M3 6l5 4h8l5-4m-9 4v5l-6 6m6-6 6 6'],
} as const;

export type TouchAction = keyof typeof actions;
const SVG = 'http://www.w3.org/2000/svg';

export function setTouchAction(el: HTMLButtonElement, action: TouchAction): void {
  if (el.dataset.action === action) return;
  el.dataset.action = action;
  const [caption, path, spoken = caption] = actions[action];
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path);
  icon.append(line);
  el.setAttribute('aria-label', spoken);
  el.replaceChildren(icon, caption);
}
