// One outline and one short caption per thumb target. Screen readers get the full view name.
// The paths share a 24 px coordinate system and use the button colour in every state.
const CAMERA = 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0';
const ORBIT = 'M4 8C1 9 1 14 6 16s15 1 16-4q0-2-2-3M4 4v5H9M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0';
const DOOR = 'M12 3H4v18h8';
const BALL =
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8l4 3-1.5 4.5h-5L8 11zM12 8V3m4 8 5-1m-6.5 5.5 3 4m-8-4-3 4M8 11l-5-1';
const LADDER = 'M6 2v20M18 2v20M6 5h12M6 10h12M6 15h12M6 20h12';
const CORD = 'M12 2v3l3 2-6 2 6 2-6 2 3 2v2M14 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0';
const OPEN_CAR = 'M2 17h20M4 17v-4l4-1 3-5M8 12h12v5';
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
  kiosk: ['Кіоск', 'M4 10v11h16V10M2 10l3-7h14l3 7H2zM9 21v-7h6v7', 'Відкрити кіоск'],
  machine: ['Їжа', 'M4 3h16v18H4zM7 6h7v7H7zM17 7v3M8 17h8', 'Відкрити автомат із їжею'],
  water: [
    'Пити',
    'M12 3c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11zM9 14a3 3 0 0 0 3 3',
    'Напитися води з колонки',
  ],
  quiz: ['Тест', 'M5 3h14v18H5zM8 9l2 2 5-5M8 15h8', 'Тест з англійської'],
  candle: ['Свічка', 'M9 21V10h6v11zM12 8Q8 7 12 2Q16 7 12 8'],
  tickets: ['Квитки', 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 6v3m0 2v3m0 2v2'],
  sky: [
    'Далі',
    'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
    'Показати сузір’я або перейти до наступного',
  ],
  photo: ['Фото', CAMERA, 'Сфотографувати дерево'],
  ball: ['Удари', BALL, 'П’ять ударів по воротах'],
  arena: [
    'Бій',
    'M7 4h7a5 5 0 0 1 5 5v3a5 5 0 0 1-3 4.5V20H8v-4.5A5 5 0 0 1 4 11V9h3zM8 17h8M7 9h6',
    'Вийти на ринг',
  ],
  kick: ['Удар', BALL, 'Удар: тримай і відпусти'],
  bungee: ['Банджі', CORD, 'Стрибнути з моста на канаті'],
  refuse: ['Ні!', 'M5 5l14 14M19 5 5 19', 'Передумати й не стрибати'],
  winch: ['Нагору', CORD + 'M3 9l3-4 3 4', 'Піднятися на міст'],
  climb: ['Лізти', LADDER, 'Залізти на драбину'],
  descend: ['Спуск', LADDER, 'Спуститися по драбині'],
  drift: ['Дрифт', 'M5 10l2-6h10l2 6M4 10h16v6H4zM7 13h1m8 0h1M7 16c3 3-5 3-2 6m12-6c3 3-5 3-2 6'],
  roofClosed: ['Дах', 'M2 17h20M4 17v-4l4-1 3-5h7l2 6v4M8 12h11', 'Відкрити дах'],
  roofOpening: ['Дах', OPEN_CAR + 'M13 4q6-1 7 5m-3-2 3 2 2-3', 'Дах відкривається. Закрити'],
  roofOpen: ['Дах', OPEN_CAR, 'Закрити дах'],
  roofClosing: ['Дах', OPEN_CAR + 'M20 9q-1-6-7-5m2-3-2 3 3 2', 'Дах закривається. Відкрити'],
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
  climbOver: [
    'Лізти',
    'M4 21V11l3-3 3 3v10M14 21V11l3-3 3 3v10M2 15h20M5 5q7-5 14 0',
    'Перелізти паркан',
  ],
  climbUp: ['Лізти', 'M3 21V11h18v10M12 17V3m-5 5 5-5 5 5', 'Залізти нагору'],
  climbDown: ['Злізти', 'M3 21V11h8v10M16 5v14m-4-4 4 4 4-4', 'Злізти'],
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
