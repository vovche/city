// The things of the calendar's quests. Sizes and places in metres; a thing stands on y = 0 and is
// larger than life, so it is seen.
import { ball, box, C, onStand, ring, tube, type Part, type Rgb } from './holiday-parts';
import { cones, conifer, NATURE_SHAPES } from './holiday-shapes-nature';
import { PLANT_SHAPES } from './holiday-shapes-plants';

export type { Part } from './holiday-parts';

function bird(body: Rgb, breast: Rgb, head: Rgb): Part[] {
  return [
    tube([0.07, 1.1, 0.09], [0, 0.55, 0], C.wood),
    box([0.5, 0.05, 0.08], [0, 1.1, 0], C.wood),
    ball([0.3, 0.26, 0.4], [0, 1.29, 0], body),
    ball([0.24, 0.2, 0.2], [0, 1.26, -0.13], breast),
    ball([0.2, 0.2, 0.2], [0, 1.47, -0.13], head),
    ball([0.07, 0.05, 0.06], [0.08, 1.47, -0.19], C.white),
    ball([0.07, 0.05, 0.06], [-0.08, 1.47, -0.19], C.white),
    tube([0.01, 0.1, 0.05], [0, 1.45, -0.27], C.black, [-Math.PI / 2, 0, 0]),
    box([0.1, 0.03, 0.28], [0, 1.3, 0.27], body, [-0.3, 0, 0]),
  ];
}

function feeder(full: boolean): Part[] {
  return [
    tube([0.1, 1.1, 0.12], [0, 0.55, 0], C.wood),
    box([0.75, 0.06, 0.55], [0, 1.12, 0], C.wood),
    ...[-0.34, 0.34].map(x => box([0.04, 0.4, 0.04], [x, 1.33, 0], C.wood)),
    box([0.9, 0.05, 0.4], [0, 1.6, 0.16], C.red, [0.4, 0, 0]),
    box([0.9, 0.05, 0.4], [0, 1.6, -0.16], C.red, [-0.4, 0, 0]),
    ...(full
      ? [
          box([0.6, 0.06, 0.42], [0, 1.18, 0], C.black),
          ball([0.16, 0.14, 0.22], [0.22, 1.28, -0.15], C.yellow),
          ball([0.11, 0.11, 0.11], [0.22, 1.38, -0.23], C.black),
          ball([0.16, 0.14, 0.22], [-0.2, 1.28, -0.1], C.red),
          ball([0.11, 0.11, 0.11], [-0.2, 1.38, -0.18], C.black),
        ]
      : []),
  ];
}

/** A patch of snow with a trail of prints; `print` gives one step. */
const tracks = (print: (z: number, side: number) => Part[]): Part[] => [
  tube([2, 0.04, 2], [0, 0.02, 0], C.snow),
  ...[-0.6, -0.2, 0.2, 0.6].flatMap((z, i) => print(z, i % 2 ? 1 : -1)),
  tube([0.05, 0.8, 0.05], [0.85, 0.4, 0], C.wood),
  box([0.3, 0.2, 0.04], [0.85, 0.85, 0], C.red),
];

const table = (laid: boolean): Part[] => [
  ...ring(4, (x, z) => box([0.08, 0.7, 0.08], [x * 0.55, 0.35, z * 0.55], C.wood)),
  box([1.4, 0.07, 1], [0, 0.73, 0], C.wood),
  box([1.44, 0.02, 1.04], [0, 0.775, 0], C.white),
  ...(laid
    ? [
        tube([0.42, 0.22, 0.28], [0, 0.9, 0], C.clay),
        ball([0.36, 0.14, 0.36], [0, 1.02, 0], C.straw),
        ...ring(4, (x, z) => tube([0.22, 0.04, 0.22], [x * 0.45, 0.8, z * 0.3], C.blue)),
        tube([0.05, 0.25, 0.05], [0.4, 0.9, 0.28], C.yellow),
      ]
    : []),
];

