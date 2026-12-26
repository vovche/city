// Škoda Octavia Combi, 2017 facelift.
import { DARK, GREY, SEAM, SILVER } from './art';
import { mirrors } from './details';
import { BLACK, BODY, CHROME, HEADLAMP, TAILLAMP } from './soup';
import type { Design } from './types';

/** 4.67 × 1.81 × 1.47 m estate on a 2.69 m wheelbase. */
export const COMBI: Design = {
  name: 'Skoda Octavia Combi 2017',
  kind: 'hatchback',
  role: 'car',
  weight: 2,
  paint: [82, 108, 140],
  plates: { front: 0.44, rear: 0.78 },
  shape: {
    length: 4.667,
    half: [
      [0, 0.75],
      [0.14, 0.84],
      [0.5, 0.895],
      [1.1, 0.907],
      [3.8, 0.907],
      [4.45, 0.87],
      [4.667, 0.8],
    ],
    belt: [
      [0, 0.74],
      [0.15, 0.79],
      [0.7, 0.87],
      [1.35, 0.95],
      [3.0, 1.0],
      [4.4, 1.08],
      [4.667, 1.06],
    ],
    floor: [
      [0, 0.28],
      [0.3, 0.19],
      [4.35, 0.2],
      [4.667, 0.4],
    ],
    roof: [
      [1.35, 0.95],
      [1.8, 1.22],
      [2.25, 1.42],
      [2.8, 1.45],
      [3.7, 1.43],
      [4.3, 1.38],
      [4.45, 1.32],
      [4.65, 1.07],
    ],
    screen: [1.35, 2.25, 4.28, 4.63],
    windows: [
      [1.72, 2.6],
      [2.71, 3.55],
      [3.66, 4.18],
    ],
    tumble: 0.13,
    axles: [0.88, 3.566],
    wheel: { radius: 0.32, width: 0.205, track: 0.775 },
    nose: {
      rake: [
        [0.25, 0.05],
        [0.45, 0],
        [0.6, 0.015],
        [0.78, 0.09],
      ],
      bulge: 0.13,
    },
    tail: {
      rake: [
        [0.35, 0.05],
        [0.65, 0],
        [0.9, 0.02],
        [1.1, 0.09],
      ],
      bulge: 0.08,
    },
  },
  dress({ front, rear, side, soup, shape, lamp, both }) {
    // The facelift face: four separate lamps either side of the ribbed grille.
    front.poly(
      [
        [-0.3, 0.52],
        [0.3, 0.52],
        [0.34, 0.69],
        [-0.34, 0.69],
      ],
      SILVER,
    );
    front.poly(
      [
        [-0.282, 0.537],
        [0.282, 0.537],
        [0.318, 0.673],
        [-0.318, 0.673],
      ],
      DARK,
    );
    for (let x = -0.24; x <= 0.241; x += 0.06)
      front.line(
        [
          [x, 0.545],
          [x * 1.1, 0.665],
        ],
        0.012,
        GREY,
      );
    front.ellipse(0, 0.73, 0.064, 0.064, SILVER);
    front.ellipse(0, 0.73, 0.047, 0.047, [30, 110, 62]);
    lamp(
      'front',
      [
        [0.385, 0.575],
        [0.52, 0.575],
        [0.53, 0.675],
        [0.395, 0.675],
      ],
      HEADLAMP,
    );
    lamp(
      'front',
      [
        [0.575, 0.585],
        [0.73, 0.6],
        [0.74, 0.695],
        [0.585, 0.685],
      ],
      HEADLAMP,
    );
    front.poly(
      [
        [-0.55, 0.25],
        [0.55, 0.25],
        [0.45, 0.37],
        [-0.45, 0.37],
      ],
      DARK,
    );
    both(
      front,
      [
        [0.58, 0.3],
        [0.76, 0.32],
        [0.76, 0.38],
        [0.6, 0.37],
      ],
      DARK,
    );
    // Tail: the upright-cornered «C» lamps and the lettering.
    lamp(
      'rear',
      [
        [0.52, 0.93],
        [0.78, 0.93],
        [0.77, 1.02],
        [0.52, 1.0],
      ],
      TAILLAMP,
      0.008,
    );
    lamp(
      'rear',
      [
        [0.68, 1.02],
        [0.77, 1.02],
        [0.76, 1.1],
        [0.69, 1.1],
      ],
      TAILLAMP,
      0.008,
    );
    rear.line(
      [
        [-0.2, 0.95],
        [0.2, 0.95],
      ],
      0.028,
      SILVER,
    );
    rear.rect(-0.85, 0.85, 0.2, 0.48, GREY);
    rear.rect(-0.5, 0.5, 0.4, 0.425, SILVER);
    side.line(
      [
        [1.66, 0.97],
        [3.0, 1.0],
        [4.22, 1.08],
      ],
      0.018,
      SILVER,
    );
    side.line(
      [
        [1.55, 0.94],
        [1.52, 0.32],
        [2.65, 0.32],
        [2.65, 0.98],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.65, 0.32],
        [3.12, 0.34],
        [3.28, 0.68],
        [3.62, 0.76],
        [3.64, 1.03],
      ],
      0.017,
      SEAM,
    );
    for (const d of [2.35, 3.25])
      side.line(
        [
          [d, 0.87],
          [d + 0.17, 0.874],
        ],
        0.028,
        SEAM,
      );
    side.line(
      [
        [0.35, 0.76],
        [2.5, 0.84],
        [4.5, 0.93],
      ],
      0.012,
      [255, 255, 255, 0.45],
    );
    side.rect(1.28, 3.15, 0.18, 0.28, GREY);
    for (const x of [-0.6, 0.6]) soup.box([x, 1.455, 0.95], [0.04, 0.035, 1.8], CHROME);
    mirrors(soup, shape, 1.66, 1.01, 0.87, BODY);
    soup.box([0, 1.45, 1.75], [0.05, 0.05, 0.14], BLACK);
  },
};
