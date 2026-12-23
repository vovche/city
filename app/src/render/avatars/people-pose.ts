// Walk-cycle tuning shared by the own body and the pedestrians.
export const WALK_SWING = 0.55;
export const FULL_SWING_SPEED = 3.2;
export const PHASE_PER_METRE = 1.8;

/** Pose sample: phase advances with distance walked, time drives the idle clip. */
export interface PoseInput {
  phase: number;
  /** Smoothed walk amplitude, 0 (idle) to WALK_SWING (full stride). */
  swing: number;
  time: number;
  /** Optional 0..1 run-clip blend (pedestrians jogging); the player omits it. */
  run?: number;
}
