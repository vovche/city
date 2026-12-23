// Camera pose convention from the world-package contract: metres, right-handed, y up,
// yaw = 0 looks towards -z, positive yaw turns counter-clockwise seen from above.

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  /** radians */
  yaw: number;
  /** radians, positive looks up */
  pitch: number;
}

export type Vec3Tuple = [number, number, number];

export const MAX_PITCH = (89 * Math.PI) / 180;

export function clampPitch(pitch: number): number {
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
}

/** Unit view direction for a yaw/pitch pair. */
export function forwardFromYawPitch(yaw: number, pitch: number): Vec3Tuple {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

/** Inverse of `forwardFromYawPitch` for a (not necessarily unit) direction. */
export function yawPitchFromForward(dir: Vec3Tuple): { yaw: number; pitch: number } {
  const [x, y, z] = dir;
  const horizontal = Math.hypot(x, z);
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, horizontal) };
}

/** Horizontal unit vector to the right of the view direction. */
export function rightFromYaw(yaw: number): Vec3Tuple {
  return [Math.cos(yaw), 0, -Math.sin(yaw)];
}
