// What the evening's show looks for in the sky: the Plough, from it the Pole Star, then what
// stands high enough on that date. Places come from the star catalogue. Pure.
import { OKHTYRKA_ORIGIN } from '../../app/geo';
import { toDirection, type Direction, type Equatorial } from '../../sky/astronomy';
import { CONSTELLATIONS, findStar, placeOf } from '../../sky/catalogue';

interface Entry {
  title: string;
  /** How to find it. */
  hint: string;
  /** What to know about it. */
  fact: string;
  /** IAU abbreviation, or the figure as broken lines through stars by name. */
  lines: string | readonly (readonly string[])[];
  /** Stars that get their names; with `aimAt` the first of them is what one looks for. */
  stars: readonly string[];
  aimAt?: 'star';
}

/** All year round: these never set in Okhtyrka. */
const ALWAYS: readonly Entry[] = [
  {
    title: 'Великий Віз',
    hint: 'Сім яскравих зір, схожих на ківш із ручкою.',
    fact: 'Це частина сузір’я Велика Ведмедиця. В Охтирці Віз ніколи не заходить за обрій.',
    lines: [['Alkaid', 'Mizar', 'Alioth', 'Megrez', 'Phecda', 'Merak', 'Dubhe', 'Megrez']],
    stars: ['Merak', 'Dubhe', 'Mizar'],
  },
  {
    title: 'Полярна зоря',
    hint: 'Проведіть лінію від Мерака через Дубхе й далі, ще п’ять таких відстаней.',
    fact: 'Вона завжди на півночі й майже не рухається. За нею знаходять дорогу без компаса.',
    lines: [['Merak', 'Dubhe', 'Polaris']],
    stars: ['Polaris'],
    aimAt: 'star',
  },
  {
    title: 'Кассіопея',
    hint: 'П’ять зір літерою W. Вона по інший бік від Полярної, ніж Віз.',
    fact: 'Коли Віз низько над обрієм, Полярну шукають від Кассіопеї.',
    lines: 'Cas',
    stars: ['Caph'],
  },
];

const SEASONAL: readonly Entry[] = [
  {
    title: 'Оріон',
    hint: 'Три зорі рівно в ряд: це пояс мисливця. Дивіться на південь.',
    fact: 'Бетельгейзе червонувата, бо холодніша. Блакитний Рігель значно гарячіший.',
    lines: 'Ori',
    stars: ['Betelgeuse', 'Rigel', 'Alnilam'],
  },
  {
    title: 'Телець',
    hint: 'Шукайте яскраву помаранчеву зорю Альдебаран.',
    fact: 'Альдебаран малюють оком Тельця. Це велетень, у десятки разів більший за Сонце.',
    lines: 'Tau',
    stars: ['Aldebaran', 'Elnath'],
  },
  {
    title: 'Близнята',
    hint: 'Дві яскраві зорі поруч, як брати.',
    fact: 'Це Кастор і Поллукс. Кастор насправді складається із шести зір.',
    lines: 'Gem',
    stars: ['Castor', 'Pollux'],
  },
  {
    title: 'Лев',
    hint: 'Над яскравим Регулом зорі стоять, як перевернутий знак питання.',
    fact: 'Знак питання — це голова й грива Лева, а Денебола — кінчик хвоста.',
    lines: 'Leo',
    stars: ['Regulus', 'Denebola'],
  },
  {
    title: 'Волопас',
    hint: 'Продовжіть дугу ручки Воза: вона веде до яскравого Арктура.',
    fact: 'Арктур — найяскравіша зоря північної половини неба.',
    lines: 'Boo',
    stars: ['Arcturus'],
  },
  {
    title: 'Ліра',
    hint: 'Шукайте дуже яскраву біло-блакитну Вегу й маленький чотирикутник поруч.',
    fact: 'Приблизно через 12 000 років Полярною зорею буде Вега: вісь Землі повільно хитається.',
    lines: 'Lyr',
    stars: ['Vega'],
  },
  {
    title: 'Лебідь',
    hint: 'Великий хрест уздовж Чумацького Шляху.',
    fact: 'Денеб — хвіст Лебедя. Разом із Вегою й Альтаїром це Літній трикутник.',
    lines: 'Cyg',
    stars: ['Deneb', 'Albireo'],
  },
  {
    title: 'Орел',
    hint: 'Яскравий Альтаїр, а обабіч нього дві слабші зорі.',
    fact: 'Світло Альтаїра летить до нас майже 17 років.',
    lines: 'Aql',
    stars: ['Altair'],
  },
  {
    title: 'Пегас',
    hint: 'Великий, майже рівний квадрат із чотирьох зір.',
    fact: 'Одна зоря квадрата, Альферац, належить уже сусідній Андромеді.',
    lines: 'Peg',
    stars: ['Markab', 'Scheat', 'Alpheratz'],
  },
];
const SEASONAL_COUNT = 4;
/** The whole figure stands at least this high, degrees. */
const HIGH_ENOUGH = 12;

export interface Figure {
  title: string;
  hint: string;
  fact: string;
  paths: readonly (readonly Direction[])[];
  names: readonly { text: string; at: Direction }[];
  /** Where to look, and how near to it counts as found, radians. */
  aim: Direction;
  reach: number;
}

export const angleBetween = (a: Direction, b: Direction): number =>
  Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

const STAR_REACH = 0.075;

function middleOf(points: readonly Direction[]): Direction {
  const sum = [0, 1, 2].map(k => points.reduce((total, p) => total + p[k]!, 0));
  const length = Math.hypot(...sum);
  return sum.map(value => value / length) as unknown as Direction;
}

/** The figures to look for at `when`, in the order of the show. */
export function figuresAt(when: Date): Figure[] {
  const place = (at: Equatorial) => placeOf(at, OKHTYRKA_ORIGIN, when);
  const starOf = (name: string): Equatorial => {
    const star = findStar(name);
    if (!star) throw new Error(`No star ${name}`);
    return star;
  };
  const linesOf = ({ lines }: Entry): readonly (readonly Equatorial[])[] =>
    typeof lines === 'string'
      ? CONSTELLATIONS.find(each => each.id === lines)!.lines
      : lines.map(path => path.map(starOf));
  const up = (entry: Entry): boolean =>
    linesOf(entry)
      .flat()
      .every(at => place(at).altitude > HIGH_ENOUGH);
  return [...ALWAYS, ...SEASONAL.filter(up).slice(0, SEASONAL_COUNT)].map(entry => {
    const paths = linesOf(entry).map(path => path.map(at => toDirection(place(at))));
    const names = entry.stars.map(name => ({
      text: findStar(name)!.title!,
      at: toDirection(place(starOf(name))),
    }));
    const aim = entry.aimAt ? names[0]!.at : middleOf(paths.flat());
    const size = Math.max(...paths.flat().map(point => angleBetween(aim, point)));
    return {
      title: entry.title,
      hint: entry.hint,
      fact: entry.fact,
      paths,
      names,
      aim,
      reach: entry.aimAt ? STAR_REACH : Math.max(STAR_REACH, size * 0.45),
    };
  });
}
