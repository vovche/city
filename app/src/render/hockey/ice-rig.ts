// Puts a body on the ice by its pose (ice-pose.ts) and writes it as a row of the crowd. Pure
// arithmetic in kept arrays, without allocations.
import { ANCHOR_BASE } from '../avatars/crowd-format';
import { mulQuat, rotate, setTurnBetween, type Floats } from '../avatars/crowd-math';
import { BONE_FLOATS } from '../avatars/crowd-pose';
import { BONE, BONE_PARENT, PEOPLE_BONES } from '../avatars/people-bones';
import type { IcePose, Lean, Vec } from './ice-pose';
import { BLADE_M, FIST_M } from './skater-gear';

const BONES = PEOPLE_BONES.length;
const turn = new Float64Array(BONES * 4);
const place = new Float64Array(BONES * 3);
const q = new Float64Array(16);
const v = new Float64Array(6);
const along: Vec = [0, 0, 0];
const ahead: Vec = [0, 0, 0];
const mid: Vec = [0, 0, 0];
const goal: Vec = [0, 0, 0];

const length = (a: Floats): number => Math.sqrt(a[0]! * a[0]! + a[1]! * a[1]! + a[2]! * a[2]!);
function unit(a: Vec): void {
  const k = 1 / (length(a) || 1);
  a[0] *= k;
  a[1] *= k;
  a[2] *= k;
}

/** out = the turn whose y looks along `a` and whose z looks to `front`, made square to it. */
function frame(a: Vec, front: Vec, out: Float64Array, o: number): void {
  const [yx, yy, yz] = a;
  const d = front[0] * yx + front[1] * yy + front[2] * yz;
  let zx = front[0] - yx * d;
  let zy = front[1] - yy * d;
  let zz = front[2] - yz * d;
  const k = 1 / (Math.sqrt(zx * zx + zy * zy + zz * zz) || 1);
  zx *= k;
  zy *= k;
  zz *= k;
  const xx = yy * zz - yz * zy;
  const xy = yz * zx - yx * zz;
  const xz = yx * zy - yy * zx;
  const trace = xx + yy + zz;
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    out[o] = (yz - zy) / s;
    out[o + 1] = (zx - xz) / s;
    out[o + 2] = (xy - yx) / s;
    out[o + 3] = s / 4;
  } else if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz);
    out[o] = s / 4;
    out[o + 1] = (yx + xy) / s;
    out[o + 2] = (zx + xz) / s;
    out[o + 3] = (yz - zy) / s;
  } else if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz);
    out[o] = (yx + xy) / s;
    out[o + 1] = s / 4;
    out[o + 2] = (zy + yz) / s;
    out[o + 3] = (zx - xz) / s;
  } else {
    const s = 2 * Math.sqrt(1 + zz - xx - yy);
    out[o] = (zx + xz) / s;
    out[o + 1] = (zy + yz) / s;
    out[o + 2] = s / 4;
    out[o + 3] = (xy - yx) / s;
  }
}

export function setLean([yaw, pitch, roll]: Lean, out: Float64Array, o: number): void {
  const [cy, sy] = [Math.cos(yaw / 2), Math.sin(yaw / 2)];
  const [cp, sp] = [Math.cos(pitch / 2), Math.sin(pitch / 2)];
  const [cr, sr] = [Math.cos(roll / 2), Math.sin(roll / 2)];
  out[o] = cy * sp * cr + sy * cp * sr;
  out[o + 1] = sy * cp * cr - cy * sp * sr;
  out[o + 2] = cy * cp * sr - sy * sp * cr;
  out[o + 3] = cy * cp * cr + sy * sp * sr;
}

function blend(a: number, b: number, t: number, o: number): void {
  let dot = 0;
  for (let k = 0; k < 4; k++) dot += q[a + k]! * q[b + k]!;
  const sign = dot < 0 ? -1 : 1;
  let size = 0;
  for (let k = 0; k < 4; k++) {
    const n = q[a + k]! * (1 - t) + q[b + k]! * t * sign;
    turn[o + k] = n;
    size += n * n;
  }
  for (let k = 0; k < 4; k++) turn[o + k]! /= Math.sqrt(size);
}

export interface IceRig {
  rest: Float32Array;
  local: Float32Array;
  /** The turn of every limb in rest, in the sense of `frame`, inverted. */
  back: Float64Array;
}

const LIMBS = [BONE.upperarm_l, BONE.upperarm_r, BONE.thigh_l, BONE.thigh_r];
const isArm = (bone: number): boolean => bone === BONE.upperarm_l || bone === BONE.upperarm_r;

