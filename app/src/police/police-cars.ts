// The police cars that chase the player.
import type { Scene } from '@babylonjs/core/scene';
import type { CarFleet } from '../drive/car-fleet';
import type { CarModelSpec } from '../traffic/car-catalog';
import { createPoliceCar, type PoliceCar } from './police-car-mesh';
import { createTrail, driveWay, roadFrom, type Chaser, type TrailPoint } from './pursuit';
import type { Line } from './smooth-way';

/** Full speed by stars, m/s. */
const TOP_MPS = [0, 0, 14, 17, 21, 24] as const;
/** Left this far behind, a car starts again nearer, m. */
const LOST_M = 180;
/** A way by road is looked for again after this long, s. */
const WAY_S = 3;

export interface PoliceCarPorts {
  fleet(): CarFleet | null;
  models(): readonly CarModelSpec[];
  heightAt(x: number, z: number): number;
  wet(x: number, z: number): boolean;
  way(from: TrailPoint, to: TrailPoint): TrailPoint[] | null;
}

export interface PoliceCars {
  /** `driving`: the player is in a car; `at` where they are, null when nobody can be followed. */
  update(
    dt: number,
    at: TrailPoint | null,
    driving: boolean,
    count: number,
    stars: number,
    /** The player is on the water: cars drive by road to the bank and wait there. */
    shore?: TrailPoint | null,
  ): void;
  positions(): readonly Car[];
  clear(): void;
  dispose(): void;
}

type Car = Chaser &
  PoliceCar & {
    /** Off the trail since the player took to the water: goes by road from now on. */
    road?: { line: Line | null; untilS: number };
  };

export function createPoliceCars(scene: Scene, ports: PoliceCarPorts): PoliceCars {
  const trail = createTrail();
  const cars: Car[] = [];
  let timeS = 0;

  const build = (place: number): Car | null => {
    const fleet = ports.fleet();
    const start = trail.start(place);
    const car = fleet && start && createPoliceCar(scene, fleet, ports.models());
    return car ? { ...start!, ...car } : null;
  };

  const remove = (car: Car): void => car.dispose();
  const clear = (): void => {
    for (const car of cars.splice(0)) remove(car);
  };

  return {
    update(dt, at, driving, count, stars, shore = null) {
      timeS += dt;
      if (at && driving && !shore) trail.add(at.x, at.z);
      while (cars.length > count) remove(cars.pop()!);
      for (let i = cars.length - 1; i >= 0; i--)
        if (at && Math.hypot(cars[i]!.x - at.x, cars[i]!.z - at.z) > LOST_M)
          remove(cars.splice(i, 1)[0]!);
      if (at && (driving || shore) && cars.length < count) {
        const car = build(cars.length);
        if (car) cars.push(car);
      }
      for (const car of cars) {
        const goal = shore ?? (car.road ? at : null);
        if (goal) {
          if (!car.road || timeS > car.road.untilS)
            car.road = { line: roadFrom(car, ports.way(car, goal) ?? []), untilS: timeS + WAY_S };
          driveWay(car, car.road.line, TOP_MPS[stars] ?? 0, dt, ports.wet);
        } else if (at) trail.drive(car, at, TOP_MPS[stars] ?? 0, dt);
        const y = ports.heightAt(car.x, car.z);
        ports.fleet()?.setPose(car.mesh, car.x, y, car.z, car.yaw);
        car.flash(timeS);
      }
    },
    positions: () => cars,
    clear() {
      clear();
      trail.clear();
    },
    dispose: clear,
  };
}
