// Getting into a car as a scene: the way round the car to the driver's door, where the clips of
// people-motion.ts stand beside this very car, and when its door swings. Pure.
import type { CarDoor } from '../traffic/car-doors';

/** A place in car axes: nose to −z, the driver sits at −x. */
export interface CarPoint {
  x: number;
  z: number;
}
export interface CarBox {
  halfLength: number;
  halfWidth: number;
}
export interface CarPose {
  x: number;
  z: number;
  yaw: number;
}

export type EntryClip = 'carjack_player' | 'car_enter';

/** Times of the clips as they are baked, s: the door in degrees between them, straight. */
const DOOR_KEYS: Record<EntryClip, readonly (readonly [number, number])[]> = {
  carjack_player: [[0.55, 0], [1.1, 62], [4.35, 62], [4.86, 0]],
  car_enter: [[0.55, 0], [1.1, 62], [3.02, 62], [3.53, 0]],
}; // prettier-ignore
export const DOOR_OPEN_RAD = (62 * Math.PI) / 180;
/** From here on the player sits and the door is shut, s of the clip. */
export const SEATED_S: Record<EntryClip, number> = { carjack_player: 4.95, car_enter: 3.6 };
/** The driver of `car_enter` stands beside the open door at this moment. */
export const BESIDE_DOOR_S = 1.1;

/** Where the clips have the handle, m, for the man they were made with. */
const HANDLE = { side: 0.93, behind: 0.32 };
/** Where the clips begin, beside the door. */
const START = { side: 1.42, behind: 0.42 };
/** The handle is this far from the rear edge of the door, m. */
const HANDLE_FROM_END_M = 0.12;

export function sceneYaw(door: CarDoor): number {
  return door.cabin === 'front' ? -Math.PI / 2 : 0;
}
export function boardingClip(door: CarDoor, clip: EntryClip | 'carjack_npc') {
  return door.cabin ? (`${clip}_${door.cabin}` as const) : clip;
}
/** Rotate the whole staging area with the hinge, including camera and approach. */
export function doorway(door: CarDoor, at: CarPoint): CarPoint {
  return door.cabin === 'front' ? { x: -at.z, z: at.x } : at;
}

/** The angle of the door at a moment of a clip, rad. */
export function doorAngle(clip: EntryClip, timeS: number): number {
  const keys = DOOR_KEYS[clip];
  let angle = keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [from, a] = keys[i - 1]!;
    const [to, b] = keys[i]!;
    const t = Math.min(1, Math.max(0, (timeS - from) / (to - from)));
    if (t > 0) angle = a + (b - a) * t * t * (3 - 2 * t);
  }
  return (angle * Math.PI) / 180;
}

/** How big somebody is beside the man of the clips, from where the clips put them at first. */
export const bodyScale = (startSideM: number): number => Math.abs(startSideM) / START.side;

/** The origin of the clips beside a car, so that a body of this size reaches the handle. */
export const clipOrigin = (door: CarDoor, scale: number): CarPoint => ({
  x: HANDLE.side * scale - door.side,
  z: door.end - HANDLE_FROM_END_M - HANDLE.behind * scale,
});

/** Where somebody stands who is about to open the door. */
export function doorSpot(door: CarDoor, scale: number): CarPoint {
  const origin = clipOrigin(door, scale);
  return { x: origin.x - START.side * scale, z: origin.z + START.behind * scale };
}

export const toWorld = (car: CarPose, { x, z }: CarPoint): CarPoint => {
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  return { x: car.x + x * cos + z * sin, z: car.z - x * sin + z * cos };
};
export const toCar = (car: CarPose, { x, z }: CarPoint): CarPoint => {
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const dx = x - car.x;
  const dz = z - car.z;
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
};

const PASS_M = 0.45;
const TOUCH_M = 0.2;
const TRIED_EVERY_M = 0.25;

const alongWay = (from: CarPoint, to: CarPoint, test: (at: CarPoint) => boolean): boolean => {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / TRIED_EVERY_M));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!test({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })) return false;
  }
  return true;
};

const lengthOf = (from: CarPoint, way: readonly CarPoint[]): number => {
  let sum = 0;
  let last = from;
  for (const point of way) {
    sum += Math.hypot(point.x - last.x, point.z - last.z);
    last = point;
  }
  return sum;
};

/**
 * The shorter free way round the car from one place beside it to another; null when both are shut.
 * `free` tells whether somebody fits at a place, the car itself aside.
 */
export function wayRound(
  from: CarPoint,
  to: CarPoint,
  { halfLength, halfWidth }: CarBox,
  free: (at: CarPoint) => boolean,
): CarPoint[] | null {
  /** How far outside of the car a place is, m. */
  const outside = ({ x, z }: CarPoint): number =>
    Math.max(Math.abs(x) - halfWidth, Math.abs(z) - halfLength);
  // Both ends may be nearer to the car than one passes it: who opens a door leans on it.
  const least = Math.min(TOUCH_M, outside(from), outside(to)) - 0.01;
  const walkable = (a: CarPoint, b: CarPoint): boolean =>
    alongWay(a, b, at => outside(at) >= least);
  const side = halfWidth + PASS_M;
  const ways: CarPoint[][] = [[to]];
  for (const end of [-(halfLength + PASS_M), halfLength + PASS_M]) {
    ways.push([{ x: -side, z: end }, to]);
    if (to.z < -halfLength) {
      ways.push([{ x: side, z: end }, to]);
      for (const x of [-side, side])
        ways.push([{ x, z: end }, { x, z: -(halfLength + PASS_M) }, to]);
    }
    ways.push([{ x: side, z: end }, { x: -side, z: end }, to]);
  }
  let best: CarPoint[] | null = null;
  let shortest = Infinity;
  for (const way of ways) {
    const length = lengthOf(from, way);
    if (length >= shortest) continue;
    let last = from;
    const open = way.every(point => {
      const ok = walkable(last, point) && alongWay(last, point, free);
      last = point;
      return ok;
    });
    if (!open) continue;
    shortest = length;
    best = way;
  }
  return best;
}

/** Handle in body axes (+z towards the face). The outer latch is pulled with the right,
 * the inside pull with the left. Both follow the same hinge as car-vertex.ts. */
export function handleTarget(door: CarDoor, scale: number, clip: EntryClip, time: number) {
  const close = DOOR_KEYS[clip][2]![0];
  const left = time > close - 0.25;
  const start = left ? close : 0.55;
  const phase = time - start;
  const weight = Math.max(
    0,
    Math.min(1, 1 - Math.max(-phase, phase - (left ? 0.51 : 0.55)) / 0.22),
  );
  if (!weight) return;
  const angle = doorAngle(clip, time),
    c = Math.cos(angle),
    s = Math.sin(angle);
  const origin = clipOrigin(door, scale);
  const side = door.cabin === 'front' ? 1.12 : door.side - 0.03;
  const end = door.end - (left ? 0.33 : HANDLE_FROM_END_M);
  const z = end - door.hinge;
  const x = left ? 0.09 : -0.03;
  const y = door.sill + (left ? 0.37 : 0.53);
  if (door.cabin === 'wing') {
    const roof = 1.42;
    const offset = -side * 0.45 + x;
    return {
      left,
      weight,
      x: origin.x + side * 0.55 - c * offset - s * (y - roof),
      y: roof + c * (y - roof) - s * offset,
      z: origin.z - end,
    };
  }
  return {
    left,
    weight,
    x: origin.x + side - c * x + s * z,
    y,
    z: origin.z - door.hinge - c * z - s * x,
  };
}
