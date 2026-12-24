// Ground contact for cars placed on rendered surfaces: four wheel contact points probe the
// visible asphalt/sidewalk/dirt/yard meshes, the car tilts to their plane (clamped) and its
// lowest tyre never drops below the support surface. Pure math, shared by parked and traffic cars.

/** Contact points sit this far inside the footprint corners, m. */
export const WHEEL_INSET_M = 0.15;
/** Gap kept between the tyres and the rendered surface, m. */
export const SURFACE_CLEARANCE_M = 0.01;
/** Maximum pitch/roll from the four height samples, radians (8°). */
export const MAX_TILT_RAD = (8 * Math.PI) / 180;

export type SurfaceHeightFn = (x: number, z: number) => number | null;
export type FallbackHeightFn = (x: number, z: number) => number;

export interface CarPose {
  y: number;
  /** Rotation around the car's lateral axis, positive when the rear is higher, rad. */
  pitch: number;
  /** Rotation around the car's longitudinal axis, positive when the right side is higher, rad. */
  roll: number;
}

export interface CarTransform extends CarPose {
  x: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface WheelPoint {
  x: number;
  z: number;
  /** Local across (right positive) and along (rear positive) coordinates, m. */
  u: number;
  v: number;
}

/** Footprint contact points inset from the four bbox corners; order FL, FR, RL, RR. */
export function wheelContactPoints(
  x: number,
  z: number,
  yaw: number,
  length: number,
  width: number,
): WheelPoint[] {
  const halfW = Math.max(0.1, width / 2 - WHEEL_INSET_M);
  const halfL = Math.max(0.1, length / 2 - WHEEL_INSET_M);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners: readonly [number, number][] = [
    [-halfW, -halfL],
    [halfW, -halfL],
    [-halfW, halfL],
    [halfW, halfL],
  ];
  return corners.map(([u, v]) => ({
    u,
    v,
    x: x + u * cos + v * sin,
    z: z - u * sin + v * cos,
  }));
}

/** Orthonormal car-local rotation rows from clamped pitch/roll angles. */
function localRotationRows(pitch: number, roll: number): number[] {
  // Tangent along local +u (right) and +v (rear) on the fitted height plane.
  const a = Math.tan(roll);
  const b = Math.tan(pitch);
  let ux = 1;
  let uy = a;
  let uz = 0;
  const uLen = Math.hypot(ux, uy, uz);
  ux /= uLen;
  uy /= uLen;
  let vx = 0;
  let vy = b;
  let vz = 1;
  const dot = vx * ux + vy * uy + vz * uz;
  vx -= dot * ux;
  vy -= dot * uy;
  vz -= dot * uz;
  const vLen = Math.hypot(vx, vy, vz);
  vx /= vLen;
  vy /= vLen;
  vz /= vLen;
  // e_y = e_z × e_x keeps the basis right-handed and +y up.
  const eyx = vy * uz - vz * uy;
  const eyy = vz * ux - vx * uz;
  const eyz = vx * uy - vy * ux;
  return [ux, uy, uz, eyx, eyy, eyz, vx, vy, vz];
}

function clamp(value: number, limit: number): number {
  return Math.min(Math.max(value, -limit), limit);
}

/**
 * Fits the car to the four support heights under its wheels: pitch/roll from the least-squares
 * plane (clamped to MAX_TILT_RAD), then y so that the highest required wheel contact sits
 * SURFACE_CLEARANCE_M above its surface and no tyre sinks into the rendered ground.
 */
export function computeCarPose(
  x: number,
  z: number,
  yaw: number,
  length: number,
  width: number,
  surfaceAt: SurfaceHeightFn | null,
  fallbackAt: FallbackHeightFn,
): CarPose {
  const points = wheelContactPoints(x, z, yaw, length, width);
  const heights = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const point = points[i]!;
    const hit = surfaceAt ? surfaceAt(point.x, point.z) : null;
    const height = hit !== null && Number.isFinite(hit) ? hit : fallbackAt(point.x, point.z);
    heights[i] = Number.isFinite(height) ? height : 0;
  }
  const halfW = Math.max(0.1, width / 2 - WHEEL_INSET_M);
  const halfL = Math.max(0.1, length / 2 - WHEEL_INSET_M);
  const left = (heights[0]! + heights[2]!) / 2;
  const right = (heights[1]! + heights[3]!) / 2;
  const front = (heights[0]! + heights[1]!) / 2;
  const rear = (heights[2]! + heights[3]!) / 2;
  const roll = clamp(Math.atan((right - left) / (2 * halfW)), MAX_TILT_RAD);
  const pitch = clamp(Math.atan((rear - front) / (2 * halfL)), MAX_TILT_RAD);
  const rows = localRotationRows(pitch, roll);
  // Row-vector transform: local (u, 0, v) gets vertical offset u*R01 + v*R21.
  let y = -Infinity;
  for (let i = 0; i < 4; i++) {
    const point = points[i]!;
    const localY = point.u * rows[1]! + point.v * rows[7]!;
    y = Math.max(y, heights[i]! - localY);
  }
  return { y: y + SURFACE_CLEARANCE_M, pitch, roll };
}

/** Writes a car thin-instance matrix (row vectors: scale, tilt, yaw, translation) into `target`,
 * where each car takes `stride` numbers. */
export function writeCarMatrix(
  target: Float32Array,
  slot: number,
  car: CarTransform | null,
  active = true,
  stride = 16,
): void {
  const offset = slot * stride;
  if (!car || !active) {
    target.fill(0, offset, offset + 16);
    // Last row's w keeps the degenerate matrix finite; zero scale hides the instance.
    target[offset + 15] = 1;
    return;
  }
  const local = localRotationRows(car.pitch, car.roll);
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  // Q = local rotation * yaw rotation (row-vector convention).
  const q00 = local[0]! * cos + local[2]! * sin;
  const q01 = local[1]!;
  const q02 = -local[0]! * sin + local[2]! * cos;
  const q10 = local[3]! * cos + local[5]! * sin;
  const q11 = local[4]!;
  const q12 = -local[3]! * sin + local[5]! * cos;
  const q20 = local[6]! * cos + local[8]! * sin;
  const q21 = local[7]!;
  const q22 = -local[6]! * sin + local[8]! * cos;
  target[offset] = q00 * car.sx;
  target[offset + 1] = q01 * car.sx;
  target[offset + 2] = q02 * car.sx;
  target[offset + 3] = 0;
  target[offset + 4] = q10 * car.sy;
  target[offset + 5] = q11 * car.sy;
  target[offset + 6] = q12 * car.sy;
  target[offset + 7] = 0;
  target[offset + 8] = q20 * car.sz;
  target[offset + 9] = q21 * car.sz;
  target[offset + 10] = q22 * car.sz;
  target[offset + 11] = 0;
  target[offset + 12] = car.x;
  target[offset + 13] = car.y;
  target[offset + 14] = car.z;
  target[offset + 15] = 1;
}
