// How a train and a level crossing reach the listener, and where a train sounds its horn. Pure.
import type { Shelter } from './listener';

export interface Place {
  x: number;
  y: number;
  z: number;
}

export interface TrainMix {
  /** 0..1; falls smoothly to 0 at the reach, so nothing starts or ends abruptly. */
  gain: number;
  /** -1 left .. 1 right */
  pan: number;
  lowpassHz: number;
}

/** The loudness halves at `nearM` and is gone at `reachM`. */
export interface Carry {
  nearM: number;
  reachM: number;
}

/** Heard long before the barriers go down: they close when the train is 250 m away. */
export const TRAIN_CARRY: Carry = { nearM: 60, reachM: 500 };
export const HORN_CARRY: Carry = { nearM: 120, reachM: 1000 };
/** The bell is for those at the crossing, not for the houses round it. */
export const BELL_CARRY: Carry = { nearM: 22, reachM: 160 };

/** A closed car still lets the driver hear the crossing over the engine. */
const SHELTERS: Readonly<Record<Shelter, { gain: number; lowpassHz: number }>> = {
  open: { gain: 1, lowpassHz: 16000 },
  car: { gain: 0.6, lowpassHz: 2600 },
  indoor: { gain: 0.2, lowpassHz: 800 },
  helicopter: { gain: 0.15, lowpassHz: 1500 },
};
const DISTANT_HZ = 700;
const AIR_HZ = 11000;
const AIR_RANGE_M = 70;
const MAX_PAN = 0.85;
/** Closer than this the sound moves to the middle instead of jumping from ear to ear. */
const PAN_RANGE_M = 12;

/** `right` is the camera's right vector. Null when out of reach. */
export function trainMix(
  from: Place,
  at: Place,
  right: ArrayLike<number> | undefined,
  shelter: Shelter,
  { nearM, reachM }: Carry,
): TrainMix | null {
  const dx = from.x - at.x;
  const dz = from.z - at.z;
  const distanceM = Math.hypot(dx, from.y - at.y, dz);
  if (distanceM >= reachM) return null;
  const { gain, lowpassHz } = SHELTERS[shelter];
  const side = right ? (dx * right[0]! + dz * right[2]!) / Math.max(PAN_RANGE_M, distanceM) : 0;
  return {
    gain: (gain * (1 - (distanceM / reachM) ** 2)) / (1 + distanceM / nearM),
    pan: MAX_PAN * Math.max(-1, Math.min(1, side)),
    lowpassHz: Math.min(lowpassHz, DISTANT_HZ + AIR_HZ / (1 + distanceM / AIR_RANGE_M)),
  };
}

/** The point of the train nearest to the listener, written into `out`. */
export function nearestOnTrain(head: Place, tail: Place, at: Place, out: Place): Place {
  const dx = tail.x - head.x;
  const dz = tail.z - head.z;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((at.x - head.x) * dx + (at.z - head.z) * dz) / l2));
  out.x = head.x + dx * t;
  out.y = head.y + (tail.y - head.y) * t;
  out.z = head.z + dz * t;
  return out;
}

/** The horn sounds this far before a crossing, m. */
export const HORN_BEFORE_M = 180;
/** One horn serves the crossings that follow within this stretch, m. */
export const HORN_APART_M = 250;

/** Arcs where a train going `direction` sounds its horn, in the order it meets them. */
export function hornPosts(crossingArcs: readonly number[], direction: number): number[] {
  const posts: number[] = [];
  let last = -Infinity;
  for (const arc of crossingArcs.toSorted((a, b) => (a - b) * direction)) {
    if ((arc - last) * direction < HORN_APART_M && posts.length > 0) continue;
    last = arc;
    posts.push(arc - direction * HORN_BEFORE_M);
  }
  return posts;
}

/** A longer jump is a late join or a hidden tab, not travel. */
const JUMP_M = 30;

/** True when the head passed a horn post between two looks. */
export function passedPost(posts: readonly number[], from: number, to: number): boolean {
  if (Math.abs(to - from) > JUMP_M) return false;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return posts.some(post => post > lo && post <= hi);
}
