// The calendar's trees, bushes and animals.
import {
  ball,
  box,
  C,
  onStand,
  ring,
  tube,
  type Part,
  type Rgb,
  type Three,
} from './holiday-parts';

const trunk = (colour: Rgb, width: number): Part =>
  tube([width * 0.6, 2.2, width], [0, 1.1, 0], colour);
export const conifer = (colour: Rgb): Part[] => [
  trunk(C.bark, 0.24),
  ...[0, 1, 2].map(i => tube([0.05, 0.9, 1.5 - i * 0.35], [0, 1.2 + i * 0.6, 0], colour)),
];
export const cones = (colour: Rgb, size: Three, y: number): Part[] =>
  ring(6, (x, z) => ball(size, [x * 0.55, y, z * 0.55], colour));
const clump = (colour: Rgb, y: number, spread: number, size: number): Part[] =>
  ring(7, (x, z, _, i) =>
    ball([size, size * 0.8, size], [x * spread, y + (i % 3) * 0.14, z * spread], colour),
  );
const bush = (berry: Rgb, size: Three): Part[] => [
  ...ring(6, (x, z) =>
    tube([0.02, 1.2, 0.05], [x * 0.2, 0.55, z * 0.2], C.bark, [z * 0.35, 0, -x * 0.35]),
  ),
  ...ring(5, (x, z) => ball(size, [x * 0.42, 1.12, z * 0.42], berry)),
  ...ring(5, (x, z) => ball(size, [x * 0.3, 0.92, z * 0.3], berry)),
  ...ring(4, (x, z) => ball(size, [x * 0.48, 1.0, z * 0.48], berry)),
];

