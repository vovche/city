// Suzuki Jimny, lime with a black livery.
import { BRIGHT, DARK, GREY, SEAM, SILVER } from './art';
import { flares, mirrors } from './details';
import { AMBER, BLACK, CHROME, lacquer, PLASTIC, TAILLAMP, TINT } from './soup';
import type { Design } from './types';

const INK = lacquer(0.05, 0.055, 0.05);
const LIME = [126, 205, 22] as const;

/** 3.48 m plus the spare wheel × 1.65 × 1.72 m: a box on two rigid axles. */
export const JIMNY: Design = {
  name: 'Suzuki Jimny',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: LIME,
  plates: { front: 0.51, rear: 0.51, bumperDepth: 0.05 },
  shape: {
    length: 3.48,
    half: [
      [0, 0.72],
      [0.08, 0.74],
      [3.4, 0.74],
      [3.48, 0.73],
    ],
    belt: [
      [0, 0.96],
      [0.06, 1.0],
      [1.0, 1.07],
      [1.2, 1.09],
      [3.48, 1.09],
    ],
    floor: [
      [0, 0.46],
      [0.25, 0.34],
      [3.2, 0.35],
      [3.48, 0.48],
    ],
    roof: [
      [1.1, 1.08],
      [1.34, 1.65],
      [1.5, 1.695],
      [3.36, 1.695],
      [3.45, 1.64],
      [3.475, 1.12],
    ],
    screen: [1.1, 1.36, 3.43, 3.475],
    windows: [
      [1.42, 2.3],
      [2.42, 3.28],
    ],
    tumble: 0.035,
    axles: [0.6, 2.85],
    wheel: { radius: 0.35, width: 0.215, track: 0.7 },
    round: 0.012,
    nose: {
      rake: [
        [0.5, 0],
        [1.05, 0.02],
      ],
      bulge: 0.02,
    },
    tail: {
      rake: [
        [0.5, 0],
        [1.1, 0],
      ],
      bulge: 0.01,
    },
    roofPaint: INK,
  },
  dress({ roundHeadlights, front, rear, side, soup, shape, lamp, patch }) {
    // Black grille panel with five upright slots, round lamps and separate indicators.
    front.rect(-0.67, 0.67, 0.64, 0.93, DARK);
    for (let i = -2; i <= 2; i++) {
      front.rect(i * 0.09 - 0.022, i * 0.09 + 0.022, 0.685, 0.885, SILVER);
      front.rect(i * 0.09 - 0.014, i * 0.09 + 0.014, 0.695, 0.875, DARK);
    }
    front.line(
      [
        [0.04, 0.835],
        [-0.035, 0.795],
        [0.035, 0.775],
        [-0.04, 0.735],
      ],
      0.022,
      BRIGHT,
    );
    for (const x of [-0.48, 0.48]) {
      front.ellipse(x, 0.785, 0.108, 0.108, SILVER);
      front.ellipse(x, 0.785, 0.088, 0.088, DARK);
    }
    roundHeadlights(0.48, 0.785, 0.078);
    lamp(
      'front',
      [
        [0.61, 0.8],
        [0.66, 0.8],
        [0.66, 0.88],
        [0.61, 0.88],
      ],
      AMBER,
      0.008,
    );
    patch(
      'front',
      [
        [-0.72, 0.42],
        [0.72, 0.42],
        [0.72, 0.6],
        [-0.72, 0.6],
      ],
      BLACK,
      0.05,
    );
    patch(
      'rear',
      [
        [-0.72, 0.42],
        [0.72, 0.42],
        [0.72, 0.6],
        [-0.72, 0.6],
      ],
      BLACK,
      0.05,
    );
    lamp(
      'rear',
      [
        [0.47, 0.64],
        [0.68, 0.64],
        [0.68, 0.72],
        [0.47, 0.72],
      ],
      TAILLAMP,
    );
    rear.rect(-0.55, 0.55, 1.14, 1.56, [20, 26, 34]);
    rear.line(
      [
        [-0.64, 0.56],
        [-0.64, 1.64],
      ],
      0.017,
      SEAM,
    );
    // The spare wheel on the back door, in a black cover.
    soup.drum([0.06, 0.93, 1.825], 0.34, 0.17, 1, BLACK, PLASTIC, 24, 0.02);
    soup.drum([0.06, 0.93, 1.9], 0.17, 0.02, 1, CHROME, CHROME, 18, 0.1);
    // Livery: black lower panels and three slashes climbing over the rear quarter.
    side.rect(0, 3.48, 0.2, 0.66, DARK);
    side.line(
      [
        [0, 0.68],
        [3.48, 0.68],
      ],
      0.02,
      SILVER,
    );
    for (const [d, w] of [
      [2.02, 0.3],
      [2.46, 0.18],
      [2.78, 0.1],
    ] as const)
      side.poly(
        [
          [d, 0.66],
          [d + w, 0.66],
          [d + w + 0.45, 1.09],
          [d + 0.45, 1.09],
        ],
        DARK,
      );
    side.line(
      [
        [1.12, 1.07],
        [1.12, 0.44],
        [2.36, 0.44],
        [2.36, 1.08],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.08, 0.98],
        [2.26, 0.98],
      ],
      0.04,
      DARK,
    );
    side.line(
      [
        [0.1, 0.97],
        [1.1, 1.04],
      ],
      0.017,
      SEAM,
    );
    side.ellipse(3.1, 0.94, 0.07, 0.07, GREY);
    rear.rect(-0.8, 0.8, 0.2, 0.62, DARK);
    for (const x of [-0.16, 0.16]) soup.box([x, 1.095, -1.15], [0.1, 0.012, 0.95], INK);
    soup.box([0, 1.19, 1.77], [0.03, 0.03, 0.02], TINT);
    mirrors(soup, shape, 1.3, 1.2, 0.72, INK);
    flares(soup, shape, 0.74, 0.11, 0.085, BLACK);
  },
};
