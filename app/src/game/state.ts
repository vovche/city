// The local player: one input sample and one state of the fixed-tick walker.

/** Walker steps per second. */
export const TICK_HZ = 30;
/** Seconds per walker step. */
export const TICK_DT = 1 / TICK_HZ;

/** Bit flags in PlayerInput.buttons. */
export const BUTTON = { JUMP: 1, SPRINT: 2, HANDBRAKE: 4, NITRO: 8 } as const;

export interface PlayerInput {
  /** strictly increasing sample number */
  seq: number;
  /** −1…1, +1 = towards yaw; throttle and brake while driving */
  forward: number;
  /** −1…1, +1 = to the right of yaw; steering while driving */
  strafe: number;
  /** radians, 0 looks towards −z */
  yaw: number;
  /** vertical aim, radians; 0 = level, + = up */
  pitch?: number;
  /** BUTTON flags */
  buttons: number;
}

export interface PlayerState {
  x: number;
  /** feet height, m */
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** vertical velocity, m/s */
  vy: number;
  grounded: boolean;
  /** Too deep to stand: floats with the feet under the surface. */
  swimming?: boolean;
  /** Time left of the crouch before a jump on the spot, s. */
  windup?: number;
  /** buttons of the last applied input (jump edge detection) */
  buttons: number;
  /** seq of the last applied input, 0 = none */
  lastSeq: number;
}
