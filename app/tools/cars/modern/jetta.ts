// Volkswagen Jetta sedan, US market, 2015–2018 facelift.
import { DARK, SEAM, SILVER } from './art';
import { mirrors } from './details';
import { AMBER, BLACK, BODY, HEADLAMP, TAILLAMP, TINT } from './soup';
import type { Design } from './types';

/** 4.64 × 1.78 × 1.45 m on a 2.65 m wheelbase. */
export const JETTA: Design = {
  name: 'Volkswagen Jetta 2017 US',
  kind: 'sedan',
  role: 'hero',
  paint: [238, 240, 243],
  ownPlate: 'ВМ 6114 ЕО',
  plates: { front: 0.42, rear: 0.83 },
  shape: {
    length: 4.643,
    half: [
      [0, 0.74],
      [0.12, 0.82],
      [0.45, 0.87],
      [1.1, 0.889],
      [3.6, 0.889],
      [4.35, 0.85],
      [4.643, 0.75],
    ],
    belt: [
      [0, 0.72],
      [0.15, 0.77],
      [0.7, 0.85],
      [1.35, 0.93],
      [2.4, 0.955],
      [3.95, 1.05],
      [4.643, 1.04],
    ],
    floor: [
      [0, 0.26],
      [0.3, 0.19],
      [4.3, 0.2],
      [4.643, 0.38],
    ],
    roof: [
      [1.35, 0.93],
      [1.8, 1.2],
      [2.2, 1.39],
      [2.7, 1.428],
      [3.15, 1.4],
      [3.55, 1.28],
      [4.0, 1.06],
    ],
    screen: [1.35, 2.2, 3.2, 3.98],
    windows: [
      [1.72, 2.55],
      [2.66, 3.62],
    ],
    tumble: 0.13,
    axles: [0.93, 3.581],
    wheel: { radius: 0.318, width: 0.205, track: 0.767 },
    nose: {
      rake: [
        [0.2, 0.06],
        [0.4, 0],
        [0.56, 0.02],
        [0.72, 0.09],
      ],
      bulge: 0.14,
    },
    tail: {
      rake: [
        [0.35, 0.06],
        [0.6, 0],
        [0.85, 0.03],
        [1.05, 0.09],
      ],
      bulge: 0.1,
    },
    sideGlass: TINT,
  },
  dress({ front, rear, side, soup, shape, lamp, both }) {
    // The Volkswagen face: a wide grille of bright bars running into slim angular headlamps.
    front.poly(
      [
        [-0.42, 0.57],
        [0.42, 0.57],
        [0.44, 0.705],
        [-0.44, 0.705],
      ],
      DARK,
    );
    for (const y of [0.595, 0.638, 0.682])
      front.line(
        [
          [-0.43, y],
          [0.43, y],
        ],
        0.014,
        SILVER,
      );
    front.ellipse(0, 0.64, 0.085, 0.085, SILVER);
    front.ellipse(0, 0.64, 0.068, 0.068, DARK);
    front.line(
      [
        [-0.035, 0.695],
        [0, 0.648],
        [0.035, 0.695],
      ],
      0.012,
      SILVER,
    );
    front.line(
      [
        [-0.058, 0.67],
        [-0.028, 0.588],
        [0, 0.636],
        [0.028, 0.588],
        [0.058, 0.67],
      ],
      0.012,
      SILVER,
    );
    lamp(
      'front',
      [
        [0.47, 0.585],
        [0.74, 0.605],
        [0.76, 0.715],
        [0.47, 0.7],
      ],
      HEADLAMP,
    );
    lamp(
      'front',
      [
        [0.685, 0.62],
        [0.73, 0.625],
        [0.74, 0.695],
        [0.695, 0.69],
      ],
      AMBER,
      0,
    );
    front.poly(
      [
        [-0.45, 0.24],
        [0.45, 0.24],
        [0.38, 0.35],
        [-0.38, 0.35],
      ],
      DARK,
    );
    front.line(
      [
        [-0.4, 0.3],
        [0.4, 0.3],
      ],
      0.016,
      SILVER,
    );
    both(
      front,
      [
        [0.52, 0.27],
        [0.72, 0.3],
        [0.72, 0.4],
        [0.55, 0.37],
      ],
      DARK,
    );
    // Tail: two-part lamps over the corners, chrome strip on the lid, badge.
    lamp(
      'rear',
      [
        [0.4, 0.85],
        [0.73, 0.84],
        [0.72, 1.0],
        [0.4, 0.97],
      ],
      TAILLAMP,
      0.012,
    );
    lamp(
      'rear',
      [
        [0.44, 0.885],
        [0.62, 0.885],
        [0.62, 0.915],
        [0.44, 0.915],
      ],
      HEADLAMP,
      0,
    );
    rear.line(
      [
        [-0.34, 0.935],
        [0.34, 0.935],
      ],
      0.02,
      SILVER,
    );
    rear.ellipse(0, 0.985, 0.045, 0.045, SILVER);
    rear.ellipse(0, 0.985, 0.03, 0.03, DARK);
    rear.rect(-0.8, 0.8, 0.2, 0.46, DARK);
    both(
      rear,
      [
        [0.45, 0.4],
        [0.62, 0.4],
        [0.62, 0.43],
        [0.45, 0.43],
      ],
      [150, 20, 16],
    );
    // Flank: chrome under the windows, doors, handles, the crease and the sill.
    side.line(
      [
        [1.68, 0.945],
        [2.5, 0.965],
        [3.68, 1.03],
      ],
      0.022,
      SILVER,
    );
    side.line(
      [
        [1.55, 0.93],
        [1.52, 0.32],
        [2.6, 0.32],
        [2.6, 0.95],
      ],
      0.017,
      SEAM,
    );
    side.line(
      [
        [2.6, 0.32],
        [3.15, 0.34],
        [3.3, 0.66],
        [3.66, 0.74],
        [3.68, 1.0],
      ],
      0.017,
      SEAM,
    );
    for (const d of [2.3, 3.22]) {
      side.line(
        [
          [d, 0.85],
          [d + 0.17, 0.855],
        ],
        0.032,
        SEAM,
      );
      side.line(
        [
          [d, 0.862],
          [d + 0.17, 0.867],
        ],
        0.016,
        SILVER,
      );
    }
    side.line(
      [
        [0.35, 0.73],
        [2.4, 0.8],
        [4.4, 0.93],
      ],
      0.012,
      [255, 255, 255, 0.9],
    );
    side.line(
      [
        [0.35, 0.715],
        [2.4, 0.785],
        [4.4, 0.915],
      ],
      0.012,
      [0, 0, 0, 0.2],
    );
    side.rect(1.3, 3.2, 0.18, 0.29, [30, 32, 36, 0.8]);
    mirrors(soup, shape, 1.66, 0.99, 0.85, BODY);
    soup.box([0, 1.455, 0.85], [0.04, 0.05, 0.16], BLACK);
  },
};