export const NATURE_SHAPES: Record<string, Part[]> = {
  pine: [
    trunk(C.clay, 0.24),
    ...clump(C.green, 2.25, 0.5, 0.75),
    ball([0.8, 0.6, 0.8], [0, 2.75, 0], C.green),
    ...cones(C.brown, [0.12, 0.18, 0.12], 1.9),
  ],
  spruce: [...conifer(C.dark), ...cones(C.clay, [0.1, 0.36, 0.1], 1.15)],
  larch: [
    trunk(C.bark, 0.24),
    ...[1.3, 1.7, 2.1].flatMap(y =>
      ring(4, (x, z) =>
        box(
          [1.1 - y * 0.3, 0.04, 0.04],
          [x * (0.55 - y * 0.15), y, z * (0.55 - y * 0.15)],
          C.wood,
          [0, -Math.atan2(z, x), 0],
        ),
      ),
    ),
    ...cones(C.straw, [0.11, 0.13, 0.11], 1.4),
  ],
  birch: [
    trunk(C.white, 0.26),
    ...[0.4, 0.75, 1.15, 1.6].map((y, i) =>
      box([0.16, 0.05, 0.02], [i % 2 ? 0.05 : -0.04, y, -0.115 + y * 0.015], C.black),
    ),
    ...clump(C.straw, 2.3, 0.4, 0.45),
  ],
  oak: [
    trunk(C.bark, 0.55),
    ...clump(C.brown, 2.2, 0.65, 0.75),
    ...ring(5, (x, z) => ball([0.14, 0.18, 0.14], [x * 0.55, 0.09, z * 0.55], C.straw)),
  ],
  willow: [
    trunk(C.bark, 0.36),
    ball([1.3, 0.6, 1.3], [0, 2.35, 0], C.straw),
    ...ring(14, (x, z) => box([0.035, 1.3, 0.035], [x * 0.65, 1.75, z * 0.65], C.lime)),
  ],
  hedgehog: [
    ...ring(9, (x, z, a) =>
      box([0.4, 0.02, 0.22], [x * 0.5, 0.03, z * 0.5], a > 3 ? C.orange : C.straw, [0, a, 0]),
    ),
    ball([0.55, 0.4, 0.7], [0, 0.22, 0], C.brown),
    ...ring(12, (x, z) =>
      tube([0.005, 0.16, 0.05], [x * 0.2, 0.4, z * 0.24], C.bark, [z * 0.6, 0, -x * 0.6]),
    ),
    ball([0.2, 0.18, 0.24], [0, 0.18, -0.42], C.cream),
    ball([0.06, 0.06, 0.06], [0, 0.18, -0.55], C.black),
  ],
  bat: [
    tube([0.12, 1.9, 0.16], [0.45, 0.95, 0], C.bark),
    box([0.65, 0.09, 0.12], [0.18, 1.85, 0], C.bark),
    ball([0.18, 0.34, 0.16], [0, 1.55, 0], C.brown),
    ball([0.14, 0.14, 0.14], [0, 1.32, 0], C.brown),
    ...[-0.06, 0.06].map(x => tube([0.08, 0.1, 0.005], [x, 1.22, 0], C.black)),
    ...[-0.13, 0.13].map(x =>
      box([0.14, 0.42, 0.03], [x, 1.55, 0], C.black, [0, 0, x > 0 ? 0.25 : -0.25]),
    ),
  ],
  frog: [
    tube([1.1, 0.05, 1.3], [0, 0.025, 0], C.water),
    ball([0.45, 0.25, 0.5], [0, 0.17, 0], C.green),
    ...[-0.11, 0.11].flatMap(x => [
      ball([0.14, 0.14, 0.14], [x, 0.34, -0.12], C.lime),
      ball([0.07, 0.07, 0.05], [x, 0.35, -0.19], C.black),
    ]),
    ...[-0.24, 0.24].map(x => ball([0.18, 0.1, 0.34], [x, 0.09, 0.14], C.dark)),
  ],
  beaver: [
    ...ring(14, (x, z, a, i) =>
      tube([0.07, 1.1, 0.1], [x * 0.4, 0.3 + (i % 2) * 0.1, z * 0.4], i % 2 ? C.wood : C.bark, [
        0,
        -a,
        1.1,
      ]),
    ),
    ball([0.45, 0.45, 0.55], [0, 0.75, 0], C.brown),
    ball([0.3, 0.28, 0.3], [0, 1.02, -0.22], C.brown),
    box([0.1, 0.09, 0.02], [0, 0.93, -0.37], C.orange),
    box([0.2, 0.05, 0.4], [0, 0.65, 0.42], C.black, [-0.3, 0, 0]),
  ],
  pike: onStand([
    ball([0.85, 0.24, 0.22], [0, 0.35, 0], C.green),
    ball([0.36, 0.1, 0.13], [-0.5, 0.32, 0], C.dark),
    box([0.2, 0.3, 0.03], [0.5, 0.35, 0], C.dark),
    ...[-0.2, 0, 0.2].map(x => ball([0.08, 0.07, 0.24], [x, 0.4, 0], C.lime)),
    ...[-0.09, 0.09].map(z => ball([0.05, 0.05, 0.05], [-0.38, 0.4, z], C.yellow)),
  ]),
  reeds: [
    tube([1.1, 0.05, 1.2], [0, 0.025, 0], C.water),
    ...ring(9, (x, z, _, i) =>
      tube([0.02, 1.4 + (i % 3) * 0.2, 0.04], [x * 0.25, 0.75, z * 0.25], C.straw, [
        z * 0.1,
        0,
        -x * 0.1,
      ]),
    ),
    ...ring(9, (x, z, _, i) =>
      ball([0.1, 0.32, 0.1], [x * 0.33, 1.45 + (i % 3) * 0.2, z * 0.33], C.brown),
    ),
  ],
  kalyna: bush(C.red, [0.2, 0.13, 0.2]),
  rowan: [
    trunk(C.grey, 0.18),
    ...clump(C.orange, 2.2, 0.4, 0.34),
    ...ring(5, (x, z) =>
      ball([0.6, 0.12, 0.2], [x * 0.55, 2.05, z * 0.55], C.lime, [0, -Math.atan2(z, x), -0.3]),
    ),
  ],
  rosehip: bush(C.red, [0.09, 0.17, 0.09]),
};
