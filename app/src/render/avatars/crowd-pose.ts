// Poses one person of the crowd: baked clips, then arms, head and back turned by what they do.
// Pure arithmetic in flat arrays without allocations; the result is one row of the bone texture.
//
// Body space: metres, y up, the person looks to +z and their left hand is at +x.
import { ARM_HANGING_ADDUCTION_RAD, BONE, BONE_PARENT, PEOPLE_BONES } from './people-bones';
import { ANCHOR_BASE, RIG_BONE_FLOATS } from './crowd-format';
import { mulConjugate, mulQuat, rotate, setAxisAngle, setTurnBetween } from './crowd-math';
import { sampleLocomotion } from './people-anim';

const BONES = PEOPLE_BONES.length;
/** Texels of one bone: turn, then place and scale. */
export const BONE_TEXELS = 2;
export const BONE_FLOATS = BONE_TEXELS * 4;
/** Clip seconds per metre: the feet must not slide. */
const WALK_TIME_PER_METRE_S = 2 / 2.4;
const RUN_TIME_PER_METRE_S = 4 / 3 / 6;
/** Height of the person the clips were made for, m. */
const CLIP_HEIGHT_M = 1.78;
/** From the wrist to the middle of the fist, m. */
const PALM_M = 0.085;
/** Share of the head turn taken by the neck. */
const NECK_SHARE = 0.4;

export interface ArmPose {
  /** 0 = as the clip says, 1 = the directions below. */
  weight: number;
  /** Directions of the upper arm and the forearm; x grows outwards from the body. */
  upper: [number, number, number];
  lower: [number, number, number];
}
export const restingArm = (): ArmPose => ({ weight: 0, upper: [0, -1, 0], lower: [0, -1, 0] });

export interface CrowdPose {
  distanceM: number;
  timeS: number;
  walk: number;
  run: number;
  /** Turn of the head, rad; positive to the person's left and down. */
  lookYaw: number;
  lookPitch: number;
  /** Bend of the back forwards, rad. */
  stoop: number;
  /** Left, right. */
  arms: [ArmPose, ArmPose];
  /** Turn of the body space into the world, and the place of the ground under it. */
  root: Float32Array;
  x: number;
  y: number;
  z: number;
  scale: number;
  headScale: number;
  girth: number;
  /** What the right and the left hand hold, as a hand bone per anchor. */
  holds: [number, number];
}

export function createCrowdPose(): CrowdPose {
  return {
    distanceM: 0,
    timeS: 0,
    walk: 0,
    run: 0,
    lookYaw: 0,
    lookPitch: 0,
    stoop: 0,
    arms: [restingArm(), restingArm()],
    root: new Float32Array([0, 0, 0, 1]),
    x: 0,
    y: 0,
    z: 0,
    scale: 1,
    headScale: 1,
    girth: 1,
    holds: [BONE.hand_r, BONE.hand_l],
  };
}

const GIRTH_BONES = new Set<number>([
  BONE.pelvis,
  BONE.spine_01,
  BONE.spine_02,
  BONE.spine_03,
  BONE.thigh_l,
  BONE.thigh_r,
  BONE.upperarm_l,
  BONE.upperarm_r,
]);

/** What posing needs to know about one body, prepared once. */
export interface CrowdRig {
  /** Place in the parent and rest turn of every bone. */
  local: Float32Array;
  restTurn: Float32Array;
  restPlace: Float32Array;
  pelvisScale: number;
}

const deltas = new Float32Array(BONES * 4);
const pelvis = new Float32Array(3);
const turn = new Float64Array(BONES * 4);
const place = new Float64Array(BONES * 3);
const clipUpper = new Float64Array(8);
const q = new Float64Array(8);
const v = new Float64Array(6);
const ADDUCT = new Float64Array(8);
setAxisAngle(0, 0, 1, -ARM_HANGING_ADDUCTION_RAD, ADDUCT, 0);
setAxisAngle(0, 0, 1, ARM_HANGING_ADDUCTION_RAD, ADDUCT, 4);

