// A body of the arena as joints in the space of the ring: metres, y up. Turns run from the pelvis to
// the limbs; an arm or a leg can be led to a point afterwards. Flat arrays, no allocations. Pure.
import {
  mulQuat,
  rotate,
  setAxisAngle,
  setTurnBetween,
  type Floats,
} from '../../render/avatars/crowd-math';
import { BONE, BONE_PARENT, PEOPLE_BONES } from '../../render/avatars/people-bones';

export const JOINTS = PEOPLE_BONES.length;

/** Measures of a body, as `createCrowdRig` prepares them. */
export interface Bones {
  /** Place of every bone in its parent and in the body at rest. */
  local: Float32Array;
  restPlace: Float32Array;
  hipM: number;
}

export interface Body {
  bones: Bones;
  place: Float64Array;
  turn: Float64Array;
}

export const createBody = (bones: Bones): Body => ({
  bones,
  place: new Float64Array(JOINTS * 3),
  turn: new Float64Array(JOINTS * 4),
});

const q = new Float64Array(8);
const v = new Float64Array(9);

/** Puts joint `i` where its parent carries it. */
export function carried({ bones: { local }, place, turn }: Body, i: number): void {
  const parent = BONE_PARENT[i]!;
  const at = i * 3;
  rotate(turn, parent * 4, local[at]!, local[at + 1]!, local[at + 2]!, v, 0);
  for (let k = 0; k < 3; k++) place[at + k] = place[parent * 3 + k]! + v[k]!;
}

/** Turns a bone further about axes of the ring: a rotation vector, rad. */
export function bend(turn: Floats, i: number, x: number, y: number, z: number): void {
  const angle = Math.sqrt(x * x + y * y + z * z);
  if (angle < 1e-6) return;
  setAxisAngle(x / angle, y / angle, z / angle, angle, q, 0);
  mulQuat(q, 0, turn, i * 4, turn, i * 4);
}

export function shift({ place }: Body, x: number, y: number, z: number): void {
  for (let i = 0; i < place.length; i += 3) {
    place[i]! += x;
    place[i + 1]! += y;
    place[i + 2]! += z;
  }
}

export const length3 = (x: number, y: number, z: number): number =>
  Math.sqrt(x * x + y * y + z * z);

/** A limb of two bones: the joint it hangs on; the next two follow it in the list. */
export const LIMB = {
  arm_l: BONE.upperarm_l,
  arm_r: BONE.upperarm_r,
  leg_l: BONE.thigh_l,
  leg_r: BONE.thigh_r,
} as const;

/** How much a knee or an elbow that is straight already leans to its usual side, m. */
const HINT_M = 0.03;

/** Full length of a limb, m. */
export function limbLength({ bones: { local } }: Body, top: number): number {
  const a = (top + 1) * 3;
  const b = (top + 2) * 3;
  return (
    length3(local[a]!, local[a + 1]!, local[a + 2]!) +
    length3(local[b]!, local[b + 1]!, local[b + 2]!)
  );
}

function align(
  turn: Float64Array,
  i: number,
  fx: number,
  fy: number,
  fz: number,
  at: number,
): void {
  const a = 1 / (length3(fx, fy, fz) || 1);
  const b = 1 / (length3(v[at]!, v[at + 1]!, v[at + 2]!) || 1);
  setTurnBetween(fx * a, fy * a, fz * a, v[at]! * b, v[at + 1]! * b, v[at + 2]! * b, q, 0);
  mulQuat(q, 0, turn, i * 4, turn, i * 4);
}

/**
 * Leads the end of a limb to a point; what is out of reach is reached for. The knee or the elbow
 * stays on its side; `px, py, pz` is where it goes when the limb was straight. The hand turns with
 * the forearm, the foot keeps its own turn.
 */
export function lead(
  { place, turn }: Body,
  top: number,
  x: number,
  y: number,
  z: number,
  px: number,
  py: number,
  pz: number,
  turnsEnd: boolean,
): void {
  const a = top * 3;
  const b = a + 3;
  const c = b + 3;
  const ux = place[b]! - place[a]!,
    uy = place[b + 1]! - place[a + 1]!,
    uz = place[b + 2]! - place[a + 2]!;
  const lx = place[c]! - place[b]!,
    ly = place[c + 1]! - place[b + 1]!,
    lz = place[c + 2]! - place[b + 2]!;
  const l = length3(ux, uy, uz);
  const r = length3(lx, ly, lz);
  let ax = x - place[a]!,
    ay = y - place[a + 1]!,
    az = z - place[a + 2]!;
  const far = length3(ax, ay, az) || 1e-6;
  ax /= far;
  ay /= far;
  az /= far;
  const d = Math.min((l + r) * 0.9995, Math.max(Math.abs(l - r) * 1.02 + 0.02, far));
  // The limb swings to the point as it is bent in the recording; a straight one bends to the hint.
  const ox = ux + lx,
    oy = uy + ly,
    oz = uz + lz;
  const o = 1 / (length3(ox, oy, oz) || 1);
  let sx = ux + px * HINT_M,
    sy = uy + py * HINT_M,
    sz = uz + pz * HINT_M;
  const on = (sx * ox + sy * oy + sz * oz) * o * o;
  sx -= ox * on;
  sy -= oy * on;
  sz -= oz * on;
  setTurnBetween(ox * o, oy * o, oz * o, ax, ay, az, q, 0);
  rotate(q, 0, sx, sy, sz, v, 3);
  sx = v[3]!;
  sy = v[4]!;
  sz = v[5]!;
  const s = 1 / (length3(sx, sy, sz) || 1);
  const along = (l * l - r * r + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l * l - along * along)) * s;
  v[3] = ax * along + sx * out;
  v[4] = ay * along + sy * out;
  v[5] = az * along + sz * out;
  v[6] = ax * d - v[3]!;
  v[7] = ay * d - v[4]!;
  v[8] = az * d - v[5]!;
  align(turn, top, ux, uy, uz, 3);
  align(turn, top + 1, lx, ly, lz, 6);
  // q still holds the turn of the lower bone.
  if (turnsEnd) mulQuat(q, 0, turn, (top + 2) * 4, turn, (top + 2) * 4);
  for (let k = 0; k < 3; k++) {
    place[b + k] = place[a + k]! + v[3 + k]!;
    place[c + k] = place[b + k]! + v[6 + k]!;
  }
}

/** Smooth start and end, 0 … 1. */
export const ease = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** Goes from `value` to `goal` as fast as `rate`, 1/s, whatever the frame takes. */
export const near = (value: number, goal: number, rate: number, dt: number): number =>
  value + (goal - value) * -Math.expm1(-rate * dt);
