import { BusDetails } from '../bus-details';
import type { Colour } from '../bus-parts';

export const OLIVE: Colour = [0.247, 0.278, 0.19];
export const EDGE: Colour = [0.285, 0.315, 0.22];
export const LOW: Colour = [0.187, 0.194, 0.135];
export const BLACK: Colour = [0.055, 0.065, 0.072];
const DUST: Colour = [0.142, 0.148, 0.141];
const RIM: Colour = [0.33, 0.331, 0.303];
const ALLOY: Colour = [0.57, 0.58, 0.54];
const STEEL: Colour = [0.257, 0.27, 0.269];
const IVORY: Colour = [0.855, 0.858, 0.802];
const RED: Colour = [0.62, 0.046, 0.037];
const AMBER: Colour = [0.965, 0.474, 0.063];
const BLUE: Colour = [0.071, 0.265, 0.534];
const YELLOW: Colour = [1, 0.781, 0.127];

export const TRACK_M = 0.822;
export const RADIUS_M = 0.335;
export function vanWheel(s: number) {
  const b = new BusDetails();
  const axis = [s, 0, 0] as const;
  // Sidewall, tread shoulder, bead, steel dish and a shadowed hub.
  b.turn(
    [0, 0, 0],
    axis,
    24,
    [
      [0.196, -0.096, -1, BLACK],
      [0.299, -0.102, -0.8, DUST],
      [0.334, -0.081, -0.3, BLACK],
      [0.338, -0.064, 0, DUST],
      [0.338, 0.066, 0, BLACK],
      [0.321, 0.091, 0.5, DUST],
      [0.297, 0.104, 0.83, BLACK],
      [0.239, 0.11, 1, DUST],
      [0.222, 0.098, 1, BLACK],
      [0.213, 0.106, 1, ALLOY],
      [0.198, 0.096, 1, RIM],
      [0.18, 0.074, 0.8, STEEL],
      [0.131, 0.08, 1, RIM],
      [0.108, 0.097, 1, ALLOY],
      [0.079, 0.1, 1, RIM],
      [0.051, 0.115, 1, STEEL],
      [0.044, 0.123, 1, LOW],
    ],
    true,
  );
  for (let i = 0; i < 12; i++) {
    const a = (2 * Math.PI * i) / 12;
    const dy = Math.cos(a),
      dz = Math.sin(a);
    b.turn(
      [s * 0.09, dy * 0.152, dz * 0.152],
      axis,
      7,
      [
        [0.025, 0, 1, STEEL],
        [0.02, 0.003, 1, BLACK],
      ],
      true,
    );
    if (i % 2 === 0)
      b.turn(
        [s * 0.101, dy * 0.078, dz * 0.078],
        axis,
        6,
        [
          [0.014, 0, 0, BLACK],
          [0.011, 0.01, 1, ALLOY],
        ],
        true,
      );
  }
  return b.data();
}

/** Small raised lettering on the loading door, stacked blue and yellow bands. */
function stencil(b: BusDetails, s: number) {
  const lines = [
    [0, 0, 0.085, 0],
    [0.042, 0, 0.042, 0.144],
    [0.12, 0, 0.12, 0.14],
    [0.12, 0.14, 0.2, 0.14],
    [0.2, 0, 0.2, 0.14],
    [0.2, 0.14, 0.217, 0.17],
    [0.259, 0, 0.259, 0.144],
    [0.259, 0.081, 0.341, 0],
    [0.286, 0.059, 0.344, 0.144],
  ] as const;
  const x = s * 0.929;
  for (const [a, c, d, e] of lines)
    b.tube(IVORY, 0.012, [x, 1.56 - c, 0.477 - s * a], [x, 1.56 - e, 0.477 - s * d], 5);
  for (const up of [true, false])
    b.boxes.push([
      up ? BLUE : YELLOW,
      0.012,
      0.04,
      0.136,
      x,
      up ? 1.507 : 1.467,
      0.477 + s * 0.139,
    ]);
}

