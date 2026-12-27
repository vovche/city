import { CARRIER as size } from '../../army/carrier';
import { BusDetails } from '../bus-details';
import type { Colour } from '../bus-parts';
import { marker, paint as p, sides, type Vec } from './paint';

const COAT = [0.225, 0.257, 0.197] as const;
const LIP = [0.327, 0.349, 0.277] as const;
const EDGE = [0.138, 0.168, 0.134] as const;
const PANE = [0.064, 0.099, 0.113] as const;
const HIP = 1.12;
const FACE = 1.735;
const width = (y: number) => HIP - Math.max(0, y - FACE) * 0.154;
const nose = (y: number) => -1.482 + Math.max(0, y - FACE) * 0.701;

function shell(b: BusDetails) {
  const front = (x: number, y: number): Vec => [x, y, nose(y)];
  const side = (s: number, y: number, z: number): Vec => [s * width(y), y, z];
  const end = 2.91;
  const roof = 2.386;
  b.boxes.push(
    [p.black, 1.42, 0.352, 5.63, 0, 0.687, 0.012],
    [EDGE, 2.095, 0.478, 2.45, 0, 0.89, 0],
    [p.leaf, 2.205, 0.265, 5.816, 0, 1.502, 0.014],
    [COAT, 2.064, 0.078, 3.985, 0, roof, 0.927],
    [p.forest, 1.84, 0.104, 3.68, 0, roof - 0.086, 1.01],
  );
  for (const s of sides) {
    const lower: Vec = [s, 0, 0];
    b.panel(
      COAT,
      side(s, 1.325, -2.86),
      side(s, 1.325, end),
      side(s, FACE, end),
      side(s, FACE, -1.482),
      lower,
    );
    b.panel(
      COAT,
      side(s, FACE, -1.482),
      side(s, FACE, end),
      side(s, roof, end),
      side(s, roof, nose(roof)),
      lower,
    );
    b.panel(
      EDGE,
      side(s, 0.755, -1.204),
      side(s, 0.755, 1.204),
      side(s, 1.38, 1.204),
      side(s, 1.38, -1.204),
      lower,
    );
    b.panel(
      p.leaf,
      [s * 0.835, 0.52, -1.222],
      [s * 0.835, 0.52, 1.222],
      side(s, 0.755, 1.222),
      side(s, 0.755, -1.222),
      [s, -1, 0],
    );
    b.panel(
      COAT,
      side(s, 0.785, 2.53),
      side(s, 0.785, end),
      side(s, 1.397, end),
      side(s, 1.397, 2.53),
      lower,
    );
    b.panel(
      p.leaf,
      side(s, 0.914, -2.956),
      side(s, 0.914, -2.53),
      side(s, 1.371, -2.53),
      side(s, 1.51, -2.956),
      lower,
    );
    b.panel(
      COAT,
      side(s, 1.325, -2.956),
      side(s, 1.325, -1.482),
      side(s, FACE, -1.482),
      side(s, 1.531, -2.956),
      lower,
    );
    b.tube(LIP, 0.02, side(s, roof, nose(roof)), side(s, roof, end));
    b.boxes.push(
      [p.black, 0.19, 0.075, 2.43, s * 1.133, 0.636, 0],
      [EDGE, 0.21, 0.039, 2.47, s * 1.146, 0.681, 0],
      [p.steel, 0.036, 0.053, 2.458, s * 1.238, 0.652, 0],
    );
    for (const z of [-1.04, -0.476, 0.5, 1.04])
      b.tube(p.steel, 0.026, [s * 0.77, 0.61, z], [s * 1.192, 0.634, z]);
    for (const axle of sides) {
      const z = axle * size.axle;
      b.boxes.push([p.black, 0.09, 0.641, 1.47, s * 0.758, 0.986, z]);
      if (s > 0) b.tube(p.black, 0.135, [-0.97, 0.538, z], [0.97, 0.538, z], 10);
      b.tube(p.steel, 0.069, [s * 0.672, 0.523, z], [s * 0.79, 1.192, z], 8);
      b.boxes.push([p.black, 0.242, 0.078, 1.284, s * 0.867, 1.23, z]);
      arch(b, s, z);
    }
    marker(b, s, 1.152, 1.324, 0.184, 0.174);
  }
  b.panel(
    COAT,
    front(-HIP, FACE),
    front(HIP, FACE),
    front(width(roof), roof),
    front(-width(roof), roof),
    [0, 0, -1],
  );
  b.panel(
    p.leaf,
    [-HIP, 0.778, end],
    [HIP, 0.778, end],
    [width(roof), roof, end],
    [-width(roof), roof, end],
    [0, 0, 1],
  );
}

function arch(b: BusDetails, s: number, z: number) {
  const chain = [
    [-0.756, 0.817],
    [-0.568, 1.268],
    [-0.427, 1.353],
    [0.445, 1.353],
    [0.573, 1.248],
    [0.754, 0.797],
  ] as const;
  const at = (i: number, x: number, h: number): Vec => [s * x, chain[i]![1] + h, z + chain[i]![0]];
  for (let i = 1; i < chain.length; i++) {
    const j = i - 1;
    b.panel(EDGE, at(j, 0.976, 0), at(i, 0.976, 0), at(i, 1.263, 0), at(j, 1.263, 0), [0, -1, 0]);
    b.panel(
      COAT,
      at(j, 1.082, 0.081),
      at(i, 1.082, 0.081),
      at(i, 1.263, 0.043),
      at(j, 1.263, 0.043),
      [0, 1, 0],
    );
    b.panel(LIP, at(j, 1.263, 0), at(i, 1.263, 0), at(i, 1.263, 0.043), at(j, 1.263, 0.043), [
      s,
      0,
      0,
    ]);
    b.panel(
      COAT,
      at(j, 1.111, 0.044),
      at(i, 1.111, 0.044),
      at(i, 1.111, 1.419 - chain[i]![1]),
      at(j, 1.111, 1.419 - chain[j]![1]),
      [s, 0, 0],
    );
    b.tube(EDGE, 0.016, at(j, 1.267, 0.012), at(i, 1.267, 0.012), 5);
  }
  b.boxes.push([p.rubber, 0.346, 0.46, 0.033, s * 1.056, 0.56, z + 0.693]);
}