/** `rig` points at the bones of one variant: place and turn in the parent. */
export function createCrowdRig(rig: Float32Array, heightM: number): CrowdRig {
  const restTurn = new Float32Array(BONES * 4);
  const restPlace = new Float32Array(BONES * 3);
  for (let i = 0; i < BONES; i++) {
    const at = i * RIG_BONE_FLOATS;
    const parent = BONE_PARENT[i]!;
    if (parent < 0) {
      restTurn.set(rig.subarray(at + 3, at + 7), i * 4);
      restPlace.set(rig.subarray(at, at + 3), i * 3);
      continue;
    }
    mulQuat(restTurn, parent * 4, rig, at + 3, restTurn, i * 4);
    rotate(restTurn, parent * 4, rig[at]!, rig[at + 1]!, rig[at + 2]!, v, 0);
    for (let k = 0; k < 3; k++) restPlace[i * 3 + k] = restPlace[parent * 3 + k]! + v[k]!;
  }
  return { local: rig, restTurn, restPlace, pelvisScale: heightM / CLIP_HEIGHT_M };
}

/** Turns bone `i` in body space so that its child lies along (x, y, z), by `weight`. */
function aim(
  rig: CrowdRig,
  i: number,
  child: number,
  side: number,
  to: ArmPose['upper'],
  weight: number,
): void {
  const at = child * RIG_BONE_FLOATS;
  rotate(turn, i * 4, rig.local[at]!, rig.local[at + 1]!, rig.local[at + 2]!, v, 0);
  const length = Math.sqrt(v[0]! * v[0]! + v[1]! * v[1]! + v[2]! * v[2]!) || 1;
  const fx = v[0]! / length;
  const fy = v[1]! / length;
  const fz = v[2]! / length;
  const goal = 1 / (Math.sqrt(to[0] * to[0] + to[1] * to[1] + to[2] * to[2]) || 1);
  let tx = fx + (to[0] * side * goal - fx) * weight;
  let ty = fy + (to[1] * goal - fy) * weight;
  let tz = fz + (to[2] * goal - fz) * weight;
  const k = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1);
  tx *= k;
  ty *= k;
  tz *= k;
  setTurnBetween(fx, fy, fz, tx, ty, tz, q, 0);
  mulQuat(q, 0, turn, i * 4, turn, i * 4);
}

function bend(i: number, x: number, y: number, angle: number): void {
  if (angle === 0) return;
  setAxisAngle(x, y, 0, angle, q, 0);
  mulQuat(q, 0, turn, i * 4, turn, i * 4);
}

