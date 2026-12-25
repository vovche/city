// Hero cars for the player-drivable fleet: one mesh of the shared car shader per car (the geometry
// comes from hero-geometry.ts), so the whole car is one draw call.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_DIMENSIONS, type CarKind } from '../../traffic/car-model';
import { plainCarMaterial } from '../../traffic/car-paint-plugin';
import { WHEEL_ATTRIBUTE } from '../../traffic/car-parts';
import { carRenderer } from '../../traffic/car-renderer';
import { createCarBodies, type CarBodies } from '../car-bodies';
import type { DriveMotion } from '../drive';
import { CYBERTRUCK_MODEL } from '../water-rules';
import {
  CYBERTRUCK_AXLES,
  CYBERTRUCK_SIZE,
  CYBERTRUCK_WHEEL,
  cybertruckGeometry,
} from './cybertruck-geometry';
import { heroGeometry, type HeroGeometry } from './hero-geometry';
import { HERO_SPECS, type HeroSpec } from './hero-spec';

const MAX_STEER_RAD = 0.5;

/** Front wheels of the driven car, rad, + = left: with the steering, in a drift along the travel. */
export function frontWheelAngle({ steer, slide, slipAngle }: DriveMotion): number {
  const angle = -steer * MAX_STEER_RAD * (1 - slide) - slipAngle * slide;
  return Math.min(Math.max(angle, -MAX_STEER_RAD), MAX_STEER_RAD);
}

/** Name of a hero body for the renderer of the cars. */
export const heroModel = (kind: CarKind): string => `hero/${kind}`;

function heroMesh(scene: Scene, name: string, geometry: () => HeroGeometry): Mesh {
  const mesh = new Mesh(name, scene);
  if (carRenderer(scene).hollowBodies) return mesh;
  const { positions, normals, colours, wheels, indices } = geometry();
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
  createCybertruck(): Mesh;
}

/** `bodies`: shared with other cars of the same owner; `dispose` takes them all. */
export function createHeroCars(scene: Scene, bodies = createCarBodies(scene)): HeroCars {
  return {
    create(kind, paint) {
      const mesh = heroMesh(scene, `hero-car/${kind}-${paint}`, () => heroGeometry(kind));
      const spec = HERO_SPECS[kind];
      const { wheelRadius } = spec;
      bodies.adopt(
        mesh,
        { kind, ...CAR_DIMENSIONS[kind], wheelRadius, wheelbase: wheelbaseOf(spec) },
        paint,
        heroModel(kind),
      );
      return mesh;
    },
    createCybertruck() {
      const mesh = heroMesh(scene, 'hero-car/cybertruck', cybertruckGeometry);
      const [front, rear] = CYBERTRUCK_AXLES;
      bodies.adopt(
        mesh,
        {
          kind: 'van',
          ...CYBERTRUCK_SIZE,
          wheelRadius: CYBERTRUCK_WHEEL.radius,
          wheelbase: rear - front,
        },
        0,
        CYBERTRUCK_MODEL,
      );
      return mesh;
    },
    setPose: bodies.setPose,
    dispose: bodies.dispose,
  };
}
