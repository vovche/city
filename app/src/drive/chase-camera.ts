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

export function createChaseCamera(heightAt: (x: number, z: number) => number): ChaseCamera {
  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let turn = 0;
  let ready = false;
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
      ready = true;
      camera.position.set(camX, camY, camZ);
      aim.set(x + fx * AIM_AHEAD_M, y + AIM_UP_M, z + fz * AIM_AHEAD_M);
      camera.setTarget(aim);
    },
    reset() {
      ready = false;
    },
  };
}
