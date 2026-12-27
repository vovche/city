import type { Scene } from '@babylonjs/core/scene';
import { createPen, type Pen } from '../police/draw';
import { chalk, dark, iron, label, lamp, officeLight, sign, tile, white } from './finishes';
import { desk } from './desk';

const plaster = tile(0);
const wall = tile(1, 0.06);
const wood = tile(3, 0.09, [0.63, 0.65, 0.68]);

function shell({ box, level, plate }: Pen) {
  // Speckled linoleum and the narrow joints of the acoustic ceiling.
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const u = -3.2 + i * 0.8,
        v = -2 + j * 0.8;
      level(u, u + 0.8, v, v + 0.8, 0, tile(2, 0.064));
      level(u, u + 0.795, v, v + 0.795, 3, tile(11), false);
    }
  level(-3.2, 3.2, -2, 4.4, 3.006, iron, false);
  for (const [low, high, paint] of [
    [0, 1.26, wall],
    [1.26, 3.1, plaster],
    [1.245, 1.282, chalk],
    [0, 0.092, wood],
  ] as const) {
    const d = high - low < 0.1 ? 0.024 : 0;
    box(-3.31, -3.2 + d, low, high, -2, 4.4, paint);
    box(3.2 - d, 3.31, low, high, -2, 4.4, paint);
    box(-3.2, 3.2, low, high, -2.16, -2 + d, paint);
    box(-3.2, 1.39, low, high, 4.4 - d, 4.56, paint);
    box(2.48, 3.2, low, high, 4.4 - d, 4.56, paint);
    if (!d) box(-3.2, 3.2, low, high, 5.66, 5.72, paint);
  }
  // An open doorway to a short corridor where the constable arrives.
  box(1.39, 2.48, 2.17, 3.12, 4.4, 4.56, plaster);
  level(1.2, 3.5, 4.4, 5.72, 0, tile(2));
  box(3.21, 3.3, 0, 3.1, 4.4, 5.71, plaster);
  for (const x of [1.32, 2.429]) box(x, x + 0.11, 0, 2.25, 4.363, 4.59, wood);
  box(1.327, 2.533, 2.145, 2.246, 4.363, 4.59, wood);
  box(1.43, 1.49, 0, 2.14, 4.573, 5.55, wood);
  box(1.47, 1.56, 1, 1.035, 5.234, 5.467, iron);
  box(-0.986, 0.917, 1.909, 2.54, 4.337, 4.405, wood);
  plate(-0.035, 2.224, 4.335, 'front', 1.875, 0.602, sign);
  box(3.131, 3.206, 1.21, 2.26, 0.714, 2.217, wood);
  plate(3.129, 1.735, 1.465, 'left', 1.45, 1.025, tile(6));
  for (const [x, v] of [
    [0.45, 2.9],
    [-0.61, -0.28],
  ] as const) {
    box(x - 0.74, x + 0.74, 2.91, 2.992, v - 0.193, v + 0.193, chalk);
    box(x - 0.698, x + 0.698, 2.876, 2.919, v - 0.151, v + 0.151, lamp);
    for (let i = -6; i <= 6; i++)
      box(x + i * 0.1, x + i * 0.1 + 0.009, 2.868, 2.916, v - 0.163, v + 0.163, iron);
  }
}

function windowAndHeat({ box, plate, builder }: Pen, night: boolean) {
  plate(-3.196, 1.762, 1.682, 'right', 2.62, 1.83, { ...tile(night ? 9 : 8), glow: true });
  for (const y of [0.839, 2.026, 2.657]) box(-3.201, -3.074, y, y + 0.062, 0.31, 3.053, chalk);
  for (const v of [0.313, 1.135, 2.136, 2.986])
    box(-3.19, -3.065, 0.84, 2.716, v, v + 0.067, chalk);
  box(-3.197, -2.908, 0.803, 0.86, 0.206, 3.126, chalk);
  // A roller blind partly drawn and its beaded cord.
  box(-3.181, -2.961, 2.691, 2.79, 0.245, 3.097, chalk);
  for (let i = 0; i < (night ? 24 : 11); i++) {
    const y = 2.652 - i * 0.046;
    box(-3.04, -2.987, y, y + 0.021, 0.278, 3.076, chalk);
  }
  for (const v of [0.31, 3.027])
    builder.tube(
      [
        [-3, 2.726, -v],
        [-3, 1.42, -v],
      ],
      0.008,
      iron,
    );
  box(-3.168, -3.091, 0.131, 0.682, 0.593, 2.718, iron);
  for (let i = 0; i < 21; i++) {
    const v = 0.61 + i * 0.1;
    box(-3.127, -2.965, 0.11, 0.702, v, v + 0.065, chalk);
  }
  for (const y of [0.155, 0.644])
    builder.tube(
      [
        [-3.091, y, -2.61],
        [-3.091, y, -3.41],
        [-3.091, 0, -3.41],
      ],
      0.026,
      chalk,
    );
}

function archive({ box, plate }: Pen) {
  box(-2.87, -1.187, 0.085, 2.37, 4.24, 4.375, dark);
  for (const u of [-2.897, -2.045, -1.214]) box(u, u + 0.044, 0.026, 2.396, 3.908, 4.376, wood);
  for (let i = 0; i < 6; i++) {
    const y = 0.103 + i * 0.451;
    box(-2.89, -1.17, y, y + 0.04, 3.89, 4.375, wood);
    if (i === 5) break;
    for (const u of [-2.837, -1.978]) {
      const high = i % 2 ? 0.387 : 0.36;
      box(u, u + 0.746, y + 0.041, y + high, 3.988, 4.249, tile(13));
      plate(
        u + 0.373,
        y + 0.041 + (high - 0.041) * 0.5,
        3.986,
        'front',
        0.746,
        high - 0.041,
        tile(u < -2 === (i % 2 === 1) ? 5 : 4),
      );
    }
  }
  plate(-1.594, 2.502, 4.39, 'front', 0.497, 0.162, label);
}

export function buildRoom(scene: Scene, night: boolean) {
  const p = createPen(white, officeLight(night));
  shell(p);
  windowAndHeat(p, night);
  archive(p);
  desk(p);
  return p.builder.toMesh('intake/room', scene);
}
