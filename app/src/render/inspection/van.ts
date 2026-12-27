// Short wheelbase panel van. The side sheets stop at the arch returns.
// Sloped glass and seals are laid into the cab opening, not over a box.
import { BusDetails } from '../bus-details';
import type { Colour } from '../bus-parts';
import {
  BLACK,
  OLIVE,
  EDGE,
  LOW,
  fittings,
  numberPlate,
  vanLights,
  vanWheel,
} from './van-fittings';

const SHADE: Colour = [0.204, 0.215, 0.146];
const GLASS: Colour = [0.137, 0.21, 0.233];
const SKY: Colour = [0.267, 0.342, 0.354];
const TRIM: Colour = [0.126, 0.136, 0.134];
const SILVER: Colour = [0.569, 0.601, 0.613];
const RED: Colour = [0.712, 0.037, 0.021];
type V = [number, number, number];
export const WHEEL_Z = [-1.54, 1.46];
const ARCH_M = 0.403;
const STEPS = 14;
const SHOULDER_M = 0.805;

function skirt(b: BusDetails, s: number) {
  const outside: V = [s, 0, 0];
  const point = (y: number, z: number, x = 0.95): V => [x * s, y, z];
  const fill = (z: number, end: number) => {
    b.panel(
      SHADE,
      point(0.24, z, 0.906),
      point(0.31, z),
      point(0.31, end),
      point(0.24, end, 0.906),
      outside,
    );
    b.panel(
      OLIVE,
      point(0.31, z),
      point(SHOULDER_M, z),
      point(SHOULDER_M, end),
      point(0.31, end),
      outside,
    );
  };
  let start = -2.271;
  for (const z of WHEEL_Z) {
    fill(start, z - ARCH_M);
    const at = (i: number, r: number, x: number): V => {
      const a = (i / STEPS) * Math.PI;
      return point(0.33 + Math.sin(a) * r, z - Math.cos(a) * r, x);
    };
    for (let i = 0; i < STEPS; i++) {
      const a = at(i, ARCH_M, 0.95),
        d = at(i + 1, ARCH_M, 0.95);
      const inner = at(i, 0.377, 0.968),
        next = at(i + 1, 0.377, 0.968);
      b.panel(OLIVE, a, point(SHOULDER_M, a[2]), point(SHOULDER_M, d[2]), d, outside);
      b.panel(EDGE, a, inner, next, d, outside);
      b.panel(BLACK, inner, at(i, 0.377, 0.732), at(i + 1, 0.377, 0.732), next, [0, -1, 0]);
    }
    start = z + ARCH_M;
  }
  fill(start, 2.295);
  // A shoulder that rises from the short bonnet, with a folded return on the sill.
  b.panel(
    OLIVE,
    point(0.805, -2.271),
    point(1.007, -2.231, 0.906),
    point(1.169, -1.785, 0.932),
    point(0.805, -1.785),
    outside,
  );
  b.panel(
    OLIVE,
    point(0.805, -1.785),
    point(1.169, -1.785, 0.932),
    point(1.169, 2.295, 0.932),
    point(0.805, 2.295),
    outside,
  );
  b.panel(
    EDGE,
    point(1.168, -1.785, 0.932),
    point(1.206, -1.745, 0.915),
    point(1.206, 2.295, 0.915),
    point(1.168, 2.295, 0.932),
    outside,
  );
}