export function fittings(b: BusDetails, s: number) {
  // Rub strip, sliding channel, rubbers, inset release pockets, side repeaters.
  b.boxes.push(
    [BLACK, 0.019, 0.058, 4.14, s * 0.956, 0.921, 0.071],
    [DUST, 0.027, 0.028, 4.13, s * 0.959, 0.925, 0.071],
    [LOW, 0.027, 0.074, 2.1, s * 0.94, 0.262, 0],
    [BLACK, 0.02, 0.037, 1.3, s * 0.952, 1.14, 1.58],
    [EDGE, 0.025, 0.015, 1.3, s * 0.948, 1.163, 1.58],
    [AMBER, 0.021, 0.035, 0.104, s * 0.962, 0.848, -1.543],
    [BLACK, 0.078, 0.19, 0.03, s * 0.841, 0.22, 1.966],
  );
  for (const z of [-0.523, -0.191]) {
    b.boxes.push(
      [LOW, 0.024, 0.093, 0.215, s * 0.951, 1.026, z],
      [BLACK, 0.053, 0.042, 0.17, s * 0.977, 1.037, z],
      [STEEL, 0.055, 0.009, 0.158, s * 0.979, 1.055, z],
    );
  }
  for (const z of [-1.254, -0.37, 1.071]) {
    b.boxes.push(
      [LOW, 0.012, 0.41, 0.012, s * 0.953, 0.626, z],
      [BLACK, 0.014, 0.244, 0.009, s * 0.953, 1.012, z],
    );
  }
  // The door mirror is a separate shell on a swept stem, with a bright lip.
  b.tube(BLACK, 0.041, [s * 0.923, 1.169, -1.33], [s * 1.065, 1.237, -1.265]);
  b.pad(DUST, BLACK, [s * 1.097, 1.307, -1.263], 0.234, 0.173, 0.141);
  b.boxes.push([STEEL, 0.192, 0.132, 0.019, s * 1.097, 1.305, -1.192]);
  // The door jamb beside the cab and the large pressed-in loading panel.
  b.tube(LOW, 0.01, [s * 0.946, 1.166, -0.367], [s * 0.87, 1.842, -0.367], 4);
  b.tube(LOW, 0.008, [s * 0.946, 1.166, 1.067], [s * 0.87, 1.842, 1.067], 4);
  stencil(b, s);
}

export function vanLights(b: BusDetails, lamps: BusDetails, indicators: BusDetails) {
  for (const s of [-1, 1]) {
    const x = s * 0.657;
    b.pad(BLACK, LOW, [x, 0.844, -2.348], 0.474, 0.231, 0.105, 0.11);
    for (const i of [-1, 1]) {
      const px = x + s * i * 0.093;
      b.turn(
        [px, 0.847, -2.387],
        [0, 0, -1],
        12,
        [
          [0.086, 0, 0, BLACK],
          [0.079, 0.021, 0.4, STEEL],
          [0.071, 0.022, 1, IVORY],
          [0.052, 0.009, 1, ALLOY],
          [0.042, 0.015, 1, STEEL],
        ],
        true,
      );
      lamps.turn(
        [px, 0.847, -2.405],
        [0, 0, -1],
        10,
        [
          [0.041, 0, 0, IVORY],
          [0.027, 0.012, 1, IVORY],
        ],
        true,
      );
    }
    indicators.boxes.push([AMBER, 0.039, 0.117, 0.048, s * 0.854, 0.844, -2.38]);
    b.pad(BLACK, DUST, [x, 0.482, -2.428], 0.328, 0.107, 0.042);
    b.pad(STEEL, ALLOY, [x, 0.487, -2.455], 0.101, 0.075, 0.031);
    const rear = s * 0.849;
    b.pad(BLACK, LOW, [rear, 0.987, 2.396], 0.164, 0.473, 0.061, Math.PI);
    for (const [y, c, h] of [
      [0.832, RED, 0.102],
      [0.923, IVORY, 0.066],
      [1.0, AMBER, 0.067],
      [1.116, RED, 0.149],
    ] as const) {
      b.pad(c, BLACK, [rear, y, 2.425], 0.142, h, 0.036, Math.PI);
      if (c === AMBER) indicators.boxes.push([AMBER, 0.118, 0.046, 0.013, rear, y, 2.447]);
      if (c === RED) lamps.boxes.push([RED, 0.106, 0.023, 0.01, rear, y, 2.443]);
    }
    b.boxes.push([RED, 0.178, 0.045, 0.038, s * 0.735, 0.411, 2.452]);
  }
}

// Stamped black plates and small white digits, shared by both ends of the van.
export function numberPlate(b: BusDetails, s: number) {
  const z = s > 0 ? 2.425 : -2.473;
  const x = s > 0 ? -0.375 : 0;
  const y = s > 0 ? 0.815 : 0.647;
  b.boxes.push(
    [STEEL, 0.467, 0.124, 0.042, x, y, z],
    [BLACK, 0.453, 0.114, 0.013, x, y, z + s * 0.025],
  );
  b.boxes.push(
    [BLUE, 0.033, 0.042, 0.012, x - s * 0.199, y + 0.021, z + s * 0.032],
    [YELLOW, 0.033, 0.042, 0.012, x - s * 0.199, y - 0.021, z + s * 0.032],
  );
  for (const [i, mask] of [0x3f, 0x07, 0x5b, 0x7d, 0x77, 0x39].entries()) {
    const cx = x + s * (i - 2.22) * 0.061;
    for (const [part, dy] of [
      [0, 0.033],
      [6, 0],
      [3, -0.033],
    ] as const) {
      if ((mask >> part) & 1) b.boxes.push([IVORY, 0.035, 0.008, 0.009, cx, y + dy, z + s * 0.033]);
    }
    for (const [part, sx, sy] of [
      [1, 1, 1],
      [2, 1, -1],
      [4, -1, -1],
      [5, -1, 1],
    ] as const) {
      if ((mask >> part) & 1)
        b.boxes.push([
          IVORY,
          0.008,
          0.034,
          0.009,
          cx + s * sx * 0.019,
          y + sy * 0.017,
          z + s * 0.033,
        ]);
    }
  }
}