const fir = (dressed: boolean): Part[] => [
  ...conifer(C.dark),
  ...(dressed
    ? [
        ...cones(C.red, [0.16, 0.16, 0.16], 1.0),
        ...ring(5, (x, z) => ball([0.15, 0.15, 0.15], [x * 0.42, 1.6, z * 0.42], C.blue)),
        ...ring(4, (x, z) => ball([0.14, 0.14, 0.14], [x * 0.26, 2.2, z * 0.26], C.yellow)),
        ...[0, 1, 2].map(i =>
          box([0.42, 0.1, 0.06], [0, 2.95, 0], C.yellow, [0, 0, (i * Math.PI) / 3]),
        ),
      ]
    : []),
];

const dots = (on: readonly number[]): Part[] => [
  tube([0.08, 0.9, 0.08], [0, 0.45, 0], C.wood),
  box([0.7, 0.9, 0.08], [0, 1.3, 0], C.white),
  ...[1, 2, 3, 4, 5, 6].map(n => {
    const big = on.includes(n);
    const size = big ? 0.18 : 0.05;
    return ball(
      [size, size, size],
      [n <= 3 ? 0.15 : -0.15, 1.57 - ((n - 1) % 3) * 0.27, -0.06],
      big ? C.black : C.grey,
    );
  }),
];

const bauble = (colour: Rgb): Part[] =>
  onStand([
    ball([0.34, 0.34, 0.34], [0, 0.18, 0], colour),
    tube([0.07, 0.07, 0.07], [0, 0.38, 0], C.straw),
  ]);