function cab(b: BusDetails, glass: BusDetails, s: number) {
  const out: V = [s, 0, 0];
  const side = (y: number, z: number, by = 0): V => [(0.916 + by - 0.085 * (y - 1.206)) * s, y, z];
  const bottom = side(1.206, -1.745);
  const a = side(1.216, -1.605),
    b1 = side(1.782, -1.058),
    c = side(1.782, -0.445),
    d = side(1.216, -0.445);
  b.panel(EDGE, bottom, side(1.847, -1.091), b1, a, out);
  b.panel(OLIVE, b1, side(1.847, -1.091), side(1.847, 2.295), side(1.782, 2.295), out);
  b.panel(LOW, d, c, side(1.782, 2.295), side(1.206, 2.295), out);
  b.panel(
    OLIVE,
    side(1.211, -0.361, 0.004),
    side(1.775, -0.361, 0.004),
    side(1.775, 2.273, 0.004),
    side(1.211, 2.273, 0.004),
    out,
  );
  for (const z of [-0.268, 1.126]) {
    const end = z < 0 ? 1.029 : 2.215;
    const inset = 0.009;
    b.panel(
      SHADE,
      side(1.251, z, inset),
      side(1.747, z, inset),
      side(1.747, end, inset),
      side(1.251, end, inset),
      out,
    );
    b.panel(
      OLIVE,
      side(1.262, z + 0.011, 0.012),
      side(1.729, z + 0.011, 0.012),
      side(1.729, end - 0.017, 0.012),
      side(1.262, end - 0.017, 0.012),
      out,
    );
    b.tube(EDGE, 0.007, side(1.255, z, 0.01), side(1.255, end, 0.01), 5);
  }
  glass.panel(GLASS, a, b1, c, d, out);
  for (const [u, v] of [
    [a, b1],
    [b1, c],
    [c, d],
    [d, a],
  ] as const)
    b.tube(BLACK, 0.022, u, v, 6);
  b.tube(LOW, 0.028, side(1.203, -1.691), side(1.801, -1.072), 6);
  b.tube(BLACK, 0.014, side(1.208, -1.257), side(1.601, -1.257), 4);
  // Radiused roof edge and longitudinal pressing.
  b.panel(
    EDGE,
    side(1.847, -1.091),
    [s * 0.797, 1.919, -1.027],
    [s * 0.797, 1.919, 2.281],
    side(1.847, 2.295),
    [s, 1, 0],
  );
  b.panel(
    EDGE,
    [s * 0.797, 1.919, -1.027],
    [s * 0.728, 1.95, -0.982],
    [s * 0.728, 1.95, 2.225],
    [s * 0.797, 1.919, 2.281],
    [s, 1, 0],
  );
  for (const x of [0.23, 0.47, 0.684])
    b.tube(OLIVE, 0.017, [s * x, 1.954, -0.584], [s * x, 1.954, 2.084], 6);
  b.panel(LOW, [s * 0.848, 1.15, -1.822], [s * 0.785, 1.866, -1.1], side(1.847, -1.091), bottom, [
    s,
    0,
    -1,
  ]);
  // Thin seat shells and headrests seen through the windscreen.
  b.pad(TRIM, BLACK, [s * 0.431, 1.156, -0.512], 0.49, 0.616, 0.181, 0.114);
  b.pad(BLACK, TRIM, [s * 0.431, 1.573, -0.474], 0.286, 0.206, 0.161, 0.114);
}

function fascia(b: BusDetails, glass: BusDetails) {
  const cross = (y: number, z: number, x: number): [V, V] => [
    [-x, y, z],
    [x, y, z],
  ];
  const front: V = [0, 0, -1];
  function strip(p: BusDetails, paint: Colour, a: [V, V], d: [V, V]) {
    p.panel(paint, a[0], d[0], d[1], a[1], front);
  }
  strip(b, OLIVE, cross(0.664, -2.397, 0.886), cross(1.007, -2.231, 0.906));
  strip(b, EDGE, cross(1.007, -2.231, 0.906), cross(1.169, -1.785, 0.932));
  const wind = cross(1.163, -1.822, 0.848),
    top = cross(1.866, -1.1, 0.785);
  strip(glass, SKY, wind, top);
  strip(b, EDGE, top, cross(1.95, -0.982, 0.728));
  for (const i of [0, 1] as const) {
    b.tube(BLACK, 0.033, wind[i], top[i]);
    const s = i ? 1 : -1;
    b.tube(BLACK, 0.013, [s * 0.39 - 0.309, 1.22, -1.775], [s * 0.39 + 0.333, 1.238, -1.759]);
    b.tube(BLACK, 0.015, [s * 0.39 - 0.051, 1.23, -1.762], [s * 0.39 + 0.268, 1.155, -1.847]);
  }
  b.tube(BLACK, 0.024, top[0], top[1]);
  b.pad(LOW, OLIVE, [0, 0.472, -2.344], 1.881, 0.406, 0.215);
  b.pad(TRIM, BLACK, [0, 0.841, -2.386], 0.839, 0.23, 0.052, 0.117);
  b.pad(BLACK, TRIM, [0, 0.483, -2.456], 0.898, 0.177, 0.033);
  for (const y of [0.424, 0.464, 0.504, 0.544, 0.773, 0.811, 0.849, 0.887, 0.925])
    b.boxes.push([TRIM, 0.794, 0.014, 0.037, 0, y, y > 0.6 ? -2.411 : -2.466]);
  b.turn(
    [0, 0.852, -2.43],
    front,
    16,
    [
      [0.093, 0, 0, SILVER],
      [0.091, 0.021, 1, SILVER],
      [0.077, 0.023, 1, BLACK],
    ],
    true,
  );
  b.boxes.push([BLACK, 1.712, 0.196, 0.358, 0, 1.075, -1.51]);
  b.turn([-0.454, 1.168, -1.223], [0, 0.39, 0.92081], 14, [
    [0.189, 0, 0, BLACK],
    [0.188, 0.031, 0.3, TRIM],
    [0.158, 0.031, 1, BLACK],
    [0.158, 0, 0, BLACK],
  ]);
}

