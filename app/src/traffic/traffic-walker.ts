// Pure "is the walker in my way?" look-ahead for traffic. Marches along the car's own future lane
// (bends and the U-turn included), so it needs no straight-ray assumption. No Babylon imports.
import { hitsPerson, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { sampleRoadSmooth } from './traffic-sample';
import type { Road, RoadSample } from './traffic-path';

/** Right lane centre is this far from the OSM way centre line, m. */
export const LANE_OFFSET_M = 2.2;
/** Comfortable braking for a person: 14 m/s stops in ~33 m. */
export const WALKER_BRAKE_MPS2 = 3;
/** The nose rests this far before the walker's centre, m. */
export const WALKER_STOP_GAP_M = 1.5;
/** Look this far beyond the nose, m. */
const WALKER_LOOKAHEAD_M = 40;
const WALKER_RADIUS_M = 0.38;
/** Extra side room on the kerb side; small, so pavement walkers do not stop cars. */
const KERB_MARGIN_M = 0.15;
/** Towards the centre line the whole half lane counts, so someone on the line is respected. */
const CENTRE_REACH_M = LANE_OFFSET_M + 0.1;
/** A road height further than this from the walker's soles is another level (bridge), m. */
const SAME_LEVEL_M = 1.5;
const STEP_M = 0.75;
/** A resting car stays put for a walker this far beyond its nose, m. */
const HOLD_AHEAD_M = WALKER_STOP_GAP_M + 0.5;
/** Halvings of one step when looking for the first contact: under 1 cm at any frame rate. */
const CONTACT_HALVINGS = 8;

export interface LanePose {
  x: number;
  z: number;
  /** Unit heading. */
  hx: number;
  hz: number;
}

/** Writes the lane position and heading for a road state (`turn` swings round the road end). */
export function lanePose(
  road: Road,
  distance: number,
  direction: 1 | -1,
  turn: number,
  sample: RoadSample,
  out: LanePose,
): void {
  sampleRoadSmooth(road, distance, sample);
  // Travel frame: forward F = direction × road tangent, right R = (−Fz, Fx).
  const fx = sample.fx * direction;
  const fz = sample.fz * direction;
  const rx = -fz;
  const rz = fx;
  // θ = 0 is the lane; θ = π is the opposite lane facing back: a half circle round the end.
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  out.x = sample.x + (fx * sin + rx * cos) * LANE_OFFSET_M;
  out.z = sample.z + (fz * sin + rz * cos) * LANE_OFFSET_M;
  out.hx = fx * cos - rx * sin;
  out.hz = fz * cos - rz * sin;
}

export interface WalkerCar {
  distance: number;
  direction: 1 | -1;
  turn: number;
  x: number;
  z: number;
  length: number;
  width: number;
}

export interface WalkerScanner {
  /** Metres the car may still travel before resting in front of the walker (Infinity: clear). */
  room(road: Road, car: WalkerCar, walker: ImpactPoint): number;
}

export function createWalkerScanner(heightAt: (x: number, z: number) => number): WalkerScanner {
  const sample: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  const pose: LanePose = { x: 0, z: 0, hx: 0, hz: 0 };
  return {
    room(road, car, walker) {
      const half = car.length / 2;
      const reach = half + WALKER_LOOKAHEAD_M;
      const nearX = walker.x - car.x;
      const nearZ = walker.z - car.z;
      if (nearX * nearX + nearZ * nearZ > reach * reach) return Number.POSITIVE_INFINITY;
      const kerbReach = car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M;
      let distance = car.distance;
      let direction = car.direction;
      let turn = car.turn;
      for (let s = 0; s <= reach; s += STEP_M) {
        lanePose(road, distance, direction, turn, sample, pose);
        const dx = walker.x - pose.x;
        const dz = walker.z - pose.z;
        const along = dx * pose.hx + dz * pose.hz;
        const side = dz * pose.hx - dx * pose.hz; // positive towards the kerb
        // A walker the nose already passed (beside, behind, inside) never holds the car.
        if (
          Math.abs(along) <= STEP_M &&
          s + along > half &&
          side <= kerbReach &&
          side >= -CENTRE_REACH_M &&
          Math.abs(walker.y - heightAt(pose.x, pose.z)) <= SAME_LEVEL_M
        ) {
          return Math.max(0, s + along - half - WALKER_STOP_GAP_M);
        }
        if (turn > 0) {
          turn += STEP_M / LANE_OFFSET_M;
          if (turn >= Math.PI) {
            turn = 0;
            direction = direction === 1 ? -1 : 1;
          }
        } else {
          distance += direction * STEP_M;
          if (distance <= 0 || distance >= road.length) {
            distance = distance <= 0 ? 0 : road.length;
            turn = Number.EPSILON;
          }
        }
      }
      return Number.POSITIVE_INFINITY;
    },
  };
}

export interface BumperCar {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
}

/** True while the walker is under the car or just in front of its bumper. */
export function inBumperZone(car: BumperCar, walker: ImpactPoint): boolean {
  const dx = walker.x - car.x;
  const dz = walker.z - car.z;
  // Nose points at −z locally, as in the drive yaw.
  const fx = -Math.sin(car.yaw);
  const fz = -Math.cos(car.yaw);
  const along = dx * fx + dz * fz;
  const side = dz * fx - dx * fz;
  return (
    along >= -car.length / 2 - WALKER_RADIUS_M &&
    along <= car.length / 2 + HOLD_AHEAD_M &&
    Math.abs(side) <= car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M &&
    Math.abs(walker.y - car.y) <= SAME_LEVEL_M
  );
}

/**
 * Smallest share of a step at which the sweep touches the walker, or null if it never does.
 * `poseAt` writes the end of the partial step into `body.to`.
 */
export function contactShare(
  body: MovingBody,
  walker: ImpactPoint,
  poseAt: (share: number) => void,
): number | null {
  if (!hitsPerson(body, walker)) return null;
  let low = 0;
  let high = 1;
  for (let i = 0; i < CONTACT_HALVINGS; i++) {
    const middle = (low + high) / 2;
    poseAt(middle);
    if (hitsPerson(body, walker)) high = middle;
    else low = middle;
  }
  return high;
}
