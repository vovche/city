// Procedural low-poly traffic cars: a side profile extruded across the car width, plus 8-sided
// wheels, lamps and plates, all in one vertex-coloured geometry (nose at −z).
// It is the distant look of every car; the vertex colour alpha is the part class of car-parts.ts.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { partClassByte, type PartClass } from './car-parts';

export type CarKind = 'sedan' | 'hatchback' | 'van';
export const CAR_KINDS: readonly CarKind[] = ['sedan', 'hatchback', 'van'];

/**
 * Paint factors of the parked-car materials in the city GLB (`car_white` … `car_brown`, linear),
 * in the generator's CAR_COLOURS order; traffic and the drivable cars use the same palette.
 */
export const CAR_PAINTS: readonly Color3[] = [
  new Color3(0.82, 0.82, 0.8),
  new Color3(0.55, 0.57, 0.58),
  new Color3(0.11, 0.12, 0.14),
  new Color3(0.45, 0.08, 0.06),
  new Color3(0.07, 0.15, 0.35),
  new Color3(0.1, 0.26, 0.14),
  new Color3(0.6, 0.55, 0.42),
  new Color3(0.27, 0.14, 0.075),
];

/** The same palette as gloss lacquer in the city's gamma-space light, sRGB 0…1. */
export const CAR_LACQUERS: readonly (readonly [number, number, number])[] = [
  [0.9, 0.9, 0.88],
  [0.62, 0.65, 0.68],
  [0.13, 0.14, 0.16],
  [0.7, 0.07, 0.06],
  [0.08, 0.22, 0.54],
  [0.07, 0.36, 0.2],
  [0.78, 0.7, 0.5],
  [0.38, 0.19, 0.1],
];

/** Buses are never black or graphite: white, yellow, sky blue and cream instead. */
export const BUS_LACQUERS: typeof CAR_LACQUERS = [
  [0.9, 0.9, 0.88],
  [0.93, 0.7, 0.12],
  [0.32, 0.6, 0.82],
  [0.88, 0.82, 0.64],
];

/** Deterministic paint of the n-th car of a body kind (0…CAR_PAINTS.length − 1). */
export function trafficPaintIndex(color: number, nth: number): number {
  return (nth + color * 2) % CAR_PAINTS.length;
}

export interface CarDimensions {
  length: number;
  width: number;
  height: number;
}

/** Footprint of each procedural body, m (same proportions the generator parked). */
export const CAR_DIMENSIONS: Record<CarKind, CarDimensions> = {
  sedan: { length: 4.18, width: 1.78, height: 1.45 },
  hatchback: { length: 3.9, width: 1.74, height: 1.48 },
  van: { length: 4.52, width: 1.9, height: 2.08 },
};

/** Models much smaller than the box of their kind, m. */
const SMALL_FOOTPRINTS: Readonly<Record<string, CarDimensions>> = {
  microlino: { length: 2.52, width: 1.47, height: 1.5 },
  smart: { length: 2.7, width: 1.66, height: 1.56 },
  jimny: { length: 3.66, width: 1.72, height: 1.72 },
  inster: { length: 3.85, width: 1.61, height: 1.6 },
};

/** The box of a car for collisions and boarding. */
export const carDimensions = (kind: CarKind, model?: string): CarDimensions =>
  (model ? SMALL_FOOTPRINTS[model] : undefined) ?? CAR_DIMENSIONS[kind];

/** Triangle budget per car (brief: ≤ 350). */
export const CAR_TRIANGLE_BUDGET = 350;

type Rgb = readonly [number, number, number];
type P2 = readonly [number, number]; // (z, y) of the side profile
type P3 = readonly [number, number, number];

