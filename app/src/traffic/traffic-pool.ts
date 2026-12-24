// Keeps the streets round the player busy: cars left behind come back ahead, on main streets first,
// out of sight or so far away that nobody sees them appear. Pure; no allocation after creation.
import type { TrafficCar } from './traffic-car';
import type { TrafficGraph } from './traffic-graph';
import { nextRandom, sampleRoad, type RoadSample, type Seeded } from './traffic-roads';
import { BUS_MIN_RANK } from './traffic-pen';

/** Where the player looks from; a zero heading means "in every direction". */
export interface TrafficViewer {
  x: number;
  z: number;
  /** Horizontal view direction, unit length. */
  hx?: number;
  hz?: number;
}

/** A camera looking down more steeply than 30° sees all round itself (cosine of the angle). */
const MIN_HORIZONTAL_VIEW = 0.85;

/**
 * Points the viewer the way the camera looks. `m` is the world matrix of the camera, which in the
 * right-handed scene looks along its local −z; without one it looks in every direction.
 */
export function aimViewer(
  viewer: Required<TrafficViewer>,
  eye: { x: number; z: number },
  m?: ArrayLike<number>,
): void {
  viewer.x = eye.x;
  viewer.z = eye.z;
  viewer.hx = viewer.hz = 0;
  if (!m) return;
  const horizontal = Math.hypot(m[8]!, m[10]!);
  if (horizontal < MIN_HORIZONTAL_VIEW) return;
  viewer.hx = -m[8]! / horizontal;
  viewer.hz = -m[10]! / horizontal;
}

/** Cars are kept alive inside this circle round the camera, m. */
export const POOL_RADIUS_M = 360;
/** Behind the camera a car may be taken away sooner, m. */
const BEHIND_RADIUS_M = 230;
/** A car appears in sight only beyond this distance, where it is a few pixels tall, m. */
export const APPEAR_IN_SIGHT_M = 215;
/** Out of sight it may appear this close, m, but not where it would be taken away again. */
export const APPEAR_UNSEEN_M = 60;
const APPEAR_UNSEEN_MAX_M = BEHIND_RADIUS_M - 20;
/** After a jump of the camera everything is new: only the nearest spot stays free, m. */
const APPEAR_AFTER_JUMP_M = 24;
const JUMP_M = 150;
/** Cosine of half the angle that counts as seen; wider than any camera, for quick turns. */
const SIGHT_COS = 0.4;
/** Whatever stands this close is seen in the mirror and heard, m. */
const ALWAYS_SEEN_M = 40;
/** Distance between two possible places of a new car, m. */
const SPOT_STEP_M = 30;
/** Free street wanted round a new car, m. */
const SPOT_CLEAR_M = 20;
const MAX_SPOTS_NEAR = 2048;
/** The list of places near the player is made again after this much travel, m. */
const REFRESH_M = 40;
const SPOT_TRIES = 6;
/** New cars per update: each one reads some 70 surface heights. */
const PLACE_PER_UPDATE = 1;
const PLACE_AFTER_JUMP = 12;
/** Most new cars come towards the player. */
const TOWARDS_SHARE = 0.65;
/** A wreck out of sight is cleared after this long, s. */
export const WRECK_UNSEEN_S = 12;
/** A driver stuck this long is taken away as soon as nobody looks, s. */
const STUCK_S = 20;
/** The place of a car the player drove off in is filled again after this long, s. */
const ABSENT_S = 15;
const SEED = 0x2b4c7f1d;

export function seesPoint(viewer: TrafficViewer, x: number, z: number): boolean {
  const dx = x - viewer.x;
  const dz = z - viewer.z;
  const distance = Math.hypot(dx, dz);
  const { hx = 0, hz = 0 } = viewer;
  if (distance < ALWAYS_SEEN_M || (hx === 0 && hz === 0)) return true;
  return dx * hx + dz * hz > distance * SIGHT_COS;
}

export interface TrafficPool {
  /** Moves cars that are no longer needed to streets round the viewer. */
  update(viewer: TrafficViewer, limit: number, dt: number): void;
}

