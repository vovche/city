// Getting up after a knockdown: nobody rises through a car or a fence; people crawl to free ground.
import type { CityCollision } from '../drive/city-collision';
import { hitsPerson, PERSON_RADIUS, type MovingBody } from '../drive/impact-geometry';
import { advanceKnockdown } from './pedestrian-impact';
import { samplePathAt } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';

/** A walker pinned by parked scenery this long crawls out along the sidewalk. */
const CRAWL_AFTER_S = 2;
const CRAWL_SPEED = 0.6;
const CRAWL_SEARCH_STEP_M = 0.5;
const CRAWL_MAX_M = 6;

export interface RecoveryWorld {
  collision: CityCollision;
  groundAt(x: number, z: number): number;
  /** Is this a place where people may walk? */
  isValidAt(x: number, z: number): boolean;
  heightOf(ped: SimPed): number;
}

/** Holds a fallen person down while pinned; true while they must not walk. */
export type StayDown = (ped: SimPed, dt: number, car: MovingBody | null) => boolean;

export function createRecovery(world: RecoveryWorld): StayDown {
  const { collision, groundAt, isValidAt, heightOf } = world;
  const sampleScratch = { x: 0, z: 0, tx: 0, tz: 0 };

  /** True when the car covers any of the ground the fallen body would rise from. */
  const carPins = (ped: SimPed, feet: { x: number; z: number }, car: MovingBody): boolean => {
    const height = heightOf(ped);
    const y = groundAt(feet.x, feet.z);
    const head = {
      x: feet.x + ped.knock!.dirX * height,
      y,
      z: feet.z + ped.knock!.dirZ * height,
    };
    return hitsPerson(car, { x: feet.x, y, z: feet.z }, head, undefined, height);
  };

  const sceneryPins = (ped: SimPed, feet: { x: number; z: number }): boolean => {
    const height = heightOf(ped);
    return [0, 0.5, 1].some(
      part =>
        !collision.isClear(
          feet.x + ped.knock!.dirX * height * part,
          feet.z + ped.knock!.dirZ * height * part,
          PERSON_RADIUS,
        ),
    );
  };

  /** Nearest path position, within reach, with room to get up; null when there is none. */
  const crawlTarget = (ped: SimPed, car: MovingBody | null): number | null => {
    for (let d = CRAWL_SEARCH_STEP_M; d <= CRAWL_MAX_M; d += CRAWL_SEARCH_STEP_M) {
      for (const s of [ped.s - ped.dir * d, ped.s + ped.dir * d]) {
        if (s < 0.2 || s > ped.path.total - 0.2) continue;
        samplePathAt(ped.path, s, sampleScratch);
        if (!isValidAt(sampleScratch.x, sampleScratch.z)) continue;
        if (car && carPins(ped, sampleScratch, car)) continue;
        if (!sceneryPins(ped, sampleScratch)) return s;
      }
    }
    return null;
  };

  return (ped, dt, car) => {
    if (!ped.knock || ped.knock.held) return advanceKnockdown(ped, dt);
    let pinned = car !== null && carPins(ped, ped, car);
    // Parked scenery never leaves on its own, unlike a car with its driver still inside.
    if (sceneryPins(ped, ped)) {
      const target = crawlTarget(ped, car);
      if (target !== null) {
        pinned = true;
        if ((ped.knock.blockedS ?? 0) >= CRAWL_AFTER_S) {
          const reach = CRAWL_SPEED * dt;
          ped.s += Math.max(-reach, Math.min(reach, target - ped.s));
          samplePathAt(ped.path, ped.s, sampleScratch);
          ped.x = sampleScratch.x;
          ped.z = sampleScratch.z;
          ped.y = groundAt(ped.x, ped.z);
        }
      }
    }
    return advanceKnockdown(ped, dt, pinned);
  };
}
