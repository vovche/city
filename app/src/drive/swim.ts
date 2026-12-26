// Swimming: where wading ends, how deep the swimmer floats and how fast they go. Pure.

/** Water over the bed that takes the walker off their feet, m: about the chest. */
export const SWIM_DEPTH_M = 1.15;
/** A swimmer finds their feet again where it is this shallow, m. */
export const STAND_DEPTH_M = 1.05;
/** The feet of a swimmer hang this far under the surface, m: the eyes stay above the water. */
export const SWIM_SINK_M = 1.15;
export const SWIM_SPEED_MPS = 1.7;
export const SWIM_SPRINT_MPS = 3;
/** Water surface of the swim clips above their origin, hip heights (humans, build/swimming.py). */
export const WATERLINE_HIPS = 1.45;
/** Slower than this a swimmer treads water, and faster than `FAST` they crawl, m/s. */
const STILL_MPS = 0.25;
const FAST_MPS = (SWIM_SPEED_MPS + SWIM_SPRINT_MPS) / 2;

/** Whether somebody in water of this depth swims; `was` keeps the edge from flickering. */
export const swims = (was: boolean, depthM: number): boolean =>
  depthM > (was ? STAND_DEPTH_M : SWIM_DEPTH_M);

/** Where a swimmer's feet are over a bed this low under water this high, m. */
export const floatY = (surface: number, bed: number): number =>
  Math.max(bed, surface - SWIM_SINK_M);

/** How far to move a body of these hips so that the water of its clip lies on the river. */
export const swimLiftM = (hipM: number): number => SWIM_SINK_M - WATERLINE_HIPS * hipM;

export const swimClip = (speedMps: number): 'swim_idle' | 'swim' | 'swim_fast' =>
  speedMps < STILL_MPS ? 'swim_idle' : speedMps > FAST_MPS ? 'swim_fast' : 'swim';