export function createIceRig(rest: Float32Array): IceRig {
  const local = new Float32Array(rest);
  for (let i = 1; i < BONES; i++)
    for (let k = 0; k < 3; k++) local[i * 3 + k]! -= rest[BONE_PARENT[i]! * 3 + k]!;
  const back = new Float64Array(BONES * 4);
  const keep = (bone: number): void => {
    frame(along, ahead, back, bone * 4);
    for (let k = 0; k < 3; k++) back[bone * 4 + k]! *= -1;
  };
  for (const root of LIMBS) {
    const arm = isArm(root);
    const bent: Vec = [0, 0, 1];
    if (arm) {
      // Where the elbow stands off the line from the shoulder to the wrist.
      for (let k = 0; k < 3; k++) along[k] = rest[(root + 2) * 3 + k]! - rest[root * 3 + k]!;
      unit(along);
      for (let k = 0; k < 3; k++) bent[k] = local[(root + 1) * 3 + k]!;
      const d = bent[0] * along[0] + bent[1] * along[1] + bent[2] * along[2];
      for (let k = 0; k < 3; k++) bent[k]! -= along[k]! * d;
    }
    for (const bone of [root, root + 1]) {
      for (let k = 0; k < 3; k++) along[k] = local[(bone + 1) * 3 + k]!;
      unit(along);
      for (let k = 0; k < 3; k++) ahead[k] = bent[k]!;
      keep(bone);
    }
    if (!arm) continue;
    // The fist: on along the forearm, its thumb up.
    ahead[0] = 0;
    ahead[1] = 1;
    ahead[2] = 0;
    keep(root + 2);
  }
  return { rest, local, back };
}

function aim(rig: IceRig, bone: number): void {
  frame(along, ahead, q, 12);
  mulQuat(q, 12, rig.back, bone * 4, turn, bone * 4);
}

function follow(rig: IceRig, bone: number): void {
  const parent = BONE_PARENT[bone]!;
  const { local } = rig;
  const i = bone * 3;
  rotate(turn, parent * 4, local[i]!, local[i + 1]!, local[i + 2]!, v, 0);
  for (let k = 0; k < 3; k++) place[i + k] = place[parent * 3 + k]! + v[k]!;
}

/** Bends a limb of two bones to `goal`; `pole` is where its middle joint looks, `front` the shin. */
function reach(rig: IceRig, root: number, pole: Vec, flare: number): void {
  const { local } = rig;
  const size = (bone: number): number => length(local.subarray(bone * 3, bone * 3 + 3));
  const upper = size(root + 1);
  const lower = size(root + 2);
  const r = root * 3;
  for (let k = 0; k < 3; k++) along[k] = goal[k]! - place[r + k]!;
  const far = length(along);
  const d = Math.min(upper + lower - 0.002, Math.max(Math.abs(upper - lower) + 0.01, far));
  unit(along);
  const t = (upper * upper - lower * lower + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - t * t));
  const dot = pole[0] * along[0] + pole[1] * along[1] + pole[2] * along[2];
  for (let k = 0; k < 3; k++) ahead[k] = pole[k]! - along[k]! * dot;
  unit(ahead);
  for (let k = 0; k < 3; k++) {
    mid[k] = place[r + k]! + along[k]! * t + ahead[k]! * h;
    goal[k] = place[r + k]! + along[k]! * d;
  }
  for (let k = 0; k < 3; k++) along[k] = mid[k]! - place[r + k]!;
  unit(along);
  aim(rig, root);
  for (let k = 0; k < 3; k++) {
    place[r + 3 + k] = mid[k]!;
    place[r + 6 + k] = goal[k]!;
    along[k] = goal[k]! - mid[k]!;
  }
  unit(along);
  if (flare > 0) ahead[2] += flare * 6;
  aim(rig, root + 1);
}

function legs(rig: IceRig, pose: IcePose): void {
  const { scale } = pose;
  for (const [i, leg] of [BONE.thigh_l, BONE.thigh_r].entries()) {
    const { at, yaw, pitch, roll, flare } = pose.skates[i]!;
    follow(rig, leg);
    const foot = (leg + 2) * 4;
    setLean([yaw, pitch, roll], turn, foot);
    // The ankle stands over the blade.
    const high = rig.rest[(leg + 2) * 3 + 1]! + BLADE_M;
    rotate(turn, foot, 0, high, -0.06, v, 0);
    for (let k = 0; k < 3; k++) goal[k] = at[k]! / scale + v[k]!;
    const side = i ? -1 : 1;
    // The knee looks where the toe does; of a keeper who is down, to the ice before the hip.
    const pole: Vec = [
      (Math.sin(yaw) * 0.8 + side * 0.12) * (1 - flare),
      0.15 - flare * 0.8,
      (Math.cos(yaw) + 0.3) * (1 - flare) + flare,
    ];
    reach(rig, leg, pole, flare);
    for (let k = 0; k < 4; k++) turn[foot + 4 + k] = turn[foot + k]!;
    follow(rig, leg + 3);
  }
}