interface Look {
  part: PartClass;
  colour: Rgb;
}
const BODY: Look = { part: 'body', colour: [1, 1, 1] };
const GLASS: Look = { part: 'glass', colour: [0.055, 0.055, 0.055] };
const TYRE: Look = { part: 'tyre', colour: [0.09, 0.09, 0.1] };
const DISC: Look = { part: 'rim', colour: [0.6, 0.61, 0.63] };
const BUMPER: Look = { part: 'trim', colour: [0.12, 0.12, 0.13] };
const WELL: Look = { part: 'trim', colour: [0.04, 0.04, 0.04] };
const HEADLAMP: Look = { part: 'frontLamp', colour: [0.86, 0.9, 0.92] };
const TAILLAMP: Look = { part: 'rearLamp', colour: [0.72, 0.05, 0.04] };
const PLATE: Look = { part: 'plate', colour: [0.88, 0.88, 0.88] };

const WHEEL_RADIUS_M = 0.33;
const WHEEL_WIDTH_M = 0.22;
const WHEEL_SIDES = 8;
const ARCH_RADIUS_M = 0.4;
const ARCH_STEPS = 4;
const GROUND_CLEARANCE_M = 0.3;
const CABIN_INSET_M = 0.09;

interface CarSpec {
  width: number;
  /** Body outline above the sills, clockwise from the nose-bottom to the tail-bottom (z, y). */
  upper: readonly P2[];
  /** Wheel-arch centre z (front, rear). */
  archZ: readonly [number, number];
  /** Cabin (greenhouse) outline, base-front → roof-front → roof-rear → base-rear. */
  cabin: readonly P2[];
  /** Number-plate / lamp heights and tail z. */
  noseZ: number;
  tailZ: number;
  lampY: number;
  lampHalfX: number;
}

const SPECS: Record<CarKind, CarSpec> = {
  sedan: {
    width: 1.78,
    upper: [
      [-2.05, 0.3],
      [-2.08, 0.64],
      [-1.7, 0.8],
      [-0.75, 0.88],
      [1.6, 0.9],
      [2.08, 0.84],
      [2.1, 0.4],
      [2.05, 0.3],
    ],
    archZ: [-1.3, 1.3],
    cabin: [
      [-0.85, 0.88],
      [-0.3, 1.38],
      [0.75, 1.38],
      [1.35, 0.9],
    ],
    noseZ: -2.08,
    tailZ: 2.1,
    lampY: 0.58,
    lampHalfX: 0.62,
  },
  hatchback: {
    width: 1.74,
    upper: [
      [-1.9, 0.3],
      [-1.93, 0.62],
      [-1.55, 0.78],
      [-0.7, 0.86],
      [1.75, 0.9],
      [1.95, 0.8],
      [1.97, 0.4],
      [1.92, 0.3],
    ],
    archZ: [-1.2, 1.2],
    cabin: [
      [-0.8, 0.86],
      [-0.25, 1.4],
      [1.3, 1.42],
      [1.85, 0.92],
    ],
    noseZ: -1.93,
    tailZ: 1.97,
    lampY: 0.6,
    lampHalfX: 0.58,
  },
  van: {
    width: 1.9,
    upper: [
      [-2.15, 0.32],
      [-2.2, 0.66],
      [-1.95, 0.9],
      [-1.4, 1.0],
      [2.1, 1.02],
      [2.3, 0.96],
      [2.32, 0.42],
      [2.25, 0.32],
    ],
    archZ: [-1.45, 1.45],
    cabin: [
      [-1.4, 1.0],
      [-0.95, 1.78],
      [2.15, 1.82],
      [2.25, 1.02],
    ],
    noseZ: -2.2,
    tailZ: 2.32,
    lampY: 0.68,
    lampHalfX: 0.66,
  },
};

/** Growing flat-shaded triangle soup; each triangle owns its vertices. */
class Soup {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  /** Adds a triangle wound so that its Babylon face normal agrees with `outward`. */
  tri(a: P3, b: P3, c: P3, outward: P3, { part, colour }: Look): void {
    // Babylon face normal: (p1 − p2) × (p3 − p2).
    const ux = a[0] - b[0];
    const uy = a[1] - b[1];
    const uz = a[2] - b[2];
    const vx = c[0] - b[0];
    const vy = c[1] - b[1];
    const vz = c[2] - b[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const flip = nx * outward[0] + ny * outward[1] + nz * outward[2] < 0;
    const order = flip ? [c, b, a] : [a, b, c];
    const base = this.positions.length / 3;
    for (const p of order) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(outward[0], outward[1], outward[2]);
      this.colors.push(...colour, partClassByte(part) / 255);
    }
    this.indices.push(base, base + 1, base + 2);
  }

