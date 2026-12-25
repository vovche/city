// What water does to the driven car: most sink, the Cybertruck floats. Pure.

/** Water this far over the ground contact of the wheels takes a car, m. */
export const SINK_DEPTH_M = 0.7;
/** The floating truck rides with this much of it under water, m. */
export const FLOAT_DRAFT_M = 0.75;
/** A floating truck paddles with its wheels, m/s. */
export const FLOAT_MAX_MPS = 4;
/** From the first splash to the river bed, s. */
export const SINK_S = 4.5;
/** How far the sinking car goes down, m, and how far its nose dips, rad. */
export const SINK_DROP_M = 2.2;
export const SINK_PITCH_RAD = 0.3;

/** Water over the ground deeper than this is no place for police, walkers or their cars, m. */
const WET_DEPTH_M = 0.1;
/** Somebody whose feet are no higher than this over the water is on it or in it, m. */
const ON_WATER_M = 0.1;

export const isWet = (ground: number, water: number | null): boolean =>
  water !== null && water - ground > WET_DEPTH_M;

/** `y`: feet, wheels or keel of the player; a bridge deck is far above the water. */
export const isOnWater = (y: number, water: number | null): boolean =>
  water !== null && y < water + ON_WATER_M;

export const CYBERTRUCK_MODEL = 'hero/cybertruck';

export const floats = (model: string | undefined): boolean => model === CYBERTRUCK_MODEL;

/** True when the car at height `y` (the road under its wheels) is deep enough to be lost. */
export const sinks = (model: string | undefined, y: number, water: number | null): boolean =>
  !floats(model) && water !== null && water - y > SINK_DEPTH_M;

/** Height of a floating car over ground at `ground`: it rides on the water until wheels touch. */
export const rideHeight = (ground: number, water: number | null): number =>
  water === null ? ground : Math.max(ground, water - FLOAT_DRAFT_M);

/** The sinking car after `t` seconds: how much lower, and how far nose down (+). */
export function sinkPose(t: number): { drop: number; pitch: number } {
  const share = Math.min(1, Math.max(0, t / SINK_S));
  return {
    drop: SINK_DROP_M * share * share * (3 - 2 * share),
    // The heavy front goes first and settles as the water closes over the roof.
    pitch: SINK_PITCH_RAD * Math.sin(Math.min(1, share * 1.3) * Math.PI * 0.75),
  };
}
