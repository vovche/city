// Microlino, the electric bubble car with its door in the nose.
import { BRIGHT, DARK, GREY, SEAM, SILVER } from './art';
import { AMBER, BLACK, BODY, HEADLAMP, lacquer, TAILLAMP } from './soup';
import type { Design } from './types';

const CREAM = lacquer(0.94, 0.92, 0.84);

/** 2.52 × 1.47 × 1.50 m electric bubble car, narrower at the back. */
export const MICROLINO: Design = {
  name: 'Microlino',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: [128, 204, 184],
  plates: { front: 0.36, rear: 0.54 },
  shape: {
    length: 2.519,
    half: [
      [0, 0.56],
      [0.1, 0.65],
      [0.3, 0.71],
      [0.7, 0.735],
      [1.5, 0.72],
      [2.1, 0.63],
      [2.519, 0.45],
    ],
    belt: [
      [0, 0.72],
      [0.1, 0.8],
      [0.3, 0.87],
      [1.6, 0.92],
      [2.2, 0.95],
      [2.45, 0.84],
      [2.519, 0.72],
    ],
    floor: [
      [0, 0.28],
      [0.18, 0.19],
      [2.3, 0.2],
      [2.519, 0.36],
    ],
    roof: [
      [0.22, 0.85],
      [0.45, 1.17],
      [0.75, 1.4],
      [1.15, 1.475],
      [1.6, 1.465],
      [2.0, 1.32],
      [2.35, 0.92],
    ],
    screen: [0.22, 0.8, 1.72, 2.33],
    windows: [[0.64, 1.82]],
    tumble: 0.13,
    axles: [0.49, 2.055],
    wheel: { radius: 0.262, width: 0.135, track: 0.655, rearTrack: 0.5 },
    round: 0.09,
    nose: {
      rake: [
        [0.3, 0.05],
        [0.5, 0],
        [0.8, 0.07],
      ],
      bulge: 0.18,
    },
    tail: {
      rake: [
        [0.3, 0.05],
        [0.55, 0],
        [0.85, 0.08],
      ],
      bulge: 0.12,
    },
    roofPaint: CREAM,
  },
  dress({ front, rear, side, soup, shape, lamp }) {
    // The whole nose is the door: its gap, the handle and the badge.
    front.line(
      [
        [-0.34, 0.82],
        [-0.38, 0.38],
        [-0.3, 0.33],
        [0.3, 0.33],
        [0.38, 0.38],
        [0.34, 0.82],
      ],
      0.017,
      SEAM,
    );
    for (const [y, ink] of [
      [0.775, DARK],
      [0.745, SILVER],
    ] as const)
      front.line(
        [
          [-0.7, y],
          [0.7, y],
        ],
        0.018,
        ink,
      );
    front.line(
      [
        [-0.09, 0.81],
        [0.09, 0.81],
      ],
      0.016,
      SILVER,
    );
    front.line(
      [
        [0.16, 0.56],
        [0.3, 0.56],
      ],
      0.025,
      SILVER,
    );
    front.rect(-0.6, 0.6, 0.18, 0.27, GREY);
    // Round headlamps on stalks at the screen posts; they carry the mirrors.
    for (const x of [-0.72, 0.72]) {
      soup.drum([x, 0.99, -0.72], 0.085, 0.13, -1, BODY, HEADLAMP, 20, 0.3);
      soup.box([x * 0.92, 0.95, -0.69], [0.09, 0.035, 0.06], BLACK);
      soup.box([x, 1.085, -0.72], [0.05, 0.022, 0.07], AMBER);
    }
    lamp(
      'rear',
      [
        [-0.001, 0.73],
        [0.56, 0.73],
        [0.56, 0.765],
        [-0.001, 0.77],
      ],
      TAILLAMP,
      0.01,
    );
    rear.rect(-0.5, 0.5, 0.2, 0.42, GREY);
    side.line(
      [
        [0.3, 0.66],
        [1.4, 0.66],
        [2.45, 0.74],
      ],
      0.022,
      SILVER,
    );
    side.line(
      [
        [0.9, 0.3],
        [1.7, 0.3],
      ],
      0.05,
      GREY,
    );
    side.ellipse(1.86, 0.72, 0.05, 0.05, BRIGHT);
  },
};