  quad(a: P3, b: P3, c: P3, d: P3, outward: P3, color: Look): void {
    this.tri(a, b, c, outward, color);
    this.tri(a, c, d, outward, color);
  }
}

function cross2(o: P2, a: P2, b: P2): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function inTriangle(p: P2, a: P2, b: P2, c: P2): boolean {
  return cross2(a, b, p) >= 0 && cross2(b, c, p) >= 0 && cross2(c, a, p) >= 0;
}

/** Ear clipping of a counter-clockwise simple polygon; returns index triples. */
function triangulate(poly: readonly P2[]): [number, number, number][] {
  const rest = poly.map((_, i) => i);
  const out: [number, number, number][] = [];
  let guard = poly.length * poly.length;
  while (rest.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let k = 0; k < rest.length; k++) {
      const ia = rest[(k + rest.length - 1) % rest.length]!;
      const ib = rest[k]!;
      const ic = rest[(k + 1) % rest.length]!;
      const a = poly[ia]!;
      const b = poly[ib]!;
      const c = poly[ic]!;
      if (cross2(a, b, c) <= 1e-9) continue;
      const blocked = rest.some(
        j => j !== ia && j !== ib && j !== ic && inTriangle(poly[j]!, a, b, c),
      );
      if (blocked) continue;
      out.push([ia, ib, ic]);
      rest.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (rest.length === 3) out.push([rest[0]!, rest[1]!, rest[2]!]);
  return out;
}

/**
 * Extrudes a clockwise (z, y) outline (z to the right, y up) across x ∈ [−half, +half].
 * `edgeColor` picks the colour of the wall on edge i from its outward normal; caps use `capColor`.
 */
function extrude(
  soup: Soup,
  outline: readonly P2[],
  halfWidth: number,
  capColor: Look,
  edgeColor: (index: number, ny: number, nz: number) => Look,
): void {
  const last = outline.length - 1;
  const ccw = [...outline].reverse();
  for (const [i, j, k] of triangulate(ccw)) {
    for (const side of [-1, 1]) {
      const at = (n: number): P3 => {
        const point = outline[last - n]!;
        return [side * halfWidth, point[1], point[0]];
      };
      soup.tri(at(i), at(j), at(k), [side, 0, 0], capColor);
    }
  }
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    const dz = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dz, dy) || 1;
    // Clockwise outline: the outside is on the left of the walking direction.
    const nz = -dy / len;
    const ny = dz / len;
    soup.quad(
      [-halfWidth, a[1], a[0]],
      [halfWidth, a[1], a[0]],
      [halfWidth, b[1], b[0]],
      [-halfWidth, b[1], b[0]],
      [0, ny, nz],
      edgeColor(i, ny, nz),
    );
  }
}

/** Upper outline plus the underside with two arch cut-outs, clockwise, tail → nose below. */
function bodyOutline(spec: CarSpec): P2[] {
  const outline: P2[] = [...spec.upper];
  for (const z of [spec.archZ[1], spec.archZ[0]]) {
    for (let s = 0; s <= ARCH_STEPS; s++) {
      // Angle 0 is the +z end of the arch, π the −z end.
      const angle = (s / ARCH_STEPS) * Math.PI;
      outline.push([
        z + Math.cos(angle) * ARCH_RADIUS_M,
        GROUND_CLEARANCE_M + Math.sin(angle) * ARCH_RADIUS_M,
      ]);
    }
  }
  return outline;
}

