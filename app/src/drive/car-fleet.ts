// Drivable and left-parked cars of the Okhtyrka session: the free player's hero car keeps the
// sculpted procedural body, every other car (taken from a parked row or traffic) is a licensed
// GLB model from public/assets/cars; plus the session's parked cars and their footprint queries.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_DIMENSIONS, type CarKind } from '../traffic/car-model';
import type { CarLibrary } from '../traffic/car-library';
import { createHeroCars } from './hero/hero-car';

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
  /** Applies pose to a car mesh (y is the model's ground contact). */
  /** `wheels`: angle of the front wheels, rad, + = left; without it they follow the path. */
  setPose(mesh: Mesh, x: number, y: number, z: number, yaw: number, wheels?: number): void;
  dispose(): void;
}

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
): number {
  const size = CAR_DIMENSIONS[kind];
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
  const heroes = createHeroCars(scene);
  const cars: FleetCar[] = [];
  /** Meshes built by the licensed library (disposed by the fleet, materials by the library). */
  const licensed = new Set<Mesh>();
  let nextId = 1;
  const setPose = heroes.setPose;

  return {
    createMesh(kind, paint, model) {
      if (model) {
        const created = options.library?.()?.createMesh(model, `fleet/${model}-${paint}`) ?? null;
        if (created) {
          licensed.add(created);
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
      setPose(car.mesh, car.x, car.y, car.z, car.yaw);
      return car;
    },
    remove(id) {
      const index = cars.findIndex(car => car.id === id);
      if (index < 0) return null;
      const [car] = cars.splice(index, 1);
      return car ?? null;
    },
    nearest(x, z, maxDist) {
      let best: FleetHit | null = null;
      let bestDistance = maxDist;
      for (const car of cars) {
        const dist = carFootprintDistance(x, z, car, car.kind);
        if (dist > bestDistance) continue;
        bestDistance = dist;
        best = { car, dist };
      }
      return best;
    },
    list: () => cars,
    setPose,
    dispose() {
      for (const car of cars) car.mesh.dispose(false, false);
      for (const mesh of licensed) mesh.dispose(false, false);
      licensed.clear();
      cars.length = 0;
      heroes.dispose();
    },
  };
}