function arms(rig: IceRig, pose: IcePose): void {
  const { scale } = pose;
  for (const [i, arm] of [BONE.upperarm_l, BONE.upperarm_r].entries()) {
    const { at, grip, elbow } = pose.hands[i]!;
    follow(rig, arm);
    const holds = length(grip) > 0.5;
    const wrist = (arm + 2) * 3;
    // The fist is square to what it holds, so the forearm is aimed twice.
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < 3; k++)
        along[k] = pass ? place[wrist + k]! - place[wrist - 3 + k]! : at[k]! / scale - place[arm * 3 + k]!; // prettier-ignore
      unit(along);
      if (holds) {
        const d = along[0] * grip[0] + along[1] * grip[1] + along[2] * grip[2];
        for (let k = 0; k < 3; k++) along[k]! -= grip[k]! * d;
        unit(along);
      }
      for (let k = 0; k < 3; k++) goal[k] = at[k]! / scale - along[k]! * FIST_M;
      v[3] = along[0];
      v[4] = along[1];
      v[5] = along[2];
      reach(rig, arm, elbow, 0);
    }
    for (let k = 0; k < 3; k++) along[k] = v[3 + k]!;
    if (holds) for (let k = 0; k < 3; k++) ahead[k] = grip[k]!;
    else {
      ahead[0] = 0;
      ahead[1] = 1;
      ahead[2] = 0.2;
    }
    aim(rig, arm + 2);
  }
}

const TRUNK = [BONE.pelvis, BONE.spine_01, BONE.spine_02, BONE.spine_03, BONE.neck_01, BONE.head];
/** How much of the way from the hips to the chest, or from the chest to the head, a joint is. */
const SHARE = [0, 0.3, 0.65, 1, 0.45, 1];
const UP: Vec = [0, 1, 0];

function trunk(rig: IceRig, pose: IcePose): void {
  setLean(pose.hipLean, q, 0);
  setLean(pose.chestLean, q, 4);
  setLean(pose.headLean, q, 8);
  turn.set([0, 0, 0, 1], 0);
  place.fill(0, 0, 3);
  TRUNK.forEach((bone, i) => {
    if (i < 4) blend(0, 4, SHARE[i]!, bone * 4);
    else blend(4, 8, SHARE[i]!, bone * 4);
    if (i) return follow(rig, bone);
    for (let k = 0; k < 3; k++) place[bone * 3 + k] = pose.hips[k]! / pose.scale;
  });
  for (const bone of [BONE.clavicle_l, BONE.clavicle_r]) {
    for (let k = 0; k < 4; k++) turn[bone * 4 + k] = q[4 + k]!;
    follow(rig, bone);
  }
}

/** Writes the joints and the stick into `out` at `at`, in world space. */
export function writeIcePose(rig: IceRig, pose: IcePose, out: Float32Array, at: number): void {
  trunk(rig, pose);
  legs(rig, pose);
  arms(rig, pose);
  const { scale, stick } = pose;
  setTurnBetween(0, 0, 1, Math.sin(pose.yaw), 0, Math.cos(pose.yaw), q, 0);
  const { rest } = rig;
  for (let i = 0; i < BONES; i++) {
    const o = at + i * BONE_FLOATS;
    const r = i * 3;
    mulQuat(q, 0, turn, i * 4, out, o);
    rotate(q, 0, place[r]! * scale, place[r + 1]! * scale, place[r + 2]! * scale, v, 0);
    rotate(out, o, rest[r]! * scale, rest[r + 1]! * scale, rest[r + 2]! * scale, v, 3);
    out[o + 4] = pose.x + v[0]! - v[3]!;
    out[o + 5] = pose.y + v[1]! - v[4]!;
    out[o + 6] = pose.z + v[2]! - v[5]!;
    out[o + 7] = scale;
  }
  // The stick hangs on the first anchor; nothing is ever held by the second one.
  const o = at + ANCHOR_BASE * BONE_FLOATS;
  for (let k = 0; k < 3; k++) along[k] = stick.up[k]!;
  unit(along);
  for (let k = 0; k < 3; k++) ahead[k] = stick.toe[k]!;
  frame(along[1] || along[0] || along[2] ? along : UP, ahead, q, 4);
  mulQuat(q, 0, q, 4, out, o);
  rotate(q, 0, ...stick.heel, v, 0);
  out[o + 4] = pose.x + v[0]!;
  out[o + 5] = pose.y + v[1]!;
  out[o + 6] = pose.z + v[2]!;
  out[o + 7] = 1;
}
