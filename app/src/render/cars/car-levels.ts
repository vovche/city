// Which level of detail a car gets. A level will do as soon as its triangles are about as small as
// pixels, so the distance follows from the number of triangles and nothing is set by hand per
// model. When a street holds more cars than the budget, all distances shrink together. Pure.

/** Pixels of a car per metre of its height at a distance of 1 m, on a picture 900 px high. */
const REFERENCE_PIXELS = 900 / (2 * Math.tan(0.4));
/** Height the distances are meant for, m; longer and higher cars look larger. */
export const REFERENCE_CAR_HEIGHT_M = 1.45;
/** Picture of a car seen from the side: its area over the square of its height. */
const SHAPE = 2.5;
/** Pixels per visible triangle at which the next finer level takes over. */
const PIXELS_PER_TRIANGLE = 3;
/** Two levels are mixed this far around the change, as a share of the distance. */
const BAND = 0.05;

/** The distance, m, from which a level of so many triangles is fine enough. */
export function levelStart(triangles: number): number {
  const pixels = REFERENCE_PIXELS * REFERENCE_CAR_HEIGHT_M;
  return pixels * Math.sqrt((2 * SHAPE) / (triangles * PIXELS_PER_TRIANGLE));
}

export interface LevelChoice {
  level: number;
  /** Share of the picture that shows the next coarser level already, 0…1. */
  next: number;
}

/**
 * `starts`: by level, finest first; the first is always there whatever it says. `distance`: metres
 * as the reference picture would show them. Writes into `out`, which is reused.
 */
export function chooseLevel(
  starts: ArrayLike<number>,
  distance: number,
  out: LevelChoice,
): LevelChoice {
  let level = 0;
  while (level + 1 < starts.length && distance > starts[level + 1]! * (1 + BAND)) level++;
  const change = level + 1 < starts.length ? starts[level + 1]! : Infinity;
  out.level = level;
  out.next = Math.min(1, Math.max(0, (distance - change * (1 - BAND)) / (change * BAND * 2) || 0));
  if (!Number.isFinite(change)) out.next = 0;
  return out;
}

/** How fast the distances give way when there are too many triangles, and come back, per frame. */
const YIELD = 0.9;
const RECOVER = 1.01;
/** They come back only when this share of the budget is free, or they would swing. */
const ROOM = 0.88;
const LEAST = 0.15;

/** The next common factor of all distances after a frame drew `triangles`. */
export function nextDetail(detail: number, triangles: number, budget: number): number {
  if (triangles > budget) return Math.max(LEAST, detail * Math.max(YIELD, budget / triangles));
  return triangles < budget * ROOM ? Math.min(1, detail * RECOVER) : detail;
}
