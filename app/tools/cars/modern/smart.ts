// The two-seat smart fortwo.
import { DARK, GREY, SEAM, SILVER } from './art';
import { mirrors } from './details';
import { AMBER, HEADLAMP, lacquer, TAILLAMP } from './soup';
import type { Design } from './types';

const INK = lacquer(0.05, 0.055, 0.062);

/** 2.70 × 1.66 × 1.56 m, two seats in the black «safety cell». */
export const SMART: Design = {
  name: 'smart fortwo',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: [240, 182, 24],
  plates: { front: 0.4, rear: 0.66 },
  shape: {
    length: 2.695,
    half: [
      [0, 0.7],
      [0.12, 0.78],
      [0.4, 0.825],
      [2.4, 0.83],
      [2.695, 0.75],
    ],
    belt: [
      [0, 0.76],
      [0.12, 0.83],
      [0.6, 0.93],
      [0.75, 0.96],
      [1.9, 1.02],
      [2.695, 1.04],
    ],
    floor: [
      [0, 0.3],
      [0.2, 0.2],
      [2.5, 0.22],
      [2.695, 0.38],
    ],
    roof: [
      [0.66, 0.95],
      [1.0, 1.27],
      [1.35, 1.49],
      [1.75, 1.53],
      [2.3, 1.5],
      [2.45, 1.43],
      [2.66, 1.05],
    ],
    screen: [0.66, 1.35, 2.35, 2.64],
    windows: [
      [0.96, 1.98],
      [2.1, 2.3],
    ],
    tumble: 0.11,
    axles: [0.47, 2.343],
    wheel: { radius: 0.3, width: 0.18, track: 0.725 },
    round: 0.05,
    nose: {
      rake: [
        [0.3, 0.05],
        [0.5, 0],
        [0.82, 0.08],
      ],
      bulge: 0.13,
    },
    tail: {
      rake: [
        [0.4, 0.04],
        [0.7, 0],
        [1.05, 0.04],
      ],
      bulge: 0.06,
    },
    roofPaint: INK,
  },
  dress({ front, rear, side, soup, shape, lamp }) {
    // The wide trapezoid mouth with its honeycomb, the badge on the nose.
    front.poly(
      [
        [-0.36, 0.3],
        [0.36, 0.3],
        [0.46, 0.55],
        [-0.46, 0.55],
      ],
      DARK,
    );
    for (const y of [0.36, 0.42, 0.48])
      front.line(
        [
          [-0.36, y],
          [0.36, y],
        ],
        0.01,
        GREY,
      );
    front.ellipse(0, 0.665, 0.068, 0.068, SILVER);
    front.ellipse(0, 0.665, 0.046, 0.046, DARK);
    for (const x of [-0.55, 0.55]) {
      front.ellipse(x, 0.675, 0.165, 0.092, SILVER);
      front.ellipse(x, 0.675, 0.148, 0.078, DARK);
    }
    lamp(
      'front',
      [
        [0.42, 0.62],
        [0.66, 0.61],
        [0.68, 0.74],
        [0.45, 0.72],
      ],
      HEADLAMP,
      0,
    );
    lamp(
      'front',
      [
        [0.55, 0.36],
        [0.68, 0.37],
        [0.68, 0.43],
        [0.55, 0.43],
      ],
      AMBER,
      0.012,
    );
    lamp(
      'rear',
      [
        [0.52, 0.8],
        [0.72, 0.8],
        [0.72, 0.98],
        [0.52, 0.98],
      ],
      TAILLAMP,
    );
    rear.ellipse(0, 0.9, 0.045, 0.045, SILVER);
    rear.rect(-0.85, 0.85, 0.2, 0.52, DARK);
    // The cell: the black post ahead of the door, the sill, and the whole rear quarter.
    side.poly(
      [
        [0.66, 0.95],
        [0.84, 0.97],
        [0.95, 0.5],
        [1.1, 0.4],
        [1.78, 0.4],
        [2.3, 0.82],
        [2.4, 1.1],
        [2.08, 1.12],
        [1.98, 1.04],
        [2.695, 1.1],
        [2.695, 0.95],
        [2.5, 0.9],
        [2.02, 0.46],
        [1.86, 0.22],
        [0.98, 0.22],
        [0.78, 0.45],
      ],
      DARK,
    );
    side.poly(
      [
        [1.98, 0.98],
        [2.695, 1.0],
        [2.695, 1.12],
        [1.98, 1.1],
      ],
      DARK,
    );
    side.line(
      [
        [0.9, 0.9],
        [1.0, 0.5],
        [1.12, 0.43],
        [1.78, 0.43],
        [2.04, 0.66],
        [2.04, 1.0],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [1.72, 0.88],
        [1.9, 0.886],
      ],
      0.035,
      DARK,
    );
    mirrors(soup, shape, 0.92, 1.03, 0.79, INK);
    // The short overhangs leave no room for separate projecting arch extensions.
    for (const axle of shape.axles) side.ellipse(axle, 0.3, 0.39, 0.39, DARK);
  },
};