/** A window follows the slope of the side armour. The narrow rebate on
 * each edge throws a shadow and keeps a glint of sky at glancing angles. */
function sidePane(b: BusDetails, s: number, z: number, w: number, h: number, y: number) {
  function plate(dim: number, offset: number, colour: Colour) {
    const a = w / 2 + dim,
      c = h / 2 + dim;
    const point = (u: number, v: number): Vec => [s * (width(y + v) + offset), y + v, z + u];
    b.panel(colour, point(-a, -c), point(a, -c), point(a, c), point(-a, c), [s, 0, 0]);
  }
  plate(0.063, 0.033, EDGE);
  plate(0.041, 0.045, LIP);
  plate(0.027, 0.047, p.black);
  plate(0, 0.049, PANE);
  b.tube(
    p.lens,
    0.009,
    [s * (width(y - h / 2) + 0.055), y - h / 2, z - w / 2],
    [s * (width(y - h / 2) + 0.055), y - h / 2, z + w / 2],
  );
}

function doors(b: BusDetails, s: number) {
  const at = (z: number, y: number, d = 0.036): Vec => [s * (width(y) + d), y, z];
  for (const z of [-0.607, 0.51]) {
    const f = z - 0.5,
      e = z + 0.5;
    const frame = [
      at(f + 0.107, 0.81),
      at(e - 0.116, 0.81),
      at(e, 0.942),
      at(e, FACE),
      at(e - 0.021, 2.306),
      at(f + 0.069, 2.306),
      at(f, FACE),
      at(f, 0.936),
    ];
    for (let i = 0; i < frame.length; i++)
      b.tube(EDGE, 0.014, frame[i]!, frame[(i + 1) % frame.length]!, 6);
    b.panel(COAT, at(f, 0.94), at(e, 0.94), at(e, FACE), at(f, FACE), [s, 0, 0]);
    b.panel(p.leaf, at(f, 0.94), at(e, 0.94), at(e - 0.12, 0.814), at(f + 0.109, 0.814), [s, 0, 0]);
    b.tube(LIP, 0.014, at(f, FACE, 0.05), at(e, FACE, 0.05), 5);
    sidePane(b, s, z + 0.022, 0.657, 0.353, 2.028);
    for (const y of [1.035, 1.556]) {
      b.boxes.push(
        [EDGE, 0.07, 0.092, 0.218, s * 1.169, y, f],
        [p.steel, 0.078, 0.147, 0.05, s * 1.183, y, f],
      );
      for (const u of [-0.086, 0.086])
        b.boxes.push([LIP, 0.019, 0.025, 0.025, s * 1.206, y, f + u]);
    }
    b.boxes.push([EDGE, 0.037, 0.13, 0.243, s * 1.157, 1.508, e - 0.197]);
    b.tube(p.rubber, 0.023, at(e - 0.297, 1.529, 0.103), at(e - 0.102, 1.529, 0.103));
    for (const u of [e - 0.29, e - 0.109])
      b.tube(p.black, 0.019, at(u, 1.529, 0.024), at(u, 1.529, 0.1));
  }
  for (const z of [1.526, 2.355]) {
    sidePane(b, s, z, 0.452, 0.144, 2.094);
    b.turn(
      at(z, 1.819, 0.04),
      [s, 0, 0],
      12,
      [
        [0.089, 0, 0, p.black],
        [0.089, 0.015, 0, EDGE],
        [0.079, 0.024, 1, COAT],
      ],
      true,
    );
    b.boxes.push(
      [EDGE, 0.105, 0.311, 0.473, s * 1.165, 1.537, z],
      [p.leaf, 0.128, 0.267, 0.436, s * 1.172, 1.546, z],
    );
    for (const u of [-0.159, 0.159])
      b.boxes.push(
        [p.black, 0.038, 0.29, 0.035, s * 1.23, 1.548, z + u],
        [p.edge, 0.041, 0.046, 0.048, s * 1.235, 1.595, z + u],
      );
  }
  // Mirror stalks and grab rail.
  for (const y of [1.632, 2.241])
    b.tube(p.steel, 0.018, at(-1.16, y, 0.025), [s * 1.362, 1.973 + (y - 1.9) * 0.35, -1.212]);
  b.boxes.push(
    [p.rubber, 0.15, 0.317, 0.123, s * 1.347, 1.992, -1.219],
    [p.lens, 0.122, 0.287, 0.024, s * 1.349, 1.992, -1.156],
  );
  b.tube(p.steel, 0.019, at(2.782, 1.549, 0.096), at(2.782, 2.252, 0.096));
  for (const y of [1.549, 2.252]) b.tube(p.steel, 0.02, at(2.782, y, 0.098), at(2.782, y, 0.012));
}

export function carrierShell(b: BusDetails) {
  shell(b);
  for (const s of sides) doors(b, s);
}
