// Hyundai Inster.
import { DARK, GREY, SEAM, SILVER } from './art';
import { flares, mirrors } from './details';
import { AMBER, lacquer, PLASTIC, TAILLAMP } from './soup';
import type { Design } from './types';

const INK = lacquer(0.05, 0.055, 0.055);

/** 3.83 × 1.61 × 1.58 m small electric crossover. */
export const INSTER: Design = {
  name: 'Hyundai Inster',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: [86, 118, 76],
  plates: { front: 0.56, rear: 0.66 },
  shape: {
    length: 3.825,
    half: [
      [0, 0.72],
      [0.12, 0.78],
      [0.4, 0.805],
      [3.55, 0.805],
      [3.825, 0.74],
    ],
    belt: [
      [0, 0.9],
      [0.14, 0.95],
      [0.85, 1.02],
      [2.0, 1.05],
      [3.3, 1.1],
      [3.825, 1.1],
    ],
    floor: [
      [0, 0.3],
      [0.2, 0.22],
      [3.6, 0.23],
      [3.825, 0.38],
    ],
    roof: [
      [0.82, 1.01],
      [1.15, 1.3],
      [1.55, 1.52],
      [2.0, 1.55],
      [3.2, 1.54],
      [3.6, 1.46],
      [3.8, 1.11],
    ],
    screen: [0.82, 1.53, 3.55, 3.78],
    windows: [
      [1.14, 2.03],
      [2.14, 2.93],
      [3.03, 3.36],
    ],
    tumble: 0.1,
    axles: [0.63, 3.21],
    wheel: { radius: 0.31, width: 0.195, track: 0.7 },
    nose: {
      rake: [
        [0.3, 0.04],
        [0.55, 0],
        [0.8, 0.02],
        [0.95, 0.08],
      ],
      bulge: 0.08,
    },
    tail: {
      rake: [
        [0.4, 0.04],
        [0.6, 0],
        [1.1, 0.03],
      ],
      bulge: 0.06,
    },
  },
  dress({ roundHeadlights, front, rear, side, soup, shape, lamp }) {
    // Round lamps in a black mask, pixel indicators above, a flat bright-edged mouth below.
    front.poly(
      [
        [-0.64, 0.64],
        [0.64, 0.64],
        [0.68, 0.73],
        [0.6, 0.83],
        [-0.6, 0.83],
        [-0.68, 0.73],
      ],
      DARK,
    );
    for (const x of [-0.5, 0.5]) {
      front.ellipse(x, 0.735, 0.092, 0.092, SILVER);
      front.ellipse(x, 0.735, 0.074, 0.074, DARK);
    }
    roundHeadlights(0.5, 0.735, 0.065);
    for (let i = -2; i <= 2; i++) front.rect(i * 0.07 - 0.022, i * 0.07 + 0.022, 0.71, 0.76, GREY);
    for (const x of [0.44, 0.515, 0.59])
      lamp(
        'front',
        [
          [x, 0.875],
          [x + 0.045, 0.875],
          [x + 0.045, 0.92],
          [x, 0.92],
        ],
        AMBER,
        0.008,
      );
    front.poly(
      [
        [-0.5, 0.3],
        [0.5, 0.3],
        [0.42, 0.47],
        [-0.42, 0.47],
      ],
      DARK,
    );
    front.line(
      [
        [-0.46, 0.33],
        [0.46, 0.33],
      ],
      0.035,
      SILVER,
    );
    // The pixel bar under the rear window and the round lower lamps.
    rear.rect(-0.66, 0.66, 0.96, 1.085, DARK);
    for (let i = 0; i < 7; i++)
      lamp(
        'rear',
        [
          [0.17 + i * 0.07, 1.0],
          [0.22 + i * 0.07, 1.0],
          [0.22 + i * 0.07, 1.05],
          [0.17 + i * 0.07, 1.05],
        ],
        TAILLAMP,
        0.006,
      );
    for (const y of [0.66])
      lamp(
        'rear',
        [
          [0.55, y - 0.02],
          [0.69, y - 0.02],
          [0.69, y + 0.04],
          [0.55, y + 0.04],
        ],
        TAILLAMP,
        0.012,
      );
    rear.ellipse(0, 1.02, 0.07, 0.042, SILVER);
    rear.ellipse(0, 1.02, 0.055, 0.03, [86, 118, 76]);
    rear.rect(-0.85, 0.85, 0.2, 0.52, GREY);
    rear.rect(-0.45, 0.45, 0.28, 0.33, SILVER);
    side.rect(0.95, 2.9, 0.18, 0.41, GREY);
    side.line(
      [
        [1.05, 1.0],
        [1.02, 0.41],
        [2.08, 0.41],
        [2.08, 1.04],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.08, 0.41],
        [2.65, 0.45],
        [2.85, 0.76],
        [3.08, 0.82],
        [3.08, 1.08],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [1.8, 0.94],
        [1.98, 0.943],
      ],
      0.034,
      DARK,
    );
    side.ellipse(3.55, 0.98, 0.09, 0.09, [0, 0, 0, 0.18]);
    for (const x of [-0.55, 0.55]) soup.box([x, 1.57, 0.45], [0.05, 0.045, 1.5], PLASTIC);
    mirrors(soup, shape, 1.1, 1.09, 0.77, INK);
    flares(soup, shape, 0.805, 0.075, 0.015);
  },
};
