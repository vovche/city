// Capital letters of a signwriter as strokes on a field 4 wide and 6 high: only those in use.
const GLYPHS: Readonly<Record<string, string>> = {
  А: '00 26 40|12 32',
  Б: '36 06 00 20 31 32 23 03',
  В: '00 06 26 35 34 23 03|13 23 32 31 20 00',
  Г: '00 06 36',
  Д: '0- 00 40 4-|10 26 30',
  Е: '36 06 00 30|03 23',
  З: '05 16 26 35 34 23 13|13 23 32 31 20 10 01',
  И: '00 06|40 46|01 45',
  І: '10 16',
  К: '00 06|03 36|03 30',
  Л: '00 26 40',
  М: '00 06 22 46 40',
  Н: '00 06|40 46|03 43',
  О: '01 05 16 36 45 41 30 10 01',
  П: '00 06 46 40',
  Р: '00 06 36 45 44 33 03',
  С: '45 36 16 05 01 10 30 41',
  Т: '06 46|20 26',
  У: '16 33|56 20',
  Ф: '20 26|15 04 03 12 32 43 44 35 15',
  Ц: '06 00 40 4-|36 30',
  Ь: '06 00 20 31 32 23 03',
  Ю: '00 06|03 23|21 25 36 46 55 51 40 30 21',
  Я: '40 46 16 05 04 13 43|23 00',
};
const FIELD_M = 6;
/** Clear space between the paint of two letters, and what a slanting side takes off it. */
const GAP = 0.8;
const SLANT = 0.2;
const SPACE = 2.2;
const SLANTING = 'АДЛ';

type Point = readonly [x: number, y: number];
const at = (pair: string): Point => [Number(pair[0]), pair[1] === '-' ? -1 : +pair[1]!];

/** The cut corners of a way as arcs of `parts` chords; one part leaves them cut. */
function rounded(way: readonly Point[], parts: number): Point[] {
  const level = (i: number): boolean | undefined =>
    way[i] && way[i + 1] && way[i]![1] === way[i + 1]![1];
  return way.flatMap(([bx, by], i) => {
    if (!i) return [[bx, by]];
    const [ax, ay] = way[i - 1]!;
    if (Math.abs(bx - ax) !== 1 || Math.abs(by - ay) !== 1) return [[bx, by]];
    const flat = level(i - 2) ?? !level(i);
    return Array.from({ length: parts }, (_, k): Point => {
      if (k === parts - 1) return [bx, by];
      const turn = ((k + 1) / parts) * (Math.PI / 2);
      const [slow, fast] = [1 - Math.cos(turn), Math.sin(turn)];
      return [ax + (bx - ax) * (flat ? fast : slow), ay + (by - ay) * (flat ? slow : fast)];
    });
  });
}

/** A way as faces of one width: mitred where it turns, its slanting ends cut level or upright. */
function ribbon(way: readonly Point[], width: number): Point[][] {
  const half = width / 2;
  const last = way.length - 1;
  const closed = `${way[0]}` === `${way[last]}`;
  const heading = (i: number): Point => {
    const [[ax, ay], [bx, by]] = [way[i]!, way[i + 1]!];
    const long = Math.hypot(bx - ax, by - ay);
    return [(bx - ax) / long, (by - ay) / long];
  };
  const edge = (i: number): [Point, Point] => {
    const [x, y] = way[i]!;
    if (!closed && (i === 0 || i === last)) {
      // The end of an arc is as upright as the letter: its last chord leans a little.
      const [dx, dy] = heading(i ? last - 1 : 0).map(v =>
        Math.abs(v) < 0.3 ? 0 : Math.abs(v) > 0.95 ? Math.sign(v) : v,
      ) as [number, number];
      const out = i ? half : -half;
      const slanting = dx !== 0 && dy !== 0;
      // How far each side of the brush goes on, to a level line at the foot, the middle and the
      // head of a letter; one that meets its stem ends in it.
      const reach = (side: number): number => {
        if (!slanting) return out;
        if (y === 0 || (x > 0 && y % 3 === 0)) return ((y ? half : -half) - side * half * dx) / dy;
        return (side * half * dy) / dx;
      };
      return [1, -1].map((side): Point => {
        const on = reach(side);
        return [x + dx * on - side * half * dy, y + dy * on + side * half * dx];
      }) as [Point, Point];
    }
    const [ax, ay] = heading(i ? i - 1 : last - 1);
    const [bx, by] = heading(i === last ? 0 : i);
    const scale = half / (1 + ax * bx + ay * by);
    const [nx, ny] = [-(ay + by) * scale, (ax + bx) * scale];
    return [
      [x + nx, y + ny],
      [x - nx, y - ny],
    ];
  };
  return way.slice(1).map((_, i) => {
    const [[a, b], [c, d]] = [edge(i), edge(i + 1)];
    return [b, d, c, a];
  });
}

/**
 * Faces of a line of text, its middle at 0, letters `height` high from the base line up and drawn
 * with a brush `width` wide; `parts` chords make a round corner.
 */
export function lettering(text: string, height: number, width: number, parts = 3): Point[][] {
  const unit = height / FIELD_M;
  const out: Point[][] = [];
  let left = 0;
  for (const [i, letter] of [...text].entries()) {
    if (letter === ' ') {
      left += SPACE;
      continue;
    }
    const glyph = GLYPHS[letter];
    if (!glyph) throw new Error(`No letter «${letter}»`);
    const faces = glyph
      .split('|')
      .flatMap(way => ribbon(rounded(way.split(' ').map(at), parts), width / unit))
      // The peak of a letter is level with the others.
      .map(face => between(face, -FIELD_M, FIELD_M + width / unit / 2));
    const xs = faces.flat().map(([x]) => x);
    const slant = SLANTING.includes(letter) ? SLANT : 0;
    if (i) left += GAP - slant;
    for (const face of faces)
      out.push(face.map(([x, y]) => [(left + x - Math.min(...xs)) * unit, y * unit]));
    left += Math.max(...xs) - Math.min(...xs) - slant;
  }
  const middle = (left * unit) / 2;
  return out.map(face => face.map(([x, y]) => [x - middle, y]));
}

/** The part of a convex face between two levels. */
export function between(face: readonly Point[], low: number, high: number): Point[] {
  const cut = (points: readonly Point[], level: number, sign: number): Point[] =>
    points.flatMap((b, i) => {
      const a = points.at(i - 1)!;
      const [da, db] = [sign * (a[1] - level), sign * (b[1] - level)];
      const t = da / (da - db);
      const cross: Point[] = da * db < 0 ? [[a[0] + (b[0] - a[0]) * t, level]] : [];
      return db >= 0 ? [...cross, b] : cross;
    });
  return cut(cut(face, low, 1), high, -1);
}
