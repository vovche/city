// Lens centres and half-sizes in metres on the right half of each body. Depth and tilt
// come from the model's own lamp surfaces, including the swept corners of the bumpers.
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import type { Fittings, Point } from './car-fittings';

type Lens = readonly [x: number, y: number, rx: number, ry?: number];
type Pair = readonly [front: Lens[], rear: Lens[]];
const OPTICS: Record<string, Pair> = {
  vaz2107: [
    [
      [0.48, 0.727, 0.064],
      [0.625, 0.727, 0.06],
    ],
    [[0.5, 0.67, 0.118, 0.043]],
  ],
  vaz2101: [[[0.62, 0.63, 0.079]], [[0.465, 0.625, 0.098, 0.029]]],
  vaz2104: [
    [
      [0.475, 0.773, 0.065],
      [0.62, 0.773, 0.065],
    ],
    [[0.682, 0.81, 0.046, 0.128]],
  ],
  samara: [
    [
      [0.43, 0.606, 0.059],
      [0.562, 0.606, 0.055],
    ],
    [[0.51, 0.615, 0.134, 0.042]],
  ],
  tavria: [[[0.474, 0.657, 0.057]], [[0.525, 0.735, 0.106, 0.045]]],
  nexia: [
    [
      [0.415, 0.65, 0.045],
      [0.533, 0.65, 0.044],
    ],
    [[0.565, 0.77, 0.1, 0.047]],
  ],
  octavia: [
    [
      [0.425, 0.635, 0.048],
      [0.554, 0.644, 0.045],
    ],
    [[0.585, 0.84, 0.065, 0.09]],
  ],
  bogdan: [
    [
      [0.74, 0.684, 0.081],
      [0.932, 0.684, 0.081],
    ],
    [[0.925, 0.84, 0.066, 0.132]],
  ],
  gazelle: [
    [
      [0.535, 0.702, 0.064],
      [0.666, 0.702, 0.055],
    ],
    [[0.688, 0.825, 0.055, 0.091]],
  ],
  jetta: [
    [
      [0.513, 0.636, 0.045],
      [0.635, 0.636, 0.042],
    ],
    [
      [0.488, 0.95, 0.092, 0.01],
      [0.488, 0.864, 0.091, 0.019],
      [0.663, 0.898, 0.06, 0.054],
    ],
  ],
  inster: [[[0.535, 0.795, 0.087]], [[0.54, 0.961, 0.086, 0.038]]],
  enyaq: [
    [
      [0.558, 0.77, 0.041],
      [0.676, 0.795, 0.039],
    ],
    [[0.629, 1.022, 0.117, 0.034]],
  ],
  jimny: [[[0.52, 0.795, 0.081]], [[0.574, 0.68, 0.084, 0.032]]],
  microlino: [[[0.72, 1, 0.072]], [[0.374, 0.75, 0.115, 0.016]]],
  smart: [[[0.535, 0.624, 0.064]], [[0.62, 0.89, 0.075, 0.069]]],
  'octavia-combi': [
    [
      [0.456, 0.623, 0.037],
      [0.607, 0.64, 0.04],
    ],
    [[0.646, 1.01, 0.087, 0.052]],
  ],
  'passat-b3': [
    [
      [0.403, 0.687, 0.068],
      [0.575, 0.687, 0.064],
    ],
    [[0.554, 0.855, 0.137, 0.064]],
  ],
  'police-duster': [
    [
      [0.559, 0.79, 0.058],
      [0.692, 0.788, 0.052],
    ],
    [[0.66, 0.922, 0.092, 0.093]],
  ],
  'police-corolla': [
    [
      [0.535, 0.611, 0.036],
      [0.652, 0.636, 0.037],
    ],
    [
      [0.645, 0.941, 0.082, 0.022],
      [0.645, 0.85, 0.082, 0.017],
    ],
  ],
};

