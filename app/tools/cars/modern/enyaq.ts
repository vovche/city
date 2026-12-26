// Škoda Enyaq iV.
import { DARK, GREY, SEAM, SILVER } from './art';
import { flares, mirrors } from './details';
import { BLACK, CHROME, HEADLAMP, TAILLAMP } from './soup';
import type { Design } from './types';

/** 4.65 × 1.88 × 1.62 m electric SUV on a 2.77 m wheelbase. */
export const ENYAQ: Design = {
  name: 'Skoda Enyaq',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: [233, 236, 239],
  plates: { front: 0.5, rear: 0.78 },
  shape: {
    length: 4.649,
    half: [
      [0, 0.79],
      [0.14, 0.88],
      [0.5, 0.93],
      [1.0, 0.94],
      [3.9, 0.94],
      [4.5, 0.9],
      [4.649, 0.83],
    ],
    belt: [
      [0, 0.85],
      [0.15, 0.91],
      [0.7, 1.0],
      [1.25, 1.07],
      [3.0, 1.12],
      [4.3, 1.2],
      [4.649, 1.17],
    ],
    floor: [
      [0, 0.33],
      [0.3, 0.24],
      [4.35, 0.25],
      [4.649, 0.42],
    ],
    roof: [
      [1.25, 1.07],
      [1.7, 1.35],
      [2.2, 1.55],
      [2.8, 1.591],
      [3.6, 1.575],
      [4.2, 1.5],
      [4.4, 1.42],
      [4.63, 1.18],
    ],
    screen: [1.25, 2.18, 4.18, 4.6],
    windows: [
      [1.62, 2.55],
      [2.66, 3.45],
      [3.56, 3.98],
    ],
    tumble: 0.14,
    axles: [0.86, 3.625],
    wheel: { radius: 0.365, width: 0.235, track: 0.793 },
    nose: {
      rake: [
        [0.3, 0.05],
        [0.5, 0],
        [0.7, 0.01],
        [0.9, 0.09],
      ],
      bulge: 0.14,
    },
    tail: {
      rake: [
        [0.4, 0.05],
        [0.7, 0],
        [1.0, 0.02],
        [1.2, 0.08],
      ],
      bulge: 0.09,
    },
  },
  dress({ front, rear, side, soup, shape, lamp, both }) {
    // The tall ribbed «grille» in a chrome frame, the Škoda roundel above it.
    front.poly(
      [
        [-0.35, 0.56],
        [0.35, 0.56],
        [0.45, 0.84],
        [-0.45, 0.84],
      ],
      SILVER,
    );
    front.poly(
      [
        [-0.325, 0.578],
        [0.325, 0.578],
        [0.415, 0.822],
        [-0.415, 0.822],
      ],
      DARK,
    );
    for (let x = -0.28; x <= 0.281; x += 0.07)
      front.line(
        [
          [x, 0.59],
          [x * 1.2, 0.81],
        ],
        0.012,
        GREY,
      );
    front.ellipse(0, 0.885, 0.064, 0.064, SILVER);
    front.ellipse(0, 0.885, 0.047, 0.047, [30, 110, 62]);
    lamp(
      'front',
      [
        [0.47, 0.76],
        [0.78, 0.78],
        [0.8, 0.86],
        [0.46, 0.84],
      ],
      HEADLAMP,
    );
    lamp(
      'front',
      [
        [0.52, 0.71],
        [0.75, 0.73],
        [0.75, 0.75],
        [0.52, 0.73],
      ],
      HEADLAMP,
      0.008,
    );
    front.poly(
      [
        [-0.55, 0.3],
        [0.55, 0.3],
        [0.46, 0.45],
        [-0.46, 0.45],
      ],
      DARK,
    );
    both(
      front,
      [
        [0.64, 0.36],
        [0.78, 0.38],
        [0.78, 0.66],
        [0.68, 0.62],
      ],
      DARK,
    );
    // Tail: horizontal L-shaped lamps and ŠKODA lettering as a bright line.
    lamp(
      'rear',
      [
        [0.46, 1.02],
        [0.8, 1.0],
        [0.79, 1.11],
        [0.46, 1.08],
      ],
      TAILLAMP,
      0.012,
    );
    lamp(
      'rear',
      [
        [0.73, 0.94],
        [0.8, 0.94],
        [0.8, 1.0],
        [0.73, 1.01],
      ],
      TAILLAMP,
      0.008,
    );
    rear.line(
      [
        [-0.2, 1.06],
        [0.2, 1.06],
      ],
      0.03,
      GREY,
    );
    rear.rect(-0.9, 0.9, 0.2, 0.55, GREY);
    rear.rect(-0.45, 0.45, 0.44, 0.47, SILVER);
    side.line(
      [
        [1.55, 1.08],
        [3.0, 1.125],
        [4.05, 1.21],
      ],
      0.02,
      SILVER,
    );
    side.rect(1.28, 3.2, 0.2, 0.4, GREY);
    side.line(
      [
        [1.3, 0.38],
        [3.2, 0.39],
      ],
      0.016,
      SILVER,
    );
    side.line(
      [
        [1.48, 1.04],
        [1.45, 0.42],
        [2.6, 0.42],
        [2.6, 1.09],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.6, 0.42],
        [3.1, 0.45],
        [3.3, 0.8],
        [3.66, 0.86],
        [3.66, 1.14],
      ],
      0.017,
      SEAM,
    );
    for (const d of [2.3, 3.3])
      side.line(
        [
          [d, 0.98],
          [d + 0.18, 0.986],
        ],
        0.026,
        SEAM,
      );
    side.line(
      [
        [1.1, 0.72],
        [2.5, 0.66],
        [3.2, 0.72],
      ],
      0.014,
      [0, 0, 0, 0.14],
    );
    for (const x of [-0.6, 0.6]) soup.box([x, 1.6, 0.75], [0.045, 0.035, 1.5], CHROME);
    mirrors(soup, shape, 1.55, 1.14, 0.9, BLACK);
    flares(soup, shape, 0.94, 0.07, 0.008, BLACK);
  },
};
