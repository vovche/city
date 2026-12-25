// The calendar's houseplants, each in a pot under a small glass house.
import { ball, box, C, ring, stand, tube, type Part, type Rgb, type Three } from './holiday-parts';

/** A plant in its pot inside a small glass-house frame: January outside is cold. */
function potted(leaves: Part[], watered: boolean): Part[] {
  const frame = ring(4, (x, z) =>
    box([0.03, 1.1, 0.03], [Math.sign(x + z) * 0.36, 1.3, Math.sign(z - x) * 0.36], C.white),
  );
  return [
    ...stand(),
    ...frame,
    tube([1.08, 0.05, 1.08], [0, 1.86, 0], C.water),
    tube([0.4, 0.3, 0.28], [0, 0.9, 0], C.clay),
    tube([0.36, 0.02, 0.36], [0, 1.055, 0], watered ? C.black : C.brown),
    ...leaves.map(p => ({ ...p, at: [p.at[0], p.at[1] + 1.05, p.at[2]] as Three })),
    ...(watered ? [ball([0.12, 0.18, 0.12], [0, 1.99, 0], C.blue)] : []),
  ];
}

const blade = (height: number, colour: Rgb, lean: number) =>
  (x: number, z: number): Part =>
    box([0.07, height, 0.025], [x * 0.08, height / 2, z * 0.08], colour, [z * lean, 0, -x * lean]); // prettier-ignore

const PLANTS: Record<string, Part[]> = {
  sansevieria: [
    ...ring(6, blade(0.6, C.dark, 0.14)),
    ...ring(5, (x, z) => box([0.03, 0.44, 0.03], [x * 0.1, 0.3, z * 0.1], C.lime, [z * 0.2, 0, -x * 0.2])),
  ],
  chlorophytum: [
    ...ring(14, blade(0.42, C.lime, 0.95)),
    ...ring(7, blade(0.34, C.white, 0.55)),
    ball([0.1, 0.06, 0.1], [0.36, 0.02, 0], C.lime),
  ],
  aloe: ring(9, (x, z, _, i) =>
    tube([0.01, 0.42, 0.11], [x * 0.12, 0.17, z * 0.12], i % 2 ? C.green : C.lime, [z * 0.6, 0, -x * 0.6])),
  violet: [
    ...ring(8, (x, z) => ball([0.2, 0.05, 0.16], [x * 0.17, 0.03, z * 0.17], C.green)),
    ...ring(5, (x, z) => ball([0.1, 0.07, 0.1], [x * 0.07, 0.14, z * 0.07], C.violet)),
    ball([0.05, 0.05, 0.05], [0, 0.17, 0], C.yellow),
  ],
  ficus: [
    tube([0.03, 0.55, 0.06], [0, 0.27, 0], C.bark),
    ...ring(11, (x, z, a, i) =>
      ball([0.22, 0.05, 0.12], [x * 0.15, 0.24 + i * 0.038, z * 0.15], C.dark, [0, -a, 0.35])),
  ],
}; // prettier-ignore

export const PLANT_SHAPES: Record<string, Part[]> = Object.fromEntries(
  Object.entries(PLANTS).flatMap(([id, leaves]) => [
    [id, potted(leaves, false)],
    [`${id}Watered`, potted(leaves, true)],
  ]),
);
