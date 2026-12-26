// The calendar's things of snow and ice; 'snow' parts are lumpy balls (holiday-mesh.ts).
import { ball, box, C, onStand, ring, snowLump, tube, type Part } from './holiday-parts';

/** Six arms with side branches, standing upright. */
function flake(y: number): Part[] {
  const flat = (length: number, width: number, x: number, up: number, turn: number): Part =>
    box([length, width, 0.035], [x, y + up, 0], C.water, [0, 0, turn]);
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const arm = [flat(0.42, 0.035, cos * 0.21, sin * 0.21, a)];
    for (const [along, size] of [[0.17, 0.14], [0.27, 0.11], [0.36, 0.07]] as const) {
      for (const side of [-1, 1]) {
        const turn = a + (side * Math.PI) / 3;
        const x = cos * along + (Math.cos(turn) * size) / 2;
        const up = sin * along + (Math.sin(turn) * size) / 2;
        arm.push(flat(size, 0.022, x, up, turn));
      }
    }
    return arm;
  }).flat();
} // prettier-ignore

const SCARF = C.brown;

export const SNOW_SHAPES: Record<string, Part[]> = {
  snowBall: [snowLump([0.6, 0.55, 0.6], [0, 0.26, 0])],
  snowflake: onStand([...flake(0.48), ball([0.12, 0.12, 0.06], [0, 0.48, 0], C.snow)]),
  snowSpot: [
    snowLump([1.4, 0.16, 1.5], [0, 0.04, 0]),
    snowLump([0.3, 0.2, 0.3], [0.45, 0.1, 0.3]),
    snowLump([0.22, 0.14, 0.22], [-0.5, 0.08, -0.25]),
  ],
  snowman: [
    snowLump([1.5, 0.16, 1.5], [0, 0.03, 0]),
    snowLump([0.92, 0.86, 0.92], [0, 0.45, 0]),
    snowLump([0.68, 0.64, 0.68], [0, 1.09, 0]),
    snowLump([0.48, 0.46, 0.48], [0, 1.57, 0]),
    tube([0.005, 0.28, 0.1], [0, 1.56, -0.34], C.orange, [-Math.PI / 2, 0, 0]),
    ...[-0.09, 0.09].map(x => ball([0.065, 0.065, 0.065], [x, 1.66, -0.215], C.black)),
    ...[-2, -1, 0, 1, 2].map(i =>
      ball([0.035, 0.035, 0.035], [i * 0.048, 1.45 + i * i * 0.012, -0.215 - (4 - i * i) * 0.004], C.black),
    ),
    ...[1.22, 1.07, 0.92].map(y => ball([0.075, 0.075, 0.075], [0, y, y > 1 ? -0.34 : -0.31], C.black)),
    ...[0.66, 0.46].map(y => ball([0.08, 0.08, 0.08], [0, y, -0.455], C.black)),
    tube([0.4, 0.1, 0.44], [0, 1.36, 0], SCARF),
    box([0.12, 0.42, 0.05], [0.15, 1.15, -0.34], SCARF, [-0.12, 0, 0.1]),
    ...[-1, 0, 1].map(i => box([0.02, 0.08, 0.02], [0.13 + i * 0.04, 0.91, -0.37], C.cream)),
    tube([0.3, 0.2, 0.4], [0, 1.84, 0], C.cream),
    tube([0.41, 0.07, 0.42], [0, 1.75, 0], SCARF),
    ball([0.14, 0.14, 0.14], [0, 1.99, 0], C.cream),
    ...[-1, 1].flatMap(s => [
      tube([0.025, 0.55, 0.05], [s * 0.55, 1.22, 0], C.bark, [0, 0, -s * 1.15]),
      tube([0.012, 0.22, 0.022], [s * 0.76, 1.4, 0], C.bark, [0, 0, -s * 0.35]),
      tube([0.012, 0.18, 0.022], [s * 0.82, 1.3, 0], C.bark, [0, 0, -s * 1.9]),
    ]),
  ],
  // A tuft that sticks out of the snow beside the tracks.
  dryGrass: ring(11, (x, z, _, i) =>
    tube([0.004, 0.2 + (i % 3) * 0.07, 0.012], [x * 0.06, 0.1, z * 0.06], C.straw, [z * 0.5, 0, -x * 0.5]),
  ),
}; // prettier-ignore
