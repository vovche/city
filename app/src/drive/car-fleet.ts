// Drivable and left-parked cars of the Okhtyrka session: the free player's hero car keeps the
// sculpted procedural body, every other car (taken from a parked row or traffic) is a licensed
// GLB model from public/assets/cars; plus the session's parked cars and their footprint queries.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { carDimensions, type CarKind } from '../traffic/car-model';
import type { CarLibrary } from '../traffic/car-library';
import { createCarBodies, type CarDamage } from './car-bodies';
import { createHeroCars } from './hero/hero-car';
import { placeBoardedBus, swingBoardedBus } from '../render/boarded-bus';
import { CYBERTRUCK_MODEL } from './water-rules';

/** A car parked by the player (the one they left) or taken from the package/traffic and left. */
export interface FleetCar {
  id: number;
  kind: CarKind;
  paint: number;
  /** Licensed model id for non-hero cars; absent on the hero car. */
  model?: string;
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface FleetHit {
  car: FleetCar;
  dist: number;
}

export interface CarFleet {
  /**
   * Creates a visible car mesh for one body kind and paint slot. Without `model` this is the
   * player's procedural hero car (free ride); with `model` it is the licensed GLB from the library.
   */
  createMesh(kind: CarKind, paint: number, model?: string): Mesh;
  /** Registers a parked runtime car (the mesh may be the one just driven). */
  park(car: Omit<FleetCar, 'id'>): FleetCar;
  /** Removes and returns a parked runtime car; its mesh is kept for driving. */
  remove(id: number): FleetCar | null;
  /** Nearest runtime parked car whose footprint is within maxDist of (x, z). */
  nearest(x: number, z: number, maxDist: number): FleetHit | null;
  list(): readonly FleetCar[];
  /** Dents a car: `amount` 0…1 is its whole damage, (localX, localZ) the last blow in car axes. */
  setDamage(mesh: Mesh, amount: number, localX: number, localZ: number): void;
  /** The damage a car has already; null for a mesh without a body. */
  getDamage(mesh: Mesh): CarDamage | null;
  /** Angle in radians. Negative opens a patrol car's right rear door, positive the driver's. */
  setDoor(mesh: Mesh, angle: number): void;
  /** Applies pose to a car mesh (y is the model's ground contact). */
  /** `wheels`: angle of the front wheels, rad, + = left; without it they follow the path. */
  setPose(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    yaw: number,
    wheels?: number,
    elapsedS?: number,
  ): void;
  dispose(): void;
}

/** For a model whose manifest names no wheels. */
const DEFAULT_WHEELS = { front: { radius: 0.31, z: -1.25 }, rear: { z: 1.25 } };

export interface CarFleetOptions {
  /** Resolves the loaded licensed car library (null until ready or when unavailable). */
  library?: () => CarLibrary | null;
}

/** Distance from (x, z) to a car footprint (0 inside), m. */
export function carFootprintDistance(
  x: number,
  z: number,
  pose: { x: number; z: number; yaw: number },
  kind: CarKind,
  model?: string,
): number {
  const size = carDimensions(kind, model);
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  const dx = x - pose.x;
  const dz = z - pose.z;
  // Nose at −z locally: forward = (−sin, −cos), right = (cos, −sin).
  const along = dx * -sin + dz * -cos;
  const across = dx * cos + dz * -sin;
  const du = Math.max(Math.abs(along) - size.length / 2, 0);
  const dv = Math.max(Math.abs(across) - size.width / 2, 0);
  return Math.hypot(du, dv);
}

export function createCarFleet(scene: Scene, options: CarFleetOptions = {}): CarFleet {
  const bodies = createCarBodies(scene);
  const heroes = createHeroCars(scene, bodies);
  const cars: FleetCar[] = [];
  let nextId = 1;
  const { setDamage, getDamage, setLights } = bodies;

  const setPose: CarFleet['setPose'] = (mesh, x, y, z, yaw, wheels, elapsedS) => {
    if (!placeBoardedBus(mesh, x, y, z, yaw, wheels))
      bodies.setPose(mesh, x, y, z, yaw, wheels, elapsedS);
  };

  return {
    createMesh(kind, paint, model) {
      if (model === CYBERTRUCK_MODEL) return heroes.createCybertruck();
      if (model) {
        const library = options.library?.() ?? null;
        const created = library?.createMesh(model, `fleet/${model}-${paint}`, 0, true) ?? null;
        const spec = library?.spec(model) ?? null;
        if (created && spec) {
          const { front, rear } = spec.wheels ?? DEFAULT_WHEELS;
          const wheels = { wheelRadius: front.radius, wheelbase: rear.z - front.z };
          bodies.adopt(created, { ...spec, ...wheels }, paint, model);
          return created;
        }
        // Never fall back to a box body for a licensed choice; an empty mesh stays invisible.
        return new Mesh(`fleet/missing-${model}-${paint}`, scene);
      }
      return heroes.create(kind, paint);
    },
    park(input) {
      const car: FleetCar = { ...input, id: nextId++ };
      cars.push(car);
      setPose(car.mesh, car.x, car.y, car.z, car.yaw, 0);
      setLights(car.mesh, false);
      return car;
    },
    remove(id) {
      const index = cars.findIndex(car => car.id === id);
      if (index < 0) return null;
      const [car] = cars.splice(index, 1);
      if (car) setLights(car.mesh, true);
      return car ?? null;
    },
    nearest(x, z, maxDist) {
      let best: FleetHit | null = null;
      let bestDistance = maxDist;
      for (const car of cars) {
        const dist = carFootprintDistance(x, z, car, car.kind, car.model);
        if (dist > bestDistance) continue;
        bestDistance = dist;
        best = { car, dist };
      }
      return best;
    },
    list: () => cars,
    setPose,
    setDamage,
    getDamage,
    setDoor(mesh, angle) {
      bodies.setDoor(mesh, angle);
      swingBoardedBus(mesh, angle);
    },
    dispose() {
      cars.length = 0;
      bodies.dispose();
    },
  };
}