// Each successive ring is a fraction of the aperture, with an axial offset in millimetres.
// A recessed reflector sits inside the bright lip. The central lens bulges back out.
type Step = readonly [radius: number, depth: number, part: PartClass, rgb: number];
const HEAD: Step[] = [
  [1, -10, 'trim', 0x10151c],
  [1, 12, 'trim', 0x10151c],
  [0.92, 18, 'chrome', 0xdce9f4],
  [0.82, 18, 'chrome', 0xffffff],
  [0.64, 7, 'chrome', 0x647488],
  [0.52, 8, 'trim', 0x0c1726],
  [0.43, 16, 'frontLamp', 0x6a97c4],
  [0.26, 21, 'frontLamp', 0xb7d4ee],
  [0, 23, 'frontLamp', 0xecfaff],
];
const SURROUND: Step[] = [
  [1, -12, 'trim', 0x121921],
  [1, 8, 'trim', 0x10141b],
  [0.964, 12, 'chrome', 0x72889a],
  [0.92, 12, 'gloss', 0x2a3444],
  [0.88, 4, 'trim', 0x111823],
];
const TAIL: Step[] = [
  [1, -9, 'trim', 0x270710],
  [1, 6, 'gloss', 0x46040e],
  [0.91, 12, 'rearLamp', 0xac0816],
  [0.76, 14, 'rearLamp', 0xf00f18],
  [0.62, 10, 'rearLamp', 0x94020e],
  [0, 15, 'rearLamp', 0xcb050b],
];

/** Nearest outward-facing lamp vertex on the right. Extend its tangent plane to the lens. */
function mount(body: CarGeometryData, rear: boolean, x: number, y: number) {
  const { positions: p, normals: n, colours } = body;
  const part = partClassByte(rear ? 'rearLamp' : 'frontLamp');
  const sign = rear ? 1 : -1;
  let best = Infinity,
    at = -1;
  for (let i = 0; i < colours.length / 4; i++) {
    if (colours[i * 4 + 3] !== part) continue;
    const k = i * 3;
    if (sign * p[k + 2]! <= 0 || sign * n[k + 2]! < 0.45 || p[k]! < 0) continue;
    const d = (p[k]! - x) ** 2 + (p[k + 1]! - y) ** 2;
    if (d < best) {
      best = d;
      at = k;
    }
  }
  if (at < 0) return null;
  const dx = -n[at]! / n[at + 2]!,
    dy = -n[at + 1]! / n[at + 2]!;
  const z = p[at + 2]! + (x - p[at]!) * dx + (y - p[at + 1]!) * dy;
  return { dx, dy, z };
}

function optic(
  mesh: Fittings,
  body: CarGeometryData,
  rear: boolean,
  [x, y, rx, ry = rx]: Lens,
  steps = rear ? TAIL : HEAD,
): void {
  const base = mount(body, rear, x, y);
  if (!base) return;
  const count = steps === HEAD ? 16 : 12;
  const sign = rear ? 1 : -1;
  const curve = (u: number) =>
    steps === HEAD ? u : Math.sign(u) * Math.abs(u) ** (rear ? 0.38 : 0.23);
  for (const side of [-1, 1]) {
    const point = (i: number, [r, h]: Step): Point => {
      const angle = (side * sign * i * Math.PI * 2) / count;
      const a = rx * r * curve(Math.cos(angle)),
        b = ry * r * curve(Math.sin(angle));
      return [side * (x + a), y + b, base.z + base.dx * a + base.dy * b + (sign * h) / 1000];
    };
    for (let i = 0; i < count; i++) {
      let a = point(i, steps[0]!),
        b = point(i + 1, steps[0]!);
      for (let j = 1; j < steps.length; j++) {
        const step = steps[j]!;
        const c = point(i + 1, step),
          d = point(i, step);
        mesh.face(step[2], step[3], a, b, c, step[0] ? d : undefined);
        a = d;
        b = c;
      }
    }
  }
}

export function addOptics(mesh: Fittings, body: CarGeometryData, id: string): void {
  const pair = OPTICS[id];
  if (!pair) return;
  if (id === 'jetta') optic(mesh, body, false, [0.577, 0.636, 0.137, 0.057], SURROUND);
  for (const lens of pair[0]) optic(mesh, body, false, lens);
  for (const lens of pair[1]) optic(mesh, body, true, lens);
}
