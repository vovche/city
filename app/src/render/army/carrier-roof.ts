import { CARRIER as size } from '../../army/carrier';
import { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec } from './paint';

const COAT = [0.222, 0.249, 0.193] as const;
const PANE = [0.054, 0.093, 0.115] as const;
const LIGHT = [0.39, 0.422, 0.351] as const;

export function carrierRoof(b: BusDetails) {
  b.turn(
    [0, 2.41, 0],
    [0, 1, 0],
    24,
    [
      [0.853, 0, 0, p.black],
      [0.862, 0.046, 0, p.forest],
      [0.836, 0.064, 0.85, p.leaf],
      [0.695, 0.064, 1, p.steel],
      [0.688, 0.143, 0.1, p.rubber],
    ],
    true,
  );
  b.boxes.push(
    [p.black, 1.244, 0.031, 0.691, 0, 2.437, 1.57],
    [COAT, 1.192, 0.042, 0.639, 0, 2.468, 1.57],
    [p.leaf, 1.432, 0.061, 0.477, 0, 2.438, 2.443],
  );
  for (const s of sides) {
    const x = s * 0.808;
    // Roll bars, hatch rail and aerial.
    b.tube(p.steel, 0.028, [x, 2.498, 0.77], [x, 2.498, 2.702]);
    for (const z of [0.77, 1.75, 2.702]) b.tube(p.rubber, 0.024, [x, 2.413, z], [x, 2.52, z]);
    b.turn(
      [s * 0.767, 2.42, 2.53],
      [0, 1, 0],
      7,
      [
        [0.061, 0, 0, p.black],
        [0.046, 0.082, 0, p.steel],
        [0.028, 0.168, 0.52, p.black],
      ],
      true,
    );
    b.tube(p.steel, 0.007, [s * 0.767, 2.573, 2.53], [s * 0.788, 3.407, 2.704], 4);
    b.boxes.push(
      [p.rubber, 0.198, 0.127, 0.144, x, 2.404, -1.082],
      [p.glint, 0.168, 0.091, 0.027, x, 2.405, -1.164],
    );
    for (let i = 0; i < 4; i++)
      b.boxes.push([p.rubber, 0.009, 0.119, 0.024, x + (i - 1.5) * 0.045, 2.407, -1.18]);
    b.tube(p.rubber, 0.035, [s * 0.407, 2.496, 1.36], [s * 0.18, 2.496, 1.36]);
    for (const z of [0.924, 1.125, 2.13])
      b.boxes.push([p.edge, 0.066, 0.029, 0.064, s * 0.507, 2.441, z]);
  }
}

export function carrierShield() {
  const b = new BusDetails();
  const base = 2.561 - size.mountY;
  b.turn(
    [0, base, 0],
    [0, 1, 0],
    20,
    [
      [0.666, -0.011, 0, p.black],
      [0.641, 0.093, 0.13, COAT],
      [0.589, 0.124, 0.63, p.steel],
    ],
    true,
  );
  b.boxes.push(
    [p.black, 0.271, 0.249, 0.823, 0, -0.035, 0.056],
    [p.rubber, 0.387, 0.229, 0.446, 0, -0.126, 0.196],
    [p.forest, 0.614, 0.305, 0.123, 0, -0.128, 0.474],
  );
  for (const s of sides) {
    // Sloped, split wind deflector, inset sight panes and armour at the sides.
    const a = (x: number, y: number, d = 0): Vec => [s * x, y, -0.624 + 0.281 * y - d];
    b.panel(COAT, a(0.142, -0.281), a(0.587, -0.281), a(0.506, 0.318), a(0.142, 0.318), [0, 0, -1]);
    b.panel(
      p.leaf,
      a(0.587, -0.281),
      [s * 0.652, -0.286, 0.359],
      [s * 0.606, 0.076, 0.359],
      a(0.506, 0.318),
      [s, 0, 0],
    );
    b.panel(
      p.forest,
      [s * 0.652, -0.286, 0.359],
      [s * 0.154, -0.292, 0.656],
      [s * 0.136, 0.081, 0.639],
      [s * 0.606, 0.076, 0.359],
      [s, 0, 1],
    );
    b.panel(
      p.black,
      a(0.166, -0.248, 0.013),
      a(0.522, -0.248, 0.013),
      a(0.499, -0.033, 0.013),
      a(0.166, -0.033, 0.013),
      [0, 0, -1],
    );
    b.panel(
      p.lens,
      a(0.191, -0.222, 0.025),
      a(0.496, -0.222, 0.025),
      a(0.476, -0.051, 0.025),
      a(0.191, -0.051, 0.025),
      [0, 0, -1],
    );
    for (const x of [0.253, 0.435])
      b.tube(p.glint, 0.007, a(x, -0.208, 0.036), a(x - 0.024, -0.062, 0.036));
    b.tube(LIGHT, 0.013, a(0.143, 0.318), a(0.506, 0.318));
    b.tube(p.steel, 0.025, [s * 0.652, -0.285, 0.359], a(0.58, -0.275));
    b.tube(p.leaf, 0.049, [s * 0.311, base, 0], [s * 0.311, -0.012, -0.344]);
    b.tube(p.rubber, 0.02, [s * 0.6, -0.242, 0.062], [s * 0.6, 0.109, 0.062]);
    b.boxes.push(
      [p.black, 0.071, 0.213, 0.282, s * 0.615, -0.082, -0.146],
      [PANE, 0.044, 0.171, 0.245, s * 0.671, -0.086, -0.146],
      [p.glint, 0.022, 0.103, 0.015, s * 0.697, -0.079, -0.188],
    );
  }
  return b.data();
}

export function carrierBarrel() {
  const b = new BusDetails();
  b.boxes.push(
    [p.rubber, 0.171, 0.153, 0.984, 0, 0.008, -0.15],
    [p.steel, 0.103, 0.041, 0.426, 0, 0.096, -0.396],
    [p.black, 0.075, 0.096, 0.107, 0, 0.141, -0.41],
  );
  b.turn(
    [0, 0, 0],
    [0, 0, -1],
    12,
    [
      [0.077, 0.528, 0, p.steel],
      [0.074, 0.744, 0.01, p.rubber],
      [0.039, 0.814, 0.74, p.steel],
      [0.033, 1.498, 0, p.steel],
      [0.047, 1.508, 0.1, p.rubber],
      [0.048, size.muzzle, 0.08, p.steel],
      [0.028, size.muzzle, 1, LIGHT],
      [0.027, size.muzzle - 0.062, 0, p.black],
    ],
    true,
  );
  for (let i = 0; i < 5; i++)
    b.boxes.push([p.black, 0.098, 0.021, 0.015, 0, 0.009, -1.57 - 0.035 * i]);
  return b.data();
}