function poseBody(rig: CrowdRig, pose: CrowdPose): void {
  sampleLocomotion(
    pose.timeS,
    'walk',
    pose.distanceM * WALK_TIME_PER_METRE_S,
    pose.walk,
    'run',
    pose.distanceM * RUN_TIME_PER_METRE_S,
    pose.run,
    deltas,
    pelvis,
  );
  const { local } = rig;
  for (let i = 0; i < BONES; i++) {
    const at = i * RIG_BONE_FLOATS;
    const parent = BONE_PARENT[i]!;
    mulQuat(deltas, i * 4, local, at + 3, q, 4);
    let x = local[at]!;
    let y = local[at + 1]!;
    let z = local[at + 2]!;
    if (i === BONE.pelvis) {
      x += pelvis[0]! * rig.pelvisScale;
      y += pelvis[1]! * rig.pelvisScale;
      z += pelvis[2]! * rig.pelvisScale;
    }
    if (parent < 0) {
      for (let k = 0; k < 4; k++) turn[i * 4 + k] = q[4 + k]!;
      place[i * 3] = x;
      place[i * 3 + 1] = y;
      place[i * 3 + 2] = z;
      continue;
    }
    rotate(turn, parent * 4, x, y, z, v, 0);
    for (let k = 0; k < 3; k++) place[i * 3 + k] = place[parent * 3 + k]! + v[k]!;

    const left = i === BONE.upperarm_l || i === BONE.lowerarm_l;
    const right = i === BONE.upperarm_r || i === BONE.lowerarm_r;
    if (!left && !right) {
      mulQuat(turn, parent * 4, q, 4, turn, i * 4);
      if (i === BONE.spine_01) bend(i, 1, 0, pose.stoop);
      else if (i === BONE.neck_01) {
        bend(i, 1, 0, pose.lookPitch * NECK_SHARE - pose.stoop * 0.7);
        bend(i, 0, 1, pose.lookYaw * NECK_SHARE);
      } else if (i === BONE.head) {
        bend(i, 1, 0, pose.lookPitch * (1 - NECK_SHARE));
        bend(i, 0, 1, pose.lookYaw * (1 - NECK_SHARE));
      }
      continue;
    }
    // The clips hold the arms wide: the upper arm comes closer to the body, and the forearm
    // keeps the direction the clip gave it.
    const side = left ? 0 : 1;
    const arm = pose.arms[side]!;
    const out = left ? 1 : -1;
    if (i === BONE.upperarm_l || i === BONE.upperarm_r) {
      mulQuat(turn, parent * 4, q, 4, clipUpper, side * 4);
      mulQuat(ADDUCT, side * 4, clipUpper, side * 4, turn, i * 4);
      if (arm.weight > 0) aim(rig, i, i + 1, out, arm.upper, arm.weight);
    } else {
      mulQuat(clipUpper, side * 4, q, 4, turn, i * 4);
      if (arm.weight > 0) aim(rig, i, i + 1, out, arm.lower, arm.weight);
    }
  }
}

/** Poses a person into `out` at `at`: BONE_FLOATS per bone, then per anchor, in world space. */
export function writeCrowdPose(
  rig: CrowdRig,
  pose: CrowdPose,
  out: Float32Array,
  at: number,
): void {
  poseBody(rig, pose);
  const { root, scale } = pose;
  for (let i = 0; i < BONES; i++) {
    const o = at + i * BONE_FLOATS;
    let size = scale;
    if (i === BONE.head) size *= pose.headScale;
    else if (GIRTH_BONES.has(i)) size *= pose.girth;
    mulConjugate(turn, i * 4, rig.restTurn, i * 4, q, 0);
    mulQuat(root, 0, q, 0, out, o);
    // World place of the joint, less the turned rest place: the bone turns about its joint.
    rotate(
      root,
      0,
      place[i * 3]! * scale,
      place[i * 3 + 1]! * scale,
      place[i * 3 + 2]! * scale,
      v,
      0,
    );
    const r = i * 3;
    rotate(
      out,
      o,
      rig.restPlace[r]! * size,
      rig.restPlace[r + 1]! * size,
      rig.restPlace[r + 2]! * size,
      v,
      3,
    );
    out[o + 4] = pose.x + v[0]! - v[3]!;
    out[o + 5] = pose.y + v[1]! - v[4]!;
    out[o + 6] = pose.z + v[2]! - v[5]!;
    out[o + 7] = size;
  }
  for (let a = 0; a < pose.holds.length; a++) {
    const hand = pose.holds[a]!;
    const elbow = BONE_PARENT[hand]!;
    const o = at + (ANCHOR_BASE + a) * BONE_FLOATS;
    let length = 0;
    for (let k = 0; k < 3; k++) {
      v[k] = place[hand * 3 + k]! - place[elbow * 3 + k]!;
      length += v[k]! * v[k]!;
    }
    const reach = PALM_M / (Math.sqrt(length) || 1);
    rotate(
      root,
      0,
      (place[hand * 3]! + v[0]! * reach) * scale,
      (place[hand * 3 + 1]! + v[1]! * reach) * scale,
      (place[hand * 3 + 2]! + v[2]! * reach) * scale,
      v,
      3,
    );
    for (let k = 0; k < 4; k++) out[o + k] = root[k]!;
    out[o + 4] = pose.x + v[3]!;
    out[o + 5] = pose.y + v[4]!;
    out[o + 6] = pose.z + v[5]!;
    out[o + 7] = scale;
  }
}
