// The calm walk of an interior: input to a horizontal move, cut into small steps.
import { BUTTON, type PlayerInput } from '../../game/state';

const WALK_MPS = 2.8;
const BRISK_MPS = 4;
const STEP_M = 0.08;

/** World displacement of this tick as `count` equal steps of `dx`, `dz`. */
export function stride(input: PlayerInput, dt: number): { dx: number; dz: number; count: number } {
  const time = Math.min(Math.max(dt, 0), 0.05);
  let forward = Math.max(-1, Math.min(1, input.forward));
  let strafe = Math.max(-1, Math.min(1, input.strafe));
  const length = Math.hypot(forward, strafe);
  if (length > 1) {
    forward /= length;
    strafe /= length;
  }
  const speed = (input.buttons & BUTTON.SPRINT) !== 0 ? BRISK_MPS : WALK_MPS;
  const sin = Math.sin(input.yaw);
  const cos = Math.cos(input.yaw);
  const dx = (-sin * forward + cos * strafe) * speed * time;
  const dz = (-cos * forward - sin * strafe) * speed * time;
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STEP_M));
  return { dx: dx / count, dz: dz / count, count };
}
