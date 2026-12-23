// Shape of the hero cars: longitudinal curves (knots over z, nose at −z) that the body loft
// samples into cross-sections, plus the z marks that split glass, pillars and doors.
// Footprints match CAR_DIMENSIONS, so collision and boarding do not change.
import type { CarKind } from '../../traffic/car-model';

export type Knots = readonly (readonly [number, number])[];

export interface HeroSpec {
  noseZ: number;
  tailZ: number;
  /** Plan rounding of the nose/tail: z depth of the closing region, m. */
  noseRound: number;
  tailRound: number;
  /** Superellipse exponent of the plan corners (higher = squarer). */
  cornerExponent: number;
  /** Body half width at the widest line (hips/arches included). */
  halfWidth: Knots;
  /** Belt line in the cabin, hood and trunk surfaces elsewhere. */
  deckY: Knots;
  /** Greenhouse height above the deck (0 outside the cabin). */
  roofH: Knots;
  /** Keypoint heights below the shoulder: hip (widest), waist (scallop), crease, sill, floor. */
  hipY: Knots;
  waistY: Knots;
  creaseY: Knots;
  sillY: Knots;
  floorY: Knots;
  /** Inset from the widest line to the glass base, and glass lean at full greenhouse height. */
  beltInset: number;
  tumble: number;
  shoulderDrop: number;
  /** Side scallop depth at the waist, m. */
  scallop: number;
  /** Hood/roof crown height, m. */
  crown: number;
  /** z offset of each keypoint at the very nose/tail (top to bottom, 10 keypoints). */
  noseRake: readonly number[];
  tailRake: readonly number[];
  /** Depth over which the rake blends into the body, m. */
  rakeDepth: number;
  /** Greenhouse marks: windshield base, roof front, roof rear, rear glass base. */
  cowlZ: number;
  roofFrontZ: number;
  roofRearZ: number;
  rearBaseZ: number;
  /** Side glass ends here (C pillar starts); B pillar centre; door cut lines. */
  cPillarZ: number;
  bPillarZ: number;
  frontDoorZ: number;
  rearDoorZ: number;
  archZ: readonly [number, number];
  archRadius: number;
  wheelRadius: number;
  tyreWidth: number;
  /** Wheel centre half track, m. */
  trackHalf: number;
  /** Optional trunk lip spoiler height, m (0 = none). */
  spoiler: number;
  /** Separate trunk lid (sedan) rather than a hatch (hatchback/van). */
  hatch: boolean;
}

const SEDAN: HeroSpec = {
  noseZ: -2.09,
  tailZ: 2.09,
  noseRound: 0.36,
  tailRound: 0.3,
  cornerExponent: 3,
  halfWidth: [
    [-1.73, 0.83],
    [-1.3, 0.885],
    [-0.85, 0.872],
    [0.2, 0.872],
    [1.25, 0.89],
    [1.79, 0.85],
  ],
  deckY: [
    [-2.09, 0.66],
    [-1.6, 0.77],
    [-0.8, 0.89],
    [0.0, 0.915],
    [1.2, 0.94],
    [1.75, 0.955],
    [2.09, 0.965],
  ],
  roofH: [
    [-0.8, 0],
    [-0.45, 0.2],
    [-0.02, 0.385],
    [0.4, 0.405],
    [0.78, 0.37],
    [1.15, 0.19],
    [1.46, 0],
  ],
  hipY: [
    [-2.09, 0.56],
    [-1.6, 0.66],
    [0, 0.69],
    [1.6, 0.71],
    [2.09, 0.69],
  ],
  waistY: [
    [-2.09, 0.44],
    [0, 0.5],
    [2.09, 0.5],
  ],
  creaseY: [
    [-2.09, 0.27],
    [0, 0.33],
    [2.09, 0.3],
  ],
  sillY: [
    [-2.09, 0.15],
    [0, 0.18],
    [2.09, 0.19],
  ],
  floorY: [
    [-2.09, 0.17],
    [0, 0.15],
    [2.09, 0.2],
  ],
  beltInset: 0.085,
  tumble: 0.15,
  shoulderDrop: 0.035,
  scallop: 0.045,
  crown: 0.05,
  noseRake: [0.22, 0.2, 0.17, 0.14, 0.09, 0.035, 0.012, 0, 0.02, 0.08],
  tailRake: [0.16, 0.15, 0.13, 0.07, 0.0, 0.05, 0.025, 0.035, 0.08, 0.16],
  rakeDepth: 0.55,
  cowlZ: -0.8,
  roofFrontZ: -0.02,
  roofRearZ: 0.78,
  rearBaseZ: 1.46,
  cPillarZ: 0.98,
  bPillarZ: 0.12,
  frontDoorZ: -0.86,
  rearDoorZ: 0.86,
  archZ: [-1.3, 1.3],
  archRadius: 0.39,
  wheelRadius: 0.345,
  tyreWidth: 0.235,
  trackHalf: 0.75,
  spoiler: 0.035,
  hatch: false,
};

