// The footprints of the tracks quest as relief: a patch of snow with the prints of one animal
// pressed into it, shaped after the illustrations. Pure: a height field as vertex data.

/** A tapered stroke pressed into the snow: x, z and radius of both ends, m. -z is forward. */
type Stroke = readonly [number, number, number, number, number, number];
export type PrintShape = 'trackHare' | 'trackFox' | 'trackDeer';

export const PATCH = { wide: 1.8, long: 2.6, cell: 0.012 } as const;
/** Heights, m: the patch lies on the ground, the prints stay above it. */
const RISE = 0.085;
const DEEP = 0.07;
const RIM = 0.016;
/** The colour of lying snow (light/snow-glsl.ts), in the depth of a print, and its darkest. */
const SNOW = [0.86, 0.885, 0.92];
const HOLLOW = [0.6, 0.67, 0.78];
const FLOOR = [0.36, 0.43, 0.56];

const oval = (x: number, z: number, wide: number, long: number, turn = 0): Stroke => {
  const half = Math.max(0, (long - wide) / 2);
  const [dx, dz] = [Math.sin(turn) * half, -Math.cos(turn) * half];
  return [x - dx, z - dz, wide / 2, x + dx, z + dz, wide / 2];
};

/** Long hind feet side by side in front, the small round fore feet one behind another. */
const hare = (z: number): Stroke[] => [
  ...[-1, 1].flatMap(side => {
    const x = side * 0.16;
    const lean = side * 0.14;
    return [
      [x - side * 0.02, z - 0.04, 0.042, x + side * 0.012, z - 0.22, 0.07] as Stroke,
      ...[-1.5, -0.5, 0.5, 1.5].map(i =>
        oval(
          x + side * 0.02 + i * 0.038,
          z - 0.305 + Math.abs(i) * 0.022,
          0.034,
          0.056,
          lean + i * 0.2,
        ),
      ),
    ];
  }),
  ...[
    [0.025, 0.09],
    [-0.025, 0.28],
  ].flatMap(([x, dz]) => [
    oval(x!, z + dz!, 0.105, 0.12),
    ...[-1, 0, 1].map(i =>
      oval(x! + i * 0.035, z + dz! - 0.085 + Math.abs(i) * 0.018, 0.028, 0.04),
    ),
  ]),
];

/** A triangular pad, four toes and the points of the claws. */
const fox = (x: number, z: number): Stroke[] => [
  [x - 0.038, z + 0.062, 0.032, x, z + 0.022, 0.03],
  [x + 0.038, z + 0.062, 0.032, x, z + 0.022, 0.03],
  ...[
    [-0.082, -0.012, -0.38],
    [-0.031, -0.078, -0.1],
    [0.031, -0.078, 0.1],
    [0.082, -0.012, 0.38],
  ].flatMap(([dx, dz, turn]) => [
    oval(x + dx!, z + dz!, 0.048, 0.072, turn),
    oval(x + dx! + Math.sin(turn!) * 0.065, z + dz! - Math.cos(turn!) * 0.065, 0.016, 0.034, turn),
  ]),
];

/** A cloven hoof, pointed forward, and the two dew claws behind it. */
const deer = (x: number, z: number): Stroke[] =>
  [-1, 1].flatMap(side => [
    [x + side * 0.058, z + 0.045, 0.047, x + side * 0.018, z - 0.17, 0.006] as Stroke,
    [x + side * 0.055, z + 0.05, 0.043, x + side * 0.052, z - 0.04, 0.035] as Stroke,
    [x + side * 0.068, z + 0.15, 0.024, x + side * 0.1, z + 0.19, 0.008] as Stroke,
  ]);

const TRAILS: Record<PrintShape, Stroke[]> = {
  trackHare: [...hare(-0.62), ...hare(0.66)],
  trackFox: [-1.05, -0.63, -0.21, 0.21, 0.63, 1.05].flatMap((z, i) => fox(i % 2 ? 0.06 : -0.06, z)),
  trackDeer: [
    [-0.12, -0.8],
    [0.12, 0],
    [-0.12, 0.8],
  ].flatMap(([x, z]) => deer(x!, z!)),
};
export const isPrint = (shape: string): shape is PrintShape => shape in TRAILS;

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Distance from (x, z) to the nearest print, m; negative inside. */
export function printDistance(shape: PrintShape, x: number, z: number): number {
  let best = 1;
  for (const [ax, az, ar, bx, bz, br] of TRAILS[shape]) {
    const [dx, dz] = [bx - ax, bz - az];
    const length = dx * dx + dz * dz;
    const t = length ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - ar - (br - ar) * t;
    if (d < best) best = d;
  }
  return best;
}

const grain = (x: number, z: number): number =>
  Math.sin(x * 9.1 + Math.sin(z * 6.3) * 2) * Math.sin(z * 7.7 + Math.sin(x * 5.2) * 2);

export interface Relief {
  positions: number[];
  indices: number[];
  colors: number[];
}

export function printRelief(shape: PrintShape): Relief {
  const { wide, long, cell } = PATCH;
  const nx = Math.round(wide / cell) + 1;
  const nz = Math.round(long / cell) + 1;
  const height = new Float32Array(nx * nz);
  const depth = new Float32Array(nx * nz);
  const shown = new Float32Array(nx * nz);
  const positions: number[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = (i / (nx - 1) - 0.5) * wide;
      const z = (j / (nz - 1) - 0.5) * long;
      const d = printDistance(shape, x, z);
      const pressed = smooth(0.012, -0.022, d);
      // Only the snow round the prints shows; it thins out into the lying snow, with no outline.
      const border = smooth(1, 0.8, Math.max(Math.abs((2 * x) / wide), Math.abs((2 * z) / long)));
      const lies = smooth(0.24, 0.05, d + grain(x * 1.7, z * 1.7) * 0.03) * border;
      const rim = Math.exp(-(((d - 0.028) / 0.017) ** 2)) * RIM;
      const at = j * nx + i;
      depth[at] = pressed;
      shown[at] = lies;
      height[at] = lies * (RISE + grain(x, z) * 0.01 + rim - pressed * DEEP);
      positions.push(x, height[at]!, z);
    }
  }
  const colors: number[] = [];
  const indices: number[] = [];
  const h = (i: number, j: number): number =>
    height[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]!;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const at = j * nx + i;
      const pressed = depth[at]!;
      // Painted light from the far left, as in the pictures: the near wall of a hollow is dark.
      const slope = (h(i + 2, j + 2) - h(i - 2, j - 2)) / (cell * 4 * Math.SQRT2);
      const light = 1 + Math.max(-0.2, Math.min(0.1, slope * 0.16));
      const inner = smooth(0.25, 1, pressed);
      for (let k = 0; k < 3; k++) {
        const wall = SNOW[k]! + (HOLLOW[k]! - SNOW[k]!) * smooth(0, 0.6, pressed);
        const tone = wall + (FLOOR[k]! - wall) * inner * 0.75;
        colors.push(Math.min(1, tone * light));
      }
      colors.push(Math.min(1, shown[at]! * 1.6));
      // Cells with nothing to show are left out.
      const seen = shown[at]! + shown[at + 1]! + shown[at + nx]! + shown[at + nx + 1]!;
      if (i < nx - 1 && j < nz - 1 && seen > 0)
        indices.push(at, at + 1, at + nx, at + 1, at + nx + 1, at + nx);
    }
  }
  return { positions, indices, colors };
}
