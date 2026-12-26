// Where a pedestrian's body stands or lies: the turn of the whole figure and the point under its
// feet. No Babylon imports.
import { mulQuat, setAxisAngle, type Floats } from './avatars/crowd-math';
import { PEOPLE_VARIANTS, type PeopleVariant } from './avatars/people-variants';
import { PEDESTRIAN_HEIGHT_SCALE } from './pedestrian-network';
import { fallAmount } from '../drive/run-over';
import type { Knockdown } from './pedestrian-impact';

/** Half thickness of a lying body: on the back or face, and on the side. */
const LIE_HALF_DEPTH_M = 0.13;
const LIE_HALF_WIDTH_M = 0.2;

export function pedestrianHeight(variant: PeopleVariant | number): number {
  const { heightM } = typeof variant === 'number' ? PEOPLE_VARIANTS[variant]! : variant;
  return heightM * PEDESTRIAN_HEIGHT_SCALE;
}

export interface Placed {
  root: Floats;
  x: number;
  y: number;
  z: number;
}

const tilt = [0, 0, 0, 1];
const facingTurn = [0, 0, 0, 1];

/**
 * Turns a body that looks to +z in its own space and puts its soles at `feet`. A knocked-down body
 * tips about the ground contact and is lifted by its thickness, so it neither sinks nor floats.
 */
export function placePedestrian(
  out: Placed,
  feet: { x: number; y: number; z: number },
  yaw: number,
  knock: Knockdown | null,
): void {
  out.x = feet.x;
  out.y = feet.y;
  out.z = feet.z;
  // Yaw 0 looks to -z, the body to +z.
  if (!knock) {
    setAxisAngle(0, 1, 0, yaw + Math.PI, out.root, 0);
    return;
  }
  const angle = (fallAmount(knock.elapsedS) * Math.PI) / 2;
  const facing = Math.abs(Math.sin(yaw) * knock.dirX + Math.cos(yaw) * knock.dirZ);
  out.y += Math.sin(angle) * (LIE_HALF_WIDTH_M + (LIE_HALF_DEPTH_M - LIE_HALF_WIDTH_M) * facing);
  setAxisAngle(knock.dirZ, 0, -knock.dirX, angle, tilt, 0);
  setAxisAngle(0, 1, 0, yaw + Math.PI, facingTurn, 0);
  mulQuat(tilt, 0, facingTurn, 0, out.root, 0);
}
