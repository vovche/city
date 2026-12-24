// When a full landmark model is loaded, shown, hidden and thrown away. Pure.
import { BOX_WORDS } from '../page-format';

/** Distances from the eye to the box of the building, m. */
export interface HeroReach {
  load: number;
  show: number;
  hide: number;
  drop: number;
}

/**
 * At this distance the joinery of a window (10 cm) is one pixel wide in a picture 1600 pixels
 * wide, so nobody can tell the light model from the full one; towers are told by their outline
 * from farther away.
 */
const SHOW_M = 110;
const SHOW_PER_HEIGHT = 1.6;
/** Small things have small details: a statue of 2 m shows its full model from 60 m. */
const SHOW_PER_SIZE = 30;
const KEEP_FACTOR = 1.12;
/** At 60 km/h a model has this much way, 7 seconds, to arrive before it is due. */
const LOAD_AHEAD_M = 120;
const DROP_BEHIND_M = 260;

/** Width, height and depth of a box taken as one length, m. */
const sizeOf = (box: ArrayLike<number>): number =>
  Math.hypot(box[3]! - box[0]!, box[4]! - box[1]!, box[5]! - box[2]!);

/** `scale`: 1 on ordinary desktops, more where the GPU has room. */
export function heroReach(box: ArrayLike<number>, scale = 1): HeroReach {
  const near = Math.min(SHOW_M, SHOW_PER_SIZE * sizeOf(box));
  const show = (near + SHOW_PER_HEIGHT * (box[4]! - box[1]!)) * scale;
  return {
    load: show + LOAD_AHEAD_M,
    show,
    hide: show * KEEP_FACTOR,
    drop: show + DROP_BEHIND_M,
  };
}

/** Distance from a point to a box, m; 0 inside. */
export function boxDistance(box: ArrayLike<number>, x: number, y: number, z: number): number {
  const dx = Math.max(box[0]! - x, 0, x - box[3]!);
  const dy = Math.max(box[1]! - y, 0, y - box[4]!);
  const dz = Math.max(box[2]! - z, 0, z - box[5]!);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Within arm's reach size decides alone, m. */
const CLOSE_M = 10;

/** How large it looks: the cathedral at the end of the street comes before a statue beside it. */
export const urgency = (box: ArrayLike<number>, distance: number): number =>
  sizeOf(box) / (distance + CLOSE_M);

export function joinBoxes(boxes: readonly (readonly number[])[]): number[] {
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const box of boxes)
    for (let k = 0; k < BOX_WORDS; k++)
      out[k] = k < 3 ? Math.min(out[k]!, box[k]!) : Math.max(out[k]!, box[k]!);
  return out;
}

export const wantsFull = (distance: number, shown: boolean, reach: HeroReach): boolean =>
  distance < (shown ? reach.hide : reach.show);

/** Bytes a page takes on the GPU per triangle of the model, for models not measured yet. */
const BYTES_PER_TRIANGLE = 70;
/** A model without a count in the manifest. */
const USUAL_BYTES = 2_500_000;

export const guessBytes = (triangles: number | undefined): number =>
  triangles === undefined ? USUAL_BYTES : triangles * BYTES_PER_TRIANGLE;

export interface HeroCandidate {
  distance: number;
  /** Real or guessed size on the GPU. */
  bytes: number;
  loaded: boolean;
  /** On the screen, also while it fades. */
  shown: boolean;
}

/**
 * Loaded models to throw away so that `next` fits under `limit`: the farthest first, never one
 * that shows or stands nearer than `next`. Null when that does not make room.
 */
export function makeRoom<T extends HeroCandidate>(
  all: readonly T[],
  next: T,
  limit: number,
): T[] | null {
  let used = next.bytes;
  for (const one of all) if (one.loaded) used += one.bytes;
  if (used <= limit) return [];
  const spare = all
    .filter(one => one.loaded && !one.shown && one.distance > next.distance)
    .sort((a, b) => b.distance - a.distance);
  const out: T[] = [];
  for (const one of spare) {
    out.push(one);
    used -= one.bytes;
    if (used <= limit) return out;
  }
  return null;
}
