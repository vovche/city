// Geometry of a hero car: a sculpted body and four alloy wheels in one list of triangles, built once
// per body kind. Pure, so a worker can make it too.
import type { CarKind } from '../../traffic/car-model';
import { partClassByte, WHEEL_KIND } from '../../traffic/car-parts';
import { HeroBuilder } from './hero-builder';
import { buildShell } from './hero-body';
import { addHeroDetails } from './hero-details';
import { HERO_LOOKS } from './hero-look';
import type { Slot } from './hero-slots';
import { HERO_SPECS } from './hero-spec';
import { createHeroSurface } from './hero-surface';
import { addCaliper, buildWheel } from './hero-wheel';

export interface HeroGeometry {
  positions: number[];
  normals: number[];
  colours: number[];
  wheels: number[];
  indices: number[];
}

const geometryCache = new Map<CarKind, HeroGeometry>();

/** Appends the slot groups; a wheel keeps its axle, `side` −1 turns it to the left of the car. */
export function append(
  out: HeroGeometry,
  builder: HeroBuilder,
  axle: readonly [x: number, y: number, z: number],
  kind: number,
  side: 1 | -1,
): void {
  builder.groups.forEach((group, slot) => {
    const { part, colour } = HERO_LOOKS[slot as Slot];
    const base = out.positions.length / 3;
    const rgba = [...colour.map(v => Math.round(v * 255)), partClassByte(part)];
    for (let i = 0; i < group.positions.length; i += 3) {
      const [x, y, z] = group.positions.slice(i, i + 3) as [number, number, number];
      const [nx, ny, nz] = group.normals.slice(i, i + 3) as [number, number, number];
      out.positions.push(x * side + axle[0], y + axle[1], z * side + axle[2]);
      out.normals.push(nx * side, ny, nz * side);
      out.colours.push(...rgba);
      out.wheels.push(...axle, kind);
    }
    for (const index of group.indices) out.indices.push(index + base);
  });
}

/** Pure geometry of one hero body kind (cached). */
export function heroGeometry(kind: CarKind): HeroGeometry {
  const cached = geometryCache.get(kind);
  if (cached) return cached;
  const spec = HERO_SPECS[kind];
  const surface = createHeroSurface(spec);
  const body = new HeroBuilder();
  buildShell(body, surface);
  addHeroDetails(body, surface);
  const size = { radius: spec.wheelRadius, width: spec.tyreWidth };
  const wheel = buildWheel(size);
  const out: HeroGeometry = { positions: [], normals: [], colours: [], wheels: [], indices: [] };
  append(out, body, [0, 0, 0], WHEEL_KIND.none, 1);
  spec.archZ.forEach((z, axle) => {
    for (const side of [1, -1] as const) {
      const centre = [side * spec.trackHalf, spec.wheelRadius, z] as const;
      const caliper = new HeroBuilder();
      addCaliper(caliper, size, [...centre], side);
      append(out, caliper, [0, 0, 0], WHEEL_KIND.none, 1);
      append(out, wheel, centre, axle === 0 ? WHEEL_KIND.front : WHEEL_KIND.rear, side);
    }
  });
  geometryCache.set(kind, out);
  return out;
}
