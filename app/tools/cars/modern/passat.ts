// Volkswagen Passat B3 sedan, red.
import { DARK, GREY, SEAM, SILVER } from './art';
import { mirrors } from './details';
import { AMBER, BLACK, HEADLAMP, TAILLAMP } from './soup';
import type { Design } from './types';

/** 4.58 × 1.71 × 1.43 m on a 2.63 m wheelbase: the smooth grille-less nose. */
export const PASSAT: Design = {
  name: 'Volkswagen Passat B3',
  kind: 'sedan',
  role: 'car',
  weight: 3,
  paint: [178, 24, 28],
  plates: { front: 0.42, rear: 0.8 },
  shape: {
    length: 4.575,
    half: [
      [0, 0.73],
      [0.14, 0.81],
      [0.5, 0.848],
      [1.1, 0.852],
      [3.7, 0.852],
      [4.35, 0.825],
      [4.575, 0.77],
    ],
    belt: [
      [0, 0.68],
      [0.15, 0.73],
      [0.7, 0.82],
      [1.3, 0.92],
      [2.4, 0.94],
      [3.8, 1.04],
      [4.575, 1.05],
    ],
    floor: [
      [0, 0.3],
      [0.25, 0.21],
      [4.3, 0.22],
      [4.575, 0.4],
    ],
    roof: [
      [1.3, 0.92],
      [1.75, 1.2],
      [2.15, 1.385],
      [2.65, 1.408],
      [3.15, 1.375],
      [3.5, 1.25],
      [3.85, 1.05],
    ],
    screen: [1.3, 2.15, 3.15, 3.83],
    windows: [
      [1.66, 2.5],
      [2.6, 3.4],
    ],
    tumble: 0.12,
    axles: [0.91, 3.535],
    wheel: { radius: 0.305, width: 0.195, track: 0.74 },
    nose: {
      rake: [
        [0.3, 0.04],
        [0.45, 0],
        [0.6, 0.04],
        [0.72, 0.13],
      ],
      bulge: 0.14,
    },
    tail: {
      rake: [
        [0.35, 0.05],
        [0.6, 0],
        [1.05, 0.04],
      ],
      bulge: 0.07,
    },
  },
  dress({ front, rear, side, soup, shape, lamp }) {
    // No grille: a smooth panel with the badge between wide lamps, the intake under the bumper.
    front.ellipse(0, 0.625, 0.062, 0.062, SILVER);
    front.ellipse(0, 0.625, 0.048, 0.048, DARK);
    front.line(
      [
        [-0.042, 0.65],
        [-0.02, 0.59],
        [0, 0.625],
        [0.02, 0.59],
        [0.042, 0.65],
      ],
      0.009,
      SILVER,
    );
    lamp(
      'front',
      [
        [0.3, 0.57],
        [0.63, 0.57],
        [0.63, 0.675],
        [0.3, 0.665],
      ],
      HEADLAMP,
    );
    lamp(
      'front',
      [
        [0.66, 0.575],
        [0.74, 0.58],
        [0.74, 0.67],
        [0.66, 0.675],
      ],
      AMBER,
      0.008,
    );
    front.rect(-0.9, 0.9, 0.34, 0.5, GREY);
    front.rect(-0.9, 0.9, 0.47, 0.485, DARK);
    front.rect(-0.45, 0.45, 0.24, 0.31, DARK);
    // Tail: wide lamps with a dark ribbed panel between them.
    rear.rect(-0.38, 0.38, 0.76, 0.92, GREY);
    lamp(
      'rear',
      [
        [0.37, 0.76],
        [0.74, 0.76],
        [0.73, 0.95],
        [0.37, 0.95],
      ],
      TAILLAMP,
    );
    lamp(
      'rear',
      [
        [0.39, 0.77],
        [0.54, 0.77],
        [0.54, 0.83],
        [0.39, 0.83],
      ],
      AMBER,
      0,
    );
    rear.ellipse(0, 0.95, 0.042, 0.042, SILVER);
    rear.ellipse(0, 0.95, 0.03, 0.03, DARK);
    rear.rect(-0.9, 0.9, 0.42, 0.6, GREY);
    // The wide black rubbing strip and the upright door handles of the early nineties.
    side.line(
      [
        [0, 0.55],
        [4.575, 0.57],
      ],
      0.085,
      GREY,
    );
    side.line(
      [
        [0, 0.585],
        [4.575, 0.605],
      ],
      0.01,
      SILVER,
    );
    side.line(
      [
        [1.6, 0.94],
        [3.45, 1.0],
      ],
      0.022,
      DARK,
    );
    side.line(
      [
        [1.5, 0.91],
        [1.48, 0.3],
        [2.55, 0.3],
        [2.55, 0.94],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.55, 0.3],
        [3.1, 0.32],
        [3.25, 0.65],
        [3.55, 0.72],
        [3.5, 0.98],
      ],
      0.017,
      SEAM,
    );
    for (const d of [2.3, 3.1])
      side.line(
        [
          [d, 0.83],
          [d + 0.16, 0.833],
        ],
        0.032,
        DARK,
      );
    mirrors(soup, shape, 1.55, 0.99, 0.82, BLACK);
  },
};
