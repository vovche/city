import type { Pen } from '../police/draw';
import { chalk, dark, deskPlate, iron, tile, trim } from './finishes';

const panel = tile(3, 0.09, [0.75, 0.72, 0.69]);
const finish = tile(3, 0.16);
const seat = tile(10, 0.09);

function chair({ box, builder }: Pen, u: number, v: number) {
  box(u - 0.245, u + 0.245, 0.41, 0.49, v - 0.23, v + 0.22, seat);
  box(u - 0.23, u + 0.23, 0.62, 1.08, v + 0.203, v + 0.284, seat);
  for (const a of [-1, 1]) {
    const x = u + a * 0.19;
    builder.tube(
      [
        [x, 0.95, -v - 0.26],
        [x, 0.058, -v - 0.163],
        [x, 0.05, -v + 0.194],
        [x, 0.441, -v + 0.194],
      ],
      0.016,
      trim,
      7,
    );
    box(x - 0.056, x + 0.056, 0.03, 0.067, v - 0.21, v - 0.165, dark);
    box(x - 0.056, x + 0.056, 0.03, 0.067, v + 0.148, v + 0.21, dark);
  }
}

function computer({ box, builder, plate }: Pen) {
  // Feet, pedestal, rear case, panel, power light, cable to the tower below.
  box(0.48, 0.78, 0.785, 0.803, 1.71, 1.91, trim);
  box(0.591, 0.669, 0.8, 1.044, 1.78, 1.845, dark);
  box(0.43, 0.83, 1, 1.184, 1.69, 1.772, trim);
  box(0.349, 0.911, 0.926, 1.254, 1.739, 1.793, dark);
  plate(0.63, 1.09, 1.795, 'back', 0.536, 0.294, { color: [0.27, 0.46, 0.58], glow: true });
  plate(0.63, 1.09, 1.688, 'front', 0.366, 0.155, tile(14));
  box(0.853, 0.867, 0.936, 0.942, 1.737, 1.747, { color: [0.23, 0.77, 0.53], glow: true });
  builder.tube(
    [
      [0.694, 1.01, -1.69],
      [0.751, 0.804, -1.615],
      [0.929, 0.8, -1.82],
      [0.924, 0.799, -2.36],
      [0.931, 0.257, -2.362],
    ],
    0.006,
    dark,
  );
  box(0.32, 0.747, 0.784, 0.808, 2, 2.185, trim);
  for (let i = 0; i < 5; i++) {
    const v = 2.015 + i * 0.032;
    box(0.333, 0.735, 0.806, 0.818, v, v + 0.025, dark);
  }
  box(0.85, 0.935, 0.79, 0.823, 2.035, 2.145, trim);
  box(0.74, 0.964, 0.033, 0.575, 1.735, 2.195, dark);
  plate(0.851, 0.316, 2.196, 'back', 0.195, 0.372, tile(14));
}

function stationery({ box, level, builder }: Pen) {
  // In-tray, archive file, open form and pen with steel nib.
  box(-0.901, -0.508, 0.785, 0.803, 1.78, 2.068, trim);
  box(-0.893, -0.517, 0.804, 0.862, 1.788, 2.047, chalk);
  level(-0.892, -0.518, 1.79, 2.046, 0.863, tile(13));
  for (const x of [-0.911, -0.518]) box(x, x + 0.02, 0.801, 0.871, 1.767, 2.068, trim);
  box(-0.386, 0.163, 0.784, 0.801, 1.72, 2.078, tile(13));
  level(-0.37, -0.128, 1.737, 2.056, 0.803, tile(12));
  level(-0.105, 0.128, 1.737, 2.056, 0.803, tile(12));
  builder.tube(
    [
      [0.21, 0.793, -1.696],
      [0.309, 0.793, -1.879],
    ],
    0.008,
    trim,
  );
  builder.tube(
    [
      [0.21, 0.793, -1.696],
      [0.202, 0.793, -1.68],
    ],
    0.006,
    iron,
  );
  // Enamel mug, loop handle and coffee.
  builder.lathe(
    [-0.65, 0.785, -2.19],
    [
      [0.042, 0],
      [0.049, 0.109],
      [0.045, 0.111],
      [0.041, 0.09],
    ],
    chalk,
    16,
  );
  builder.lathe(
    [-0.65, 0.785, -2.19],
    [
      [0.041, 0.09],
      [0, 0.09],
    ],
    { color: [0.19, 0.113, 0.07] },
    16,
  );
  builder.tube(
    [
      [-0.69, 0.874, -2.19],
      [-0.727, 0.873, -2.19],
      [-0.734, 0.829, -2.19],
      [-0.69, 0.807, -2.19],
    ],
    0.007,
    chalk,
    7,
  );
}

export function desk(p: Pen) {
  const { box, plate } = p;
  box(-1.138, 1.138, 0.734, 0.784, 1.385, 2.32, finish);
  box(-1.115, 1.115, 0.708, 0.734, 1.408, 2.295, trim);
  box(-1.06, 1.06, 0.165, 0.722, 1.523, 1.556, panel);
  for (const x of [-1.093, 1.044]) box(x, x + 0.049, 0.02, 0.722, 1.441, 2.269, panel);
  box(-1.03, -0.568, 0.061, 0.686, 1.621, 2.25, trim);
  for (let i = 0; i < 3; i++) {
    const y = 0.066 + i * 0.207;
    box(-1.023, -0.576, y, y + 0.197, 2.248, 2.268, finish);
    box(-0.91, -0.69, y + 0.129, y + 0.15, 2.268, 2.302, iron);
  }
  box(-0.994, -0.601, 0.785, 0.805, 1.445, 1.546, trim);
  box(-0.984, -0.611, 0.805, 0.894, 1.461, 1.484, iron);
  plate(-0.797, 0.849, 1.459, 'front', 0.369, 0.086, deskPlate);
  computer(p);
  stationery(p);
  chair(p, -0.162, 3.54);
  for (const u of [1.73, 2.35]) chair(p, u, -1.65);
}