const HATCHBACK: HeroSpec = {
  ...SEDAN,
  noseZ: -1.95,
  tailZ: 1.95,
  noseRound: 0.34,
  tailRound: 0.22,
  halfWidth: [
    [-1.61, 0.82],
    [-1.2, 0.87],
    [-0.8, 0.86],
    [0.2, 0.86],
    [1.18, 0.875],
    [1.73, 0.84],
  ],
  deckY: [
    [-1.95, 0.7],
    [-1.5, 0.79],
    [-0.75, 0.9],
    [0.0, 0.93],
    [1.2, 0.97],
    [1.95, 0.99],
  ],
  roofH: [
    [-0.75, 0],
    [-0.4, 0.21],
    [0.05, 0.41],
    [0.9, 0.42],
    [1.45, 0.39],
    [1.78, 0.3],
    [1.9, 0.0],
  ],
  hipY: [
    [-1.95, 0.6],
    [-1.5, 0.68],
    [0, 0.7],
    [1.95, 0.74],
  ],
  waistY: [
    [-1.95, 0.44],
    [1.95, 0.5],
  ],
  creaseY: [
    [-1.95, 0.27],
    [1.95, 0.31],
  ],
  sillY: [
    [-1.95, 0.15],
    [0, 0.19],
    [1.95, 0.2],
  ],
  floorY: [
    [-1.95, 0.17],
    [1.95, 0.2],
  ],
  tailRake: [0.16, 0.15, 0.13, 0.1, 0.06, 0.02, 0.0, 0.02, 0.05, 0.12],
  cowlZ: -0.75,
  roofFrontZ: 0.05,
  roofRearZ: 1.45,
  rearBaseZ: 1.9,
  cPillarZ: 1.22,
  bPillarZ: 0.15,
  frontDoorZ: -0.8,
  rearDoorZ: 1.05,
  archZ: [-1.2, 1.2],
  archRadius: 0.385,
  wheelRadius: 0.325,
  tyreWidth: 0.225,
  trackHalf: 0.74,
  spoiler: 0.03,
  hatch: true,
};

const VAN: HeroSpec = {
  ...SEDAN,
  noseZ: -2.26,
  tailZ: 2.26,
  noseRound: 0.4,
  tailRound: 0.2,
  cornerExponent: 3.4,
  halfWidth: [
    [-1.86, 0.88],
    [-1.45, 0.95],
    [-1.0, 0.94],
    [1.0, 0.94],
    [1.45, 0.95],
    [2.06, 0.92],
  ],
  deckY: [
    [-2.26, 0.78],
    [-1.75, 0.9],
    [-1.25, 1.04],
    [0.0, 1.08],
    [2.26, 1.12],
  ],
  roofH: [
    [-1.25, 0],
    [-0.95, 0.32],
    [-0.45, 0.78],
    [0.2, 0.86],
    [1.6, 0.86],
    [2.05, 0.8],
    [2.2, 0.0],
  ],
  hipY: [
    [-2.26, 0.62],
    [-1.6, 0.74],
    [0, 0.78],
    [2.26, 0.8],
  ],
  waistY: [
    [-2.26, 0.46],
    [2.26, 0.54],
  ],
  creaseY: [
    [-2.26, 0.28],
    [2.26, 0.34],
  ],
  sillY: [
    [-2.26, 0.17],
    [0, 0.22],
    [2.26, 0.24],
  ],
  floorY: [
    [-2.26, 0.2],
    [2.26, 0.24],
  ],
  beltInset: 0.08,
  tumble: 0.12,
  noseRake: [0.3, 0.28, 0.25, 0.2, 0.09, 0.03, 0.01, 0, 0.02, 0.08],
  tailRake: [0.05, 0.05, 0.04, 0.03, 0.02, 0.01, 0.0, 0.01, 0.03, 0.1],
  cowlZ: -1.25,
  roofFrontZ: -0.4,
  roofRearZ: 2.0,
  rearBaseZ: 2.2,
  cPillarZ: 1.75,
  bPillarZ: -0.05,
  frontDoorZ: -1.0,
  rearDoorZ: 1.0,
  archZ: [-1.45, 1.45],
  archRadius: 0.4,
  wheelRadius: 0.34,
  tyreWidth: 0.235,
  trackHalf: 0.8,
  spoiler: 0.0,
  hatch: true,
};

export const HERO_SPECS: Record<CarKind, HeroSpec> = {
  sedan: SEDAN,
  hatchback: HATCHBACK,
  van: VAN,
};

/** Monotone cubic (Fritsch–Carlson) through knots; clamps outside. Returns a sampler. */
export function curve(knots: Knots): (z: number) => number {
  const n = knots.length;
  const xs = knots.map(k => k[0]);
  const ys = knots.map(k => k[1]);
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) slopes.push((ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!));
  const tangents: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) tangents.push(slopes[0] ?? 0);
    else if (i === n - 1) tangents.push(slopes[n - 2] ?? 0);
    else {
      const a = slopes[i - 1]!;
      const b = slopes[i]!;
      tangents.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    }
  }
  return (z: number): number => {
    if (n === 1 || z <= xs[0]!) return ys[0]!;
    if (z >= xs[n - 1]!) return ys[n - 1]!;
    let i = 0;
    while (z > xs[i + 1]!) i++;
    const h = xs[i + 1]! - xs[i]!;
    const t = (z - xs[i]!) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i]! +
      (t3 - 2 * t2 + t) * h * tangents[i]! +
      (-2 * t3 + 3 * t2) * ys[i + 1]! +
      (t3 - t2) * h * tangents[i + 1]!
    );
  };
}
