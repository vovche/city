// The angular steel pickup: flat facets only, in the vertex format of the hero cars. Pure, so the
// car worker can make it. Nose at −z, y = 0 on the ground. No logos or lettering.
import { partClassByte, WHEEL_KIND, type PartClass } from '../../traffic/car-parts';
import type { V3 } from './hero-builder';
import { append, type HeroGeometry } from './hero-geometry';
import { buildWheel } from './hero-wheel';

export const CYBERTRUCK_SIZE = { length: 4.9, width: 2.0, height: 1.82 } as const;
export const CYBERTRUCK_WHEEL = { radius: 0.44, width: 0.3 } as const;
export const CYBERTRUCK_AXLES = [-1.62, 1.58] as const;
const TRACK_HALF = 0.86;

type Paint = readonly [part: PartClass, r: number, g: number, b: number];
const STEEL: Paint = ['chrome', 0.66, 0.68, 0.7];
const STEEL_TOP: Paint = ['chrome', 0.56, 0.58, 0.6];
const GLASS: Paint = ['gloss', 0.04, 0.06, 0.08];
const BLACK: Paint = ['trim', 0.06, 0.06, 0.065];
const HEADLIGHT: Paint = ['frontLamp', 0.95, 0.97, 1];
const TAILLIGHT: Paint = ['rearLamp', 0.8, 0.05, 0.04];

/** Side view: the roof is one triangle from the nose over the apex to the tail. */
const NOSE = { z: -2.45, y: 1.04 };
const COWL_Z = -1.45;
const APEX = { z: -0.3, y: 1.82 };
const ROOF_END_Z = 0.85;
const TAIL = { z: 2.45, y: 1.24 };
const FLOOR_Y = 0.42;
const HALF = 1.0;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const topY = (z: number): number =>
  z <= APEX.z
    ? mix(NOSE.y, APEX.y, (z - NOSE.z) / (APEX.z - NOSE.z))
    : mix(APEX.y, TAIL.y, (z - APEX.z) / (TAIL.z - APEX.z));
const beltY = (z: number): number => mix(NOSE.y, TAIL.y, (z - NOSE.z) / (TAIL.z - NOSE.z));
const topHalf = (z: number): number => HALF - Math.max(0, topY(z) - beltY(z)) * 0.42;

function body(out: HeroGeometry): void {
  const face = (paint: Paint, ...corners: V3[]): void => {
    const [a, b, c] = corners as [V3, V3, V3];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    const [part, r, g, bl] = paint;
    const base = out.positions.length / 3;
    for (const corner of corners) {
      out.positions.push(...corner);
      out.normals.push(n[0]! / length, n[1]! / length, n[2]! / length);
      out.colours.push(
        Math.round(r * 255),
        Math.round(g * 255),
        Math.round(bl * 255),
        partClassByte(part),
      );
      out.wheels.push(0, 0, 0, WHEEL_KIND.none);
    }
    // Clockwise from outside is the front; the corners come counter-clockwise.
    for (let i = 2; i < corners.length; i++) out.indices.push(base, base + i, base + i - 1);
  };
  /** A quad on both sides of the car; corners are given for the left side (−x). */
  const sides = (paint: Paint, ...corners: V3[]): void => {
    face(paint, ...corners);
    face(paint, ...corners.map(([x, y, z]): V3 => [-x, y, z]).reverse());
  };
  const low = (z: number): V3 => [-HALF * 0.94, FLOOR_Y, z];
  const belt = (z: number): V3 => [-HALF, beltY(z), z];
  const top = (z: number): V3 => [-topHalf(z), topY(z), z];
  const mirror = ([x, y, z]: V3): V3 => [-x, y, z];

  const stations = [NOSE.z, COWL_Z, APEX.z, ROOF_END_Z, TAIL.z];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1]!;
    const b = stations[i]!;
    sides(STEEL, low(a), low(b), belt(b), belt(a));
    if (i === 1 || i === 4) {
      sides(STEEL, belt(a), belt(b), top(b), top(a));
    } else sides(GLASS, belt(a), belt(b), top(b), top(a));
    // Hood, windshield, glass roof, steel bed cover.
    const roof = i === 2 || i === 3 ? GLASS : STEEL_TOP;
    face(roof, top(a), top(b), mirror(top(b)), mirror(top(a)));
    face(BLACK, low(b), low(a), mirror(low(a)), mirror(low(b)));
  }
  // Nose: black bumper, steel band and the light bar across the whole front.
  const front = (y: number, side: number): V3 => [side * HALF * 0.95, y, NOSE.z - 0.02];
  face(BLACK, front(FLOOR_Y, -1), front(0.7, -1), front(0.7, 1), front(FLOOR_Y, 1));
  face(STEEL, front(0.7, -1), front(0.95, -1), front(0.95, 1), front(0.7, 1));
  face(HEADLIGHT, front(0.95, -1), front(NOSE.y, -1), front(NOSE.y, 1), front(0.95, 1));
  // Tail: the same with a red bar.
  const back = (y: number, side: number): V3 => [side * HALF * 0.98, y, TAIL.z + 0.01];
  face(BLACK, back(FLOOR_Y, 1), back(0.68, 1), back(0.68, -1), back(FLOOR_Y, -1));
  face(STEEL, back(0.68, 1), back(1.12, 1), back(1.12, -1), back(0.68, -1));
  face(TAILLIGHT, back(1.12, 1), back(TAIL.y, 1), back(TAIL.y, -1), back(1.12, -1));
  // Faceted black arches round the wheels, a little proud of the sides, and the door gaps.
  const x = -HALF - 0.025;
  for (const axle of CYBERTRUCK_AXLES) {
    const r = CYBERTRUCK_WHEEL.radius + 0.06;
    const outer = (dz: number, y: number): V3 => [x, y, axle + dz];
    const inner: V3[] = [outer(-r, FLOOR_Y), outer(-r * 0.6, 0.94), outer(r * 0.6, 0.94)];
    inner.push(outer(r, FLOOR_Y));
    const rim: V3[] = [outer(-r - 0.16, FLOOR_Y), outer(-r * 0.72, 1.06), outer(r * 0.72, 1.06)];
    rim.push(outer(r + 0.16, FLOOR_Y));
    for (let i = 1; i < 4; i++) sides(BLACK, inner[i - 1]!, rim[i - 1]!, rim[i]!, inner[i]!);
    // Dark hollow behind the wheel.
    sides(BLACK, inner[0]!, inner[1]!, inner[2]!, inner[3]!);
  }
  for (const z of [-0.95, 0.12, 0.98]) {
    const gap = (dz: number, y: number): V3 => [-HALF - 0.004, y, z + dz];
    sides(BLACK, gap(0, FLOOR_Y + 0.1), gap(0, beltY(z)), gap(0.018, beltY(z)), gap(0.018, 0.52));
  }
}

let cached: HeroGeometry | null = null;

export function cybertruckGeometry(): HeroGeometry {
  if (cached) return cached;
  const out: HeroGeometry = { positions: [], normals: [], colours: [], wheels: [], indices: [] };
  body(out);
  const wheel = buildWheel(CYBERTRUCK_WHEEL);
  CYBERTRUCK_AXLES.forEach((z, axle) => {
    for (const side of [1, -1] as const) {
      const centre = [side * TRACK_HALF, CYBERTRUCK_WHEEL.radius, z] as const;
      append(out, wheel, centre, axle === 0 ? WHEEL_KIND.front : WHEEL_KIND.rear, side);
    }
  });
  cached = out;
  return out;
}
