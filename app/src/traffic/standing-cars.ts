// Cars without a driver that the other drivers must see: parked cars that were shoved off their
// place and cars the player left. Pure; no allocation.
import type { RoadBody } from './traffic-bodies';
import { POOL_RADIUS_M } from './traffic-pool';

export interface LeftCar {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

const inReach = (eye: { x: number; z: number } | null, x: number, z: number): boolean =>
  !eye || Math.hypot(x - eye.x, z - eye.z) <= POOL_RADIUS_M;

/**
 * Adds the cars around `eye`, where the traffic lives. The table of the drivers is small, so the
 * shoved cars come first, then the left ones from the newest to the oldest.
 */
export function createStandingCars<Left extends LeftCar>(
  sizeOf: (car: Left) => { length: number; width: number },
) {
  const body: RoadBody = { x: 0, z: 0, yaw: 0, length: 0, width: 0 };
  let around: { x: number; z: number } | null = null;
  let take: (body: RoadBody) => void = () => {};
  const addDisplaced = (car: RoadBody): void => {
    if (inReach(around, car.x, car.z)) take(car);
  };
  return (
    eye: { x: number; z: number } | null,
    forEachDisplaced: ((visit: (car: RoadBody) => void) => void) | undefined,
    left: readonly Left[],
    add: (body: RoadBody) => void,
  ): void => {
    around = eye;
    take = add;
    forEachDisplaced?.(addDisplaced);
    for (let i = left.length - 1; i >= 0; i--) {
      const car = left[i]!;
      if (!inReach(eye, car.x, car.z)) continue;
      const { length, width } = sizeOf(car);
      body.x = car.x;
      body.z = car.z;
      body.yaw = car.yaw;
      body.length = length;
      body.width = width;
      add(body);
    }
  };
}