function loadingDoor(s: number) {
  const b = new BusDetails();
  if (s < 0) numberPlate(b, 1);
  b.pad(OLIVE, LOW, [s * 0.385, 1.193, 2.369], 0.758, 1.246, 0.073, Math.PI);
  b.pad(SHADE, EDGE, [s * 0.385, 1.478, 2.393], 0.666, 0.513, 0.047, Math.PI);
  b.boxes.push(
    [TRIM, 0.234, 0.053, 0.062, s * 0.126, 0.989, 2.403],
    [BLACK, 0.671, 0.536, 0.053, s * 0.385, 0.932, 2.321],
    [LOW, 0.613, 0.484, 0.033, s * 0.385, 0.932, 2.283],
    [BLACK, 0.654, 0.489, 0.048, s * 0.385, 1.481, 2.326],
    [LOW, 0.115, 0.038, 0.071, s * 0.153, 1.153, 2.267],
  );
  for (const y of [0.805, 1.593]) {
    b.boxes.push([TRIM, 0.058, 0.132, 0.066, s * 0.768, y, 2.41]);
    b.tube(SILVER, 0.012, [s * 0.77, y - 0.079, 2.451], [s * 0.77, y + 0.079, 2.451], 6);
  }
  return b.data();
}

export function panelVan() {
  const b = new BusDetails(),
    glass = new BusDetails(),
    lamps = new BusDetails(),
    indicators = new BusDetails();
  b.boxes.push(
    [BLACK, 1.49, 0.311, 4.509, 0, 0.406, 0],
    [BLACK, 1.49, 0.202, 2.076, 0, 0.663, -1.216],
    [TRIM, 1.51, 0.031, 2.382, 0, 0.576, 1.069],
    [LOW, 1.445, 0.128, 3.376, 0, 1.884, 0.636],
    [OLIVE, 1.459, 0.037, 3.21, 0, 1.934, 0.623],
    [LOW, 1.728, 0.062, 0.163, 0, 1.85, 2.277],
    [TRIM, 1.728, 1.288, 0.074, 0, 1.183, 0.162],
    [LOW, 1.881, 0.312, 0.236, 0, 0.406, 2.332],
    [BLACK, 1.822, 0.049, 0.176, 0, 0.571, 2.366],
    [RED, 0.453, 0.044, 0.049, 0, 1.859, 2.382],
    [BLACK, 1.244, 0.067, 0.256, 0, 0.307, 2.41],
    [SILVER, 1.22, 0.021, 0.129, 0, 0.343, 2.469],
  );
  for (const s of [-1, 1]) {
    if (s < 0) numberPlate(b, -1);
    const out: V = [s, 0, 0];
    b.panel(
      OLIVE,
      [s * 0.95, 0.687, -2.271],
      [s * 0.906, 1.007, -2.231],
      [s * 0.846, 0.971, -2.355],
      [s * 0.878, 0.693, -2.415],
      out,
    );
    b.panel(
      LOW,
      [s * 0.95, 0.24, 2.295],
      [s * 0.93, 1.168, 2.295],
      [s * 0.903, 1.183, 2.376],
      [s * 0.913, 0.332, 2.376],
      out,
    );
    b.panel(
      OLIVE,
      [s * 0.93, 1.168, 2.295],
      [s * 0.862, 1.85, 2.295],
      [s * 0.826, 1.871, 2.372],
      [s * 0.903, 1.183, 2.376],
      out,
    );
    b.tube(EDGE, 0.016, [s * 0.78, 1.864, 2.358], [s * 0.693, 1.924, 2.257]);
    b.boxes.push([LOW, 0.032, 0.836, 0.063, s * 0.775, 1.382, 2.358]);
    skirt(b, s);
    cab(b, glass, s);
    fittings(b, s);
    b.boxes.push(
      [BLACK, 0.188, 1.217, 2.096, s * 0.784, 1.192, 1.248],
      [TRIM, 0.325, 0.157, 1.566, s * 0.559, 0.883, 1.152],
      [SHADE, 0.112, 0.341, 1.559, s * 0.656, 1.117, 1.144],
      [LOW, 0.135, 1.148, 0.145, s * 0.855, 0.903, 2.297],
      [LOW, 0.101, 0.481, 0.171, s * 0.878, 0.551, -2.312],
    );
  }
  fascia(b, glass);
  vanLights(b, lamps, indicators);
  return {
    body: b.data(),
    doorL: loadingDoor(-1),
    doorR: loadingDoor(1),
    left: vanWheel(-1),
    right: vanWheel(1),
    glass: glass.data(),
    lamps: lamps.data(),
    indicators: indicators.data(),
  };
}
