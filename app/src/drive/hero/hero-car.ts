// Hero cars for the player-drivable fleet: a sculpted body and four alloy wheels in one mesh of the
// shared car shader, so the whole car is one draw call. Geometry is built once per body kind.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_DIMENSIONS, type CarKind } from '../../traffic/car-model';
import { plainCarMaterial } from '../../traffic/car-paint-plugin';
import { partClassByte, WHEEL_ATTRIBUTE, WHEEL_KIND } from '../../traffic/car-parts';
import { createCarBodies, type CarBodies } from '../car-bodies';
import type { DriveMotion } from '../drive';
import { HeroBuilder } from './hero-builder';
import { buildShell } from './hero-body';
import { addHeroDetails } from './hero-details';
import { HERO_LOOKS } from './hero-look';
import type { Slot } from './hero-slots';
import { HERO_SPECS, type HeroSpec } from './hero-spec';
import { createHeroSurface } from './hero-surface';
import { addCaliper, buildWheel } from './hero-wheel';

const MAX_STEER_RAD = 0.5;

/** Front wheels of the driven car, rad, + = left: with the steering, in a drift along the travel. */
export function frontWheelAngle({ steer, slide, slipAngle }: DriveMotion): number {
  const angle = -steer * MAX_STEER_RAD * (1 - slide) - slipAngle * slide;
  return Math.min(Math.max(angle, -MAX_STEER_RAD), MAX_STEER_RAD);
}

interface HeroGeometry {
  positions: number[];
  normals: number[];
  colours: number[];
  wheels: number[];
  indices: number[];
}

const geometryCache = new Map<CarKind, HeroGeometry>();

/** Appends the slot groups; a wheel keeps its axle, `side` −1 turns it to the left of the car. */
function append(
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

function heroMesh(scene: Scene, kind: CarKind, paint: number): Mesh {
  const { positions, normals, colours, wheels, indices } = heroGeometry(kind);
  const mesh = new Mesh(`hero-car/${kind}-${paint}`, scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.applyToMesh(mesh);
  const engine = scene.getEngine();
  mesh.setVerticesBuffer(
    new VertexBuffer(engine, new Uint8Array(colours), VertexBuffer.ColorKind, {
      size: 4,
      type: VertexBuffer.UNSIGNED_BYTE,
      normalized: true,
    }),
  );
  mesh.setVerticesBuffer(new VertexBuffer(engine, wheels, WHEEL_ATTRIBUTE, { size: 4 }));
  mesh.material = plainCarMaterial(scene);
  mesh.isPickable = false;
  return mesh;
}

const wheelbaseOf = ({ archZ }: HeroSpec): number => archZ[1] - archZ[0];

export interface HeroCars extends Pick<CarBodies, 'setPose' | 'dispose'> {
  create(kind: CarKind, paint: number): Mesh;
}

/** `bodies`: shared with other cars of the same owner; `dispose` takes them all. */
export function createHeroCars(scene: Scene, bodies = createCarBodies(scene)): HeroCars {
  return {
    create(kind, paint) {
      const mesh = heroMesh(scene, kind, paint);
      const spec = HERO_SPECS[kind];
      const { wheelRadius } = spec;
      bodies.adopt(
        mesh,
        { kind, ...CAR_DIMENSIONS[kind], wheelRadius, wheelbase: wheelbaseOf(spec) },
        paint,
      );
      return mesh;
    },
    setPose: bodies.setPose,
    dispose: bodies.dispose,
  };
}
