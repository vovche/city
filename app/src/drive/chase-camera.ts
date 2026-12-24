// The camera behind the driven car. In a drift it swings part of the way towards the travel, so the
// player sees the side of the car and the road it is really sliding along.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

const BEHIND_M = 9.2;
const ABOVE_M = 3.5;
const GROUND_CLEARANCE_M = 0.8;
const AIM_AHEAD_M = 6;
const AIM_UP_M = 1.1;
const FOLLOW_PER_S = 6.5;
/** Share of the body angle the view turns by in a drift, and how fast it gets there. */
const DRIFT_VIEW_SHARE = 0.6;
const DRIFT_VIEW_PER_S = 4;
/** The way from the car to the camera is tested for houses in steps, each a circle, m. */
const SIGHT_STEP_M = 0.8;
const SIGHT_RADIUS_M = 0.5;
/** The camera leaves the car again at this speed when the house is behind it, m/s. */
const EASE_BACK_MPS = 7;

export interface ChaseCamera {
  /** `drift` is the angle from the nose to the travel, rad, + = to the right; 0 while gripping. */
  apply(
    camera: TargetCamera,
    dt: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    drift: number,
  ): void;
  /** The next frame starts behind the car instead of gliding there. */
  reset(): void;
}

/**
 * `inHouse` tells whether a circle touches a building: the camera never goes into one, it comes
 * closer to the car at the same height.
 */
export function createChaseCamera(
  heightAt: (x: number, z: number) => number,
  inHouse?: (x: number, z: number, radius: number) => boolean,
): ChaseCamera {
  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let turn = 0;
  let ready = false;
  /** How far from the car the camera may be, m. */
  let reach = Infinity;
  /** Free way from the car towards the camera, m; Infinity without a house. */
  const freeWay = (x: number, z: number, dx: number, dz: number, length: number): number => {
    if (inHouse)
      for (let at = SIGHT_STEP_M; at < length + SIGHT_STEP_M; at += SIGHT_STEP_M) {
        const to = Math.min(at, length);
        if (inHouse(x + dx * to, z + dz * to, SIGHT_RADIUS_M)) return to - SIGHT_STEP_M;
      }
    return Infinity;
  };
  const aim = new Vector3();

  return {
    apply(camera, dt, x, y, z, yaw, drift) {
      const wantTurn = -drift * DRIFT_VIEW_SHARE;
      turn = ready ? turn + (wantTurn - turn) * (1 - Math.exp(-dt * DRIFT_VIEW_PER_S)) : 0;
      const fx = -Math.sin(yaw + turn);
      const fz = -Math.cos(yaw + turn);
      const wantX = x - fx * BEHIND_M;
      const wantZ = z - fz * BEHIND_M;
      const wantY = Math.max(y + ABOVE_M, heightAt(wantX, wantZ) + GROUND_CLEARANCE_M);
      const k = ready ? 1 - Math.exp(-dt * FOLLOW_PER_S) : 1;
      camX += (wantX - camX) * k;
      camY += (wantY - camY) * k;
      camZ += (wantZ - camZ) * k;
      const length = Math.hypot(camX - x, camZ - z) || 1;
      const dx = (camX - x) / length;
      const dz = (camZ - z) / length;
      const free = Math.max(freeWay(x, z, dx, dz, length), 0);
      reach = ready ? Math.min(free, Math.min(reach, length) + EASE_BACK_MPS * dt) : free;
      ready = true;
      const back = Math.min(length, reach);
      camera.position.set(x + dx * back, camY, z + dz * back);
      aim.set(x + fx * AIM_AHEAD_M, y + AIM_UP_M, z + fz * AIM_AHEAD_M);
      camera.setTarget(aim);
    },
    reset() {
      ready = false;
    },
  };
}
