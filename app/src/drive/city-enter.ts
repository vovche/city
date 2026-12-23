// Picks the car the on-foot hero would board: any runtime car left by the player, a package
// parked car or a live traffic car within reach, nearest footprint first.
import { boxDistance, type CityCollision, type ParkedCarInfo } from './city-collision';
import type { CarFleet } from './car-fleet';
import type { Traffic, TrafficCarInfo } from '../traffic/traffic';
import type { CarKind } from '../traffic/car-model';

/** How close the hero must be to a car footprint to board it, m. */
export const ENTER_DISTANCE_M = 3;

export type EnterCandidate =
  | {
      source: 'runtime';
      id: number;
      dist: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      kind: CarKind;
      paint: number;
      model?: string;
    }
  | {
      source: 'parked';
      index: number;
      dist: number;
      x: number;
      z: number;
      yaw: number;
      kind: CarKind;
      info: ParkedCarInfo;
    }
  | {
      source: 'traffic';
      index: number;
      dist: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      kind: CarKind;
      paint: number;
      model?: string;
      info: TrafficCarInfo;
    };

export function nearestEnterCandidate(input: {
  collision: CityCollision;
  fleet: CarFleet;
  traffic: Traffic | null;
  x: number;
  z: number;
  maxDist?: number;
}): EnterCandidate | null {
  const maxDist = input.maxDist ?? ENTER_DISTANCE_M;
  let best: EnterCandidate | null = null;
  const runtime = input.fleet.nearest(input.x, input.z, maxDist);
  if (runtime) {
    best = {
      source: 'runtime',
      id: runtime.car.id,
      dist: runtime.dist,
      x: runtime.car.x,
      y: runtime.car.y,
      z: runtime.car.z,
      yaw: runtime.car.yaw,
      kind: runtime.car.kind,
      paint: runtime.car.paint,
      ...(runtime.car.model ? { model: runtime.car.model } : {}),
    };
  }
  const parked = input.collision.nearestParkedCar(input.x, input.z, maxDist);
  if (parked) {
    const dist = boxDistance(parked.box, input.x, input.z);
    if (!best || dist < best.dist) {
      best = {
        source: 'parked',
        index: parked.index,
        dist,
        x: parked.x,
        z: parked.z,
        yaw: parked.yaw,
        kind: parked.kind,
        info: parked,
      };
    }
  }
  const traffic = input.traffic?.nearest(input.x, input.z, maxDist) ?? null;
  if (traffic && traffic.dist <= maxDist && (!best || traffic.dist < best.dist)) {
    best = {
      source: 'traffic',
      index: traffic.index,
      dist: traffic.dist,
      x: traffic.x,
      y: traffic.y,
      z: traffic.z,
      yaw: traffic.yaw,
      kind: traffic.kind,
      paint: traffic.paint,
      model: traffic.model,
      info: traffic,
    };
  }
  return best;
}