function addWheel(soup: Soup, x: number, z: number, outward: number): void {
  const y = WHEEL_RADIUS_M;
  const x0 = x - WHEEL_WIDTH_M / 2;
  const x1 = x + WHEEL_WIDTH_M / 2;
  const ring = (angle: number): [number, number] => [
    y + Math.sin(angle) * WHEEL_RADIUS_M,
    z + Math.cos(angle) * WHEEL_RADIUS_M,
  ];
  const outer = outward > 0 ? x1 : x0;
  const hub: P3 = [outer, y, z];
  for (let i = 0; i < WHEEL_SIDES; i++) {
    const [ya, za] = ring((i / WHEEL_SIDES) * Math.PI * 2);
    const [yb, zb] = ring(((i + 1) / WHEEL_SIDES) * Math.PI * 2);
    const mid = ((i + 0.5) / WHEEL_SIDES) * Math.PI * 2;
    soup.quad(
      [x0, ya, za],
      [x1, ya, za],
      [x1, yb, zb],
      [x0, yb, zb],
      [0, Math.sin(mid), Math.cos(mid)],
      TYRE,
    );
    soup.tri([outer, ya, za], [outer, yb, zb], hub, [outward, 0, 0], DISC);
  }
}

export interface CarGeometry {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

/** Builds the vertex data of one car kind. */
export function buildCarGeometry(kind: CarKind): CarGeometry {
  const spec = SPECS[kind];
  const soup = new Soup();
  const half = spec.width / 2;

  const body = bodyOutline(spec);
  const upperCount = spec.upper.length;
  extrude(soup, body, half, BODY, (index, ny, nz) => {
    if (index >= upperCount - 1) return WELL; // sill and arch tunnels
    if (index === 0 && nz < -0.9) return BUMPER;
    if (index >= upperCount - 3 && nz > 0.9) return BUMPER;
    if (ny < -0.2) return WELL;
    return BODY;
  });

  const cabinHalf = half - CABIN_INSET_M;
  extrude(soup, spec.cabin, cabinHalf, GLASS, (_index, ny, nz) =>
    ny > 0.95 && Math.abs(nz) < 0.2 ? BODY : GLASS,
  );

  for (const side of [-1, 1]) {
    addWheel(soup, side * (half - WHEEL_WIDTH_M / 2 + 0.02), spec.archZ[0], side);
    addWheel(soup, side * (half - WHEEL_WIDTH_M / 2 + 0.02), spec.archZ[1], side);
  }

  const lampH = 0.1;
  const lampW = 0.3;
  const eps = 0.006;
  for (const side of [-1, 1]) {
    const cx = side * spec.lampHalfX;
    soup.quad(
      [cx - lampW / 2, spec.lampY - lampH / 2, spec.noseZ - eps],
      [cx + lampW / 2, spec.lampY - lampH / 2, spec.noseZ - eps],
      [cx + lampW / 2, spec.lampY + lampH / 2, spec.noseZ - eps],
      [cx - lampW / 2, spec.lampY + lampH / 2, spec.noseZ - eps],
      [0, 0, -1],
      HEADLAMP,
    );
    soup.quad(
      [cx - lampW / 2, spec.lampY - lampH / 2, spec.tailZ + eps],
      [cx + lampW / 2, spec.lampY - lampH / 2, spec.tailZ + eps],
      [cx + lampW / 2, spec.lampY + lampH / 2, spec.tailZ + eps],
      [cx - lampW / 2, spec.lampY + lampH / 2, spec.tailZ + eps],
      [0, 0, 1],
      TAILLAMP,
    );
  }
  const plateY = 0.46;
  for (const [z, nz] of [
    [spec.noseZ - eps, -1],
    [spec.tailZ + eps, 1],
  ] as const) {
    soup.quad(
      [-0.26, plateY - 0.06, z],
      [0.26, plateY - 0.06, z],
      [0.26, plateY + 0.06, z],
      [-0.26, plateY + 0.06, z],
      [0, 0, nz],
      PLATE,
    );
  }

  return soup;
}

export function carTriangleCount(kind: CarKind): number {
  return buildCarGeometry(kind).indices.length / 3;
}

/** Wraps a geometry into Babylon vertex data. */
export function carVertexData(kind: CarKind): VertexData {
  const geometry = buildCarGeometry(kind);
  const data = new VertexData();
  data.positions = geometry.positions;
  data.normals = geometry.normals;
  data.colors = geometry.colors;
  data.indices = geometry.indices;
  return data;
}