export const SHAPES: Record<string, Part[]> = {
  marker: [box([0.22, 0.22, 0.22], [0, 0, 0], C.yellow, [0.785, 0, 0.615])],
  ...PLANT_SHAPES,
  ...NATURE_SHAPES,
  wheat: onStand(
    ring(9, (x, z) =>
      tube([0.07, 0.55, 0.02], [x * 0.1, 0.27, z * 0.1], C.straw, [z * 0.3, 0, -x * 0.3]),
    ),
  ),
  poppy: onStand([
    ...ring(5, (x, z) => tube([0.02, 0.4, 0.02], [x * 0.1, 0.2, z * 0.1], C.green)),
    ...ring(5, (x, z) => ball([0.14, 0.07, 0.14], [x * 0.1, 0.42, z * 0.1], C.red)),
  ]),
  honey: onStand([
    tube([0.3, 0.34, 0.3], [0, 0.17, 0], C.orange),
    tube([0.34, 0.06, 0.34], [0, 0.37, 0], C.wood),
  ]),
  didukh: [
    ...ring(12, (x, z) =>
      tube([0.16, 1.2, 0.03], [x * 0.16, 0.65, z * 0.16], C.straw, [z * 0.24, 0, -x * 0.24]),
    ),
    tube([0.3, 0.16, 0.3], [0, 0.6, 0], C.red),
  ],
  table: table(false),
  tableSet: table(true),
  trackHare: tracks((z, s) => [
    box([0.1, 0.02, 0.22], [s * 0.1 + 0.11, 0.05, z - 0.1], C.grey),
    box([0.1, 0.02, 0.22], [s * 0.1 - 0.11, 0.05, z - 0.1], C.grey),
    ball([0.08, 0.02, 0.08], [s * 0.1, 0.05, z + 0.08], C.grey),
    ball([0.08, 0.02, 0.08], [s * 0.1, 0.05, z + 0.18], C.grey),
  ]),
  trackFox: tracks(z => [
    ball([0.13, 0.02, 0.15], [0, 0.05, z], C.grey),
    ...[-0.06, 0, 0.06].map(x => ball([0.05, 0.02, 0.05], [x, 0.05, z - 0.11], C.grey)),
  ]),
  trackDeer: tracks((z, s) =>
    [-0.04, 0.04].map(x => ball([0.06, 0.02, 0.2], [s * 0.14 + x, 0.05, z], C.grey)),
  ),
  sink: [
    tube([0.14, 0.8, 0.2], [0, 0.4, 0], C.white),
    tube([0.7, 0.18, 0.4], [0, 0.89, 0], C.white),
    tube([0.56, 0.02, 0.56], [0, 0.985, 0], C.water),
    tube([0.06, 0.35, 0.06], [0, 1.15, 0.3], C.grey),
    box([0.06, 0.05, 0.22], [0, 1.32, 0.2], C.grey),
    box([0.16, 0.07, 0.1], [0.3, 1.02, 0], C.pink),
  ],
  snowBall: [ball([0.55, 0.55, 0.55], [0, 0.28, 0], C.snow)],
  snowflake: onStand(
    [0, 1, 2].map(i => box([0.75, 0.07, 0.05], [0, 0.45, 0], C.water, [0, 0, (i * Math.PI) / 3])),
  ),
  snowSpot: [tube([1.2, 0.08, 1.4], [0, 0.04, 0], C.snow)],
  snowman: [
    ball([0.9, 0.9, 0.9], [0, 0.45, 0], C.snow),
    ball([0.65, 0.65, 0.65], [0, 1.1, 0], C.snow),
    ball([0.45, 0.45, 0.45], [0, 1.57, 0], C.snow),
    tube([0.01, 0.26, 0.09], [0, 1.57, -0.32], C.orange, [-Math.PI / 2, 0, 0]),
    ...[-0.09, 0.09].map(x => ball([0.06, 0.06, 0.06], [x, 1.66, -0.21], C.black)),
    tube([0.24, 0.22, 0.34], [0, 1.88, 0], C.blue),
  ],
  baubleRed: bauble(C.red),
  baubleBlue: bauble(C.blue),
  baubleGold: bauble(C.yellow),
  star: onStand(
    [0, 1, 2].map(i => box([0.55, 0.12, 0.08], [0, 0.3, 0], C.yellow, [0, 0, (i * Math.PI) / 3])),
  ),
  fir: fir(false),
  firDressed: fir(true),
  pie: onStand([
    tube([0.45, 0.14, 0.4], [0, 0.07, 0], C.straw),
    ball([0.4, 0.14, 0.4], [0, 0.14, 0], C.clay),
  ]),
  teapot: onStand([
    ball([0.38, 0.32, 0.38], [0, 0.17, 0], C.blue),
    tube([0.04, 0.26, 0.09], [0.22, 0.22, 0], C.blue, [0, 0, -0.9]),
    ball([0.08, 0.08, 0.08], [0, 0.36, 0], C.white),
  ]),
  apples: onStand([
    tube([0.5, 0.14, 0.38], [0, 0.07, 0], C.wood),
    ...ring(4, (x, z) => ball([0.18, 0.17, 0.18], [x * 0.12, 0.2, z * 0.12], C.red)),
    ball([0.18, 0.17, 0.18], [0, 0.3, 0], C.yellow),
  ]),
  compass: onStand([
    tube([0.55, 0.07, 0.55], [0, 0.04, 0], C.white),
    box([0.07, 0.03, 0.22], [0, 0.1, -0.11], C.red),
    box([0.07, 0.03, 0.22], [0, 0.1, 0.11], C.blue),
  ]),
  sun: onStand([
    ball([0.6, 0.6, 0.6], [0, 0.45, 0], C.yellow),
    ...ring(10, (x, z) => ball([0.09, 0.09, 0.09], [x * 0.45, 0.45 + z * 0.45, 0], C.orange)),
  ]),
  earth: onStand([
    ball([0.45, 0.45, 0.45], [0, 0.35, 0], C.blue),
    ...ring(5, (x, z, _, i) =>
      ball([0.18, 0.14, 0.08], [x * 0.17, 0.35 + ((i % 3) - 1) * 0.1, z * 0.17], C.green),
    ),
  ]),
  moon: onStand([
    ball([0.3, 0.3, 0.3], [0, 0.3, 0], C.grey),
    ...[-0.07, 0.06].map((x, i) => ball([0.08, 0.08, 0.03], [x, 0.28 + i * 0.08, -0.14], C.black)),
  ]),
  dots6: dots([1, 2, 3, 4, 5, 6]),
  dots1: dots([1]),
  dots12: dots([1, 2]),
  feeder: feeder(false),
  feederFull: feeder(true),
  tit: bird(C.lime, C.yellow, C.black),
  bullfinch: bird(C.grey, C.red, C.black),
  sparrow: bird(C.brown, C.cream, C.clay),
  ice: onStand([
    box([0.4, 0.3, 0.35], [0, 0.16, 0], C.water, [0, 0.4, 0]),
    box([0.2, 0.18, 0.2], [0.08, 0.36, 0], C.snow, [0, 0.9, 0.2]),
  ]),
  jug: onStand([
    ball([0.42, 0.4, 0.42], [0, 0.2, 0], C.clay),
    tube([0.26, 0.2, 0.2], [0, 0.47, 0], C.clay),
    tube([0.22, 0.02, 0.22], [0, 0.575, 0], C.water),
  ]),
  kettle: onStand([
    tube([0.3, 0.3, 0.4], [0, 0.15, 0], C.grey),
    tube([0.04, 0.24, 0.08], [0.22, 0.24, 0], C.grey, [0, 0, -0.8]),
    ...[0, 1, 2].map(i =>
      ball([0.1 + i * 0.05, 0.1, 0.1 + i * 0.05], [0.34 + i * 0.06, 0.45 + i * 0.16, 0], C.white),
    ),
  ]),
  acorn: onStand([
    ball([0.24, 0.34, 0.24], [0, 0.18, 0], C.straw),
    ball([0.28, 0.14, 0.28], [0, 0.32, 0], C.bark),
    tube([0.04, 0.1, 0.04], [0, 0.42, 0], C.bark),
  ]),
  sundial: [
    tube([0.2, 0.8, 0.3], [0, 0.4, 0], C.grey),
    tube([0.8, 0.08, 0.8], [0, 0.84, 0], C.cream),
    box([0.03, 0.3, 0.38], [0, 1.0, 0], C.black, [0.7, 0, 0]),
    ...ring(12, (x, z) => ball([0.05, 0.03, 0.05], [x * 0.33, 0.89, z * 0.33], C.black)),
  ],
  balloon: [
    tube([0.02, 1.2, 0.02], [0, 0.6, 0], C.white),
    ball([0.5, 0.6, 0.5], [0, 1.5, 0], C.red),
    ball([0.1, 0.12, 0.1], [-0.13, 1.64, -0.19], C.pink),
  ],
  letter: onStand([
    box([0.45, 0.3, 0.04], [0, 0.18, 0], C.white),
    ...[-1, 1].map(s =>
      box([0.27, 0.025, 0.02], [s * 0.11, 0.25, -0.03], C.grey, [0, 0, s * 0.55]),
    ),
    ball([0.09, 0.09, 0.03], [0, 0.18, -0.04], C.red),
  ]),
  mailbox: [
    tube([0.1, 0.9, 0.1], [0, 0.45, 0], C.black),
    box([0.6, 0.75, 0.35], [0, 1.25, 0], C.yellow),
    box([0.38, 0.05, 0.02], [0, 1.42, -0.18], C.black),
    box([0.3, 0.2, 0.02], [0, 1.12, -0.18], C.blue),
  ],
  cubes: [
    box([0.45, 0.45, 0.45], [-0.25, 0.23, 0], C.red, [0, 0.3, 0]),
    box([0.45, 0.45, 0.45], [0.28, 0.23, 0], C.blue, [0, -0.2, 0]),
    box([0.45, 0.45, 0.45], [0, 0.69, 0], C.yellow, [0, 0.7, 0]),
    ball([0.3, 0.3, 0.3], [0, 1.08, 0], C.green),
  ],
  book: onStand([
    ...[-1, 1].map(s => box([0.34, 0.04, 0.42], [s * 0.17, 0.12, 0], C.white, [0, 0, s * 0.25])),
    box([0.74, 0.03, 0.46], [0, 0.04, 0], C.blue),
  ]),
};
