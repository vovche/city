// Walls, piers, doorways, windows and the stucco on them.
import type { Builder, Paint } from './builder';
import type { Pictures } from './pictures';
import { BAY, DOOR_HALF, DOOR_HEIGHT, NAVE_U, NAVE_V, OPENINGS, PIER } from './plan';
import { MOULDING } from './palette';
import { ceilingAt, SPRING, vaults } from './vaults';
import { CORNICE_Y, piers } from './piers';
import { narthex, passages } from './rooms';
import { relief, wall, type Hole, type Spot } from './walls';

/** A wall of the nave: its top follows the vaults just inside it. */
function naveWall(builder: Builder, from: Spot, to: Spot, holes: Hole[]): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  wall(builder, {
    from,
    to,
    holes,
    height: s => ceilingAt(from[0] + ux * s - uz * 0.02, from[1] + uz * s + ux * 0.02),
  });
  band(builder, from, to, CORNICE_Y, holes);
}

/** A moulding of two steps along a wall, broken where a hole crosses it. */
function band(builder: Builder, from: Spot, to: Spot, y: number, holes: readonly Hole[]): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const gaps = holes
    .filter(h => h.y0 < y + 0.45 && h.y1 > y)
    .map(h => [h.at - h.half, h.at + h.half]);
  const run = (a: number, b: number): void => {
    for (const [low, high, out] of [
      [0, 0.22, 0.14],
      [0.22, 0.45, 0.3],
    ] as const) {
      const p = (s: number, d: number, h: number): [number, number, number] => [
        from[0] + ux * s - uz * d,
        y + h,
        from[1] + uz * s + ux * d,
      ];
      const n: [number, number, number] = [-uz, 0, ux];
      for (const [h, d0, d1, normal] of [
        [low, out, out, n],
        [high, out, 0, [0, 1, 0]],
        [low, 0, out, [0, -1, 0]],
      ] as const)
        builder.sheet(
          (s, t) => ({
            p: p(
              a + (b - a) * s,
              d0 + (d1 - d0) * t,
              h === low && d0 === d1 ? low + (high - low) * t : h,
            ),
            n: normal as [number, number, number],
          }),
          builder.steps(b - a, 0.8),
          1,
          MOULDING,
        );
    }
  };
  let start = 0;
  for (const [a, b] of gaps.sort((x, z) => x[0]! - z[0]!)) {
    if (a! > start) run(start, a!);
    start = b!;
  }
  if (length > start) run(start, length);
}

export function shell(builder: Builder, pictures: Pictures): void {
  const pane = pictures.window;
  const window = (at: number, half: number, y0: number, y1: number): Hole => ({
    at,
    half,
    y0,
    y1,
    arch: half,
    depth: 0.7,
    glass: pane,
  });
  const door: Omit<Hole, 'at'> = { half: DOOR_HALF, y0: 0, y1: DOOR_HEIGHT, arch: DOOR_HALF };
  const openings = (middle: number, sign: number): Hole[] =>
    OPENINGS.map(o => ({
      at: middle + sign * o.v,
      half: o.half,
      y0: 0,
      y1: o.height,
      arch: o.half,
    }));
  const stucco: Paint = { color: [1, 1, 1], region: pictures.crest };

  builder.room('nave');
  vaults(builder);
  // North and south: the doors, two tiers of windows and a tall one over the door.
  for (const sv of [-1, 1]) {
    const from: Spot = [sv * PIER, sv * NAVE_V];
    const to: Spot = [-sv * PIER, sv * NAVE_V];
    naveWall(builder, from, to, [
      { at: PIER, ...door },
      window(PIER, 1.3, 6.9, 10.2),
      window(PIER, 1.1, 12, 14.6),
      ...[PIER - 5.4, PIER + 5.4].flatMap(at => [
        window(at, 0.75, 2, 5),
        window(at, 0.65, 7.2, 10),
      ]),
    ]);
    relief(builder, [0, 5.1, sv * NAVE_V], [0, -sv], 4.6, 1.7, stucco);
    for (const u of [-5.4, 5.4])
      relief(builder, [u, 5.75, sv * NAVE_V], [0, -sv], 2.4, 0.9, stucco);
  }
  // The four cut corners.
  const corner = Math.hypot(NAVE_U - PIER, NAVE_V - PIER);
  const corners: [Spot, Spot][] = [
    [
      [-NAVE_U, -PIER],
      [-PIER, -NAVE_V],
    ],
    [
      [PIER, -NAVE_V],
      [NAVE_U, -PIER],
    ],
    [
      [NAVE_U, PIER],
      [PIER, NAVE_V],
    ],
    [
      [-PIER, NAVE_V],
      [-NAVE_U, PIER],
    ],
  ];
  for (const [a, b] of corners) {
    naveWall(builder, a, b, [window(corner / 2, 0.75, 2, 5), window(corner / 2, 0.65, 7.2, 10)]);
  }
  // West: the three openings from the narthex, the archangel over the middle one.
  naveWall(
    builder,
    [-NAVE_U, PIER],
    [-NAVE_U, -PIER],
    [...openings(PIER, -1), window(PIER - 5.4, 0.65, 7.2, 10), window(PIER + 5.4, 0.65, 7.2, 10)],
  );
  relief(builder, [-NAVE_U, 5.5, 0], [1, 0], 4.2, 1.5, stucco);
  relief(builder, [-NAVE_U, 8.3, 0], [1, 0], 2.4, 3.6, {
    color: [1, 1, 1],
    region: pictures.archangel,
  });
  relief(builder, [-NAVE_U, 12.6, 0], [1, 0], 5, 1.9, stucco);
  // East: behind the iconostasis, a high window over it.
  naveWall(builder, [NAVE_U, -PIER], [NAVE_U, PIER], [window(PIER, 1.2, 13.4, 15.8)]);

  piers(builder, pictures);
  ties(builder);
  narthex(builder, pictures, window, openings);
  passages(builder, pictures);
}

/** Three iron ties under every one of the four great arches, painted white. */
function ties(builder: Builder): void {
  const y = SPRING + 0.55;
  for (const at of [-7, -5.6, -4.2, 4.2, 5.6, 7]) {
    builder.tube(
      [
        [at, y, -BAY],
        [at, y, BAY],
      ],
      0.035,
      MOULDING,
      4,
    );
    builder.tube(
      [
        [-BAY, y, at],
        [BAY, y, at],
      ],
      0.035,
      MOULDING,
      4,
    );
  }
}