export function createTrafficPool(
  graph: TrafficGraph,
  cars: readonly TrafficCar[],
  place: (index: number, edge: number, distance: number, direction: 1 | -1) => void,
): TrafficPool {
  const spotEdge: number[] = [];
  const spotDistance: number[] = [];
  const spotX: number[] = [];
  const spotZ: number[] = [];
  const spotWeight: number[] = [];
  const sample: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  graph.edges.forEach((edge, index) => {
    const count = Math.max(1, Math.round(edge.length / SPOT_STEP_M));
    for (let i = 0; i < count; i++) {
      const distance = ((i + 0.5) / count) * edge.length;
      sampleRoad(edge, distance, sample);
      spotEdge.push(index);
      spotDistance.push(distance);
      spotX.push(sample.x);
      spotZ.push(sample.z);
      spotWeight.push((edge.carsPerKm * edge.length) / count / 1000);
    }
  });
  const near = new Int32Array(MAX_SPOTS_NEAR);
  /** Running sum of the weights of `near`: a random share of it picks a place. */
  const sums = new Float64Array(MAX_SPOTS_NEAR);
  let nearCount = 0;
  let total = 0;
  let centreX = Number.POSITIVE_INFINITY;
  let centreZ = 0;
  let lastX = Number.POSITIVE_INFINITY;
  let lastZ = 0;
  let settling = false;
  let scan = 0;
  const random: Seeded = { seed: SEED };

  const refresh = (viewer: TrafficViewer): void => {
    centreX = viewer.x;
    centreZ = viewer.z;
    nearCount = 0;
    total = 0;
    for (let i = 0; i < spotX.length && nearCount < MAX_SPOTS_NEAR; i++) {
      const dx = spotX[i]! - viewer.x;
      const dz = spotZ[i]! - viewer.z;
      if (dx * dx + dz * dz > POOL_RADIUS_M * POOL_RADIUS_M) continue;
      total += spotWeight[i]!;
      near[nearCount] = i;
      sums[nearCount++] = total;
    }
  };

  const pick = (): number => {
    const share = nextRandom(random) * total;
    let low = 0;
    let high = nearCount - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sums[middle]! <= share) low = middle + 1;
      else high = middle;
    }
    return near[low]!;
  };

  const isFree = (x: number, z: number): boolean => {
    for (const car of cars) {
      if (car.absent) continue;
      const dx = car.x - x;
      const dz = car.z - z;
      if (dx * dx + dz * dz < SPOT_CLEAR_M * SPOT_CLEAR_M) return false;
    }
    return true;
  };

  /** Puts a car on a random suitable place; false when none turned up. */
  const relocate = (index: number, viewer: TrafficViewer): boolean => {
    for (let attempt = 0; attempt < SPOT_TRIES; attempt++) {
      const spot = pick();
      const edgeIndex = spotEdge[spot]!;
      const edge = graph.edges[edgeIndex]!;
      if (cars[index]!.route.bus && edge.rank < BUS_MIN_RANK) continue;
      const x = spotX[spot]!;
      const z = spotZ[spot]!;
      const distance = Math.hypot(x - viewer.x, z - viewer.z);
      const seen = seesPoint(viewer, x, z);
      const least = settling ? APPEAR_AFTER_JUMP_M : seen ? APPEAR_IN_SIGHT_M : APPEAR_UNSEEN_M;
      if (distance < least || (!seen && distance > APPEAR_UNSEEN_MAX_M) || !isFree(x, z)) continue;
      sampleRoad(edge, spotDistance[spot]!, sample);
      const towards = sample.fx * (viewer.x - x) + sample.fz * (viewer.z - z) > 0;
      const forward = nextRandom(random) < TOWARDS_SHARE ? towards : !towards;
      place(index, edgeIndex, spotDistance[spot]!, forward || edge.oneWay ? 1 : -1);
      return true;
    }
    return false;
  };

  /** Is this car of no more use where it is? */
  const isSpare = (car: TrafficCar, viewer: TrafficViewer): boolean => {
    if (car.absent) return car.absentFor >= ABSENT_S;
    if (car.wrecked) return car.unseen > WRECK_UNSEEN_S;
    const distance = Math.hypot(car.x - viewer.x, car.z - viewer.z);
    if (distance > POOL_RADIUS_M) return true;
    if (seesPoint(viewer, car.x, car.z)) return false;
    return distance > BEHIND_RADIUS_M || car.wait > STUCK_S;
  };

  return {
    update(viewer, limit, dt) {
      if (Math.hypot(viewer.x - lastX, viewer.z - lastZ) > JUMP_M) settling = true;
      lastX = viewer.x;
      lastZ = viewer.z;
      if (Math.hypot(viewer.x - centreX, viewer.z - centreZ) > REFRESH_M || settling)
        refresh(viewer);
      let present = 0;
      for (const car of cars) {
        if (car.wrecked) car.unseen = seesPoint(viewer, car.x, car.z) ? 0 : car.unseen + dt;
        if (car.absent) car.absentFor += dt;
        else if (Math.hypot(car.x - viewer.x, car.z - viewer.z) <= POOL_RADIUS_M) present++;
      }
      const target = Math.min(limit, Math.round(total));
      let left = settling ? PLACE_AFTER_JUMP : PLACE_PER_UPDATE;
      let moved = false;
      for (let n = 0; n < cars.length && left > 0; n++) {
        scan = (scan + 1) % cars.length;
        const car = cars[scan]!;
        if (!isSpare(car, viewer)) continue;
        if (scan >= limit) {
          car.absent = true;
          car.absentFor = ABSENT_S;
          continue;
        }
        const inside =
          !car.absent && Math.hypot(car.x - viewer.x, car.z - viewer.z) <= POOL_RADIUS_M;
        // A car inside the circle changes its place; one from outside must be wanted.
        if (nearCount === 0 || (!inside && present >= target)) continue;
        left--;
        if (!relocate(scan, viewer)) continue;
        moved = true;
        if (!inside) present++;
      }
      if (settling && (!moved || present >= target)) settling = false;
    },
  };
}
