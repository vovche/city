// Poses one person of the crowd: baked clips, then arms, head and back turned by what they do.
// Pure arithmetic in flat arrays without allocations; the result is one row of the bone texture.
//
// Body space: metres, y up, the person looks to +z and their left hand is at +x.
import { rideContact, type RidingPose } from './ride-pose';
import { support, type BodyLoad } from './body-load';
import { easeProgress } from '../../game/motion';
import { handleContact, type HandTarget } from './reach';
import { mealContact } from './meal-contact';
import { BONE, BONE_PARENT, PEOPLE_BONES } from './people-bones';
import { ANCHOR_BASE } from './crowd-format';
import { mulQuat, rotate, setAxisAngle, setTurnBetween } from './crowd-math';
import {
  addClip,
  beginMix,
  createClipMix,
  endMix,
  mirrorMix,
  hasClip,
  type ClipName,
  type PeopleClips,
} from './people-clips';

const BONES = PEOPLE_BONES.length;
/** Texels of one bone: turn, then place and scale. */
export const BONE_TEXELS = 2;
export const BONE_FLOATS = BONE_TEXELS * 4;
/** From the wrist to the middle of the fist, m. */
const PALM_M = 0.085;
/** How much further than the thigh a drawn-up shin turns back. */
const SHIN_SHARE = 1.9;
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
  mirrorX?: boolean;
  target?: HandTarget | undefined;
  riding?: RidingPose;
  legs?: ReturnType<typeof import('./seat-pose').seatedLegs>;
  secondTarget?: HandTarget | undefined;
  /** Steps taken, in cycles of two; see `advanceGait`. */
  phase: number;
  timeS: number;
  /** Shares of the gaits; the rest stands. */
  walk: number;
  run: number;
  /** A clip over the gait, its time and share. */
  act: ClipName;
  actS: number;
  actWeight: number;
  /** What the act takes over from, so that one move runs into the next. */
  past: ClipName;
  pastS: number;
  pastWeight: number;
  /** Knees drawn up in a jump, rad. */
  tuck: number;
  leadKnee?: number;
  /** Turn of the head, rad; positive to the person's left and down. */
  lookYaw: number;
  lookPitch: number;
  /** Bend of the back forwards, rad. */
  stoop: number;
  /** Left, right. */
  arms: [ArmPose, ArmPose];
  trackedLegs?: [ArmPose, ArmPose];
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
    phase: 0,
    timeS: 0,
    walk: 0,
    run: 0,
    act: 'talk',
    actS: 0,
    actWeight: 0,
    past: 'talk',
    pastS: 0,
    pastWeight: 0,
    tuck: 0,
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

/** Makes another clip the act of the pose; the old one fades below it. */
export function changeAct(pose: CrowdPose, to: ClipName): void {
  if (pose.actWeight > pose.pastWeight) {
    pose.past = pose.act;
    pose.pastS = pose.actS;
    pose.pastWeight = pose.actWeight;
  }
  pose.act = to;
  pose.actS = 0;
  pose.actWeight = 0;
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
  load?: BodyLoad | undefined;
  body?: import('./player-wardrobe').PlayerBody | undefined;
  /** Place of every bone in its parent and in the body. No bone is turned in rest. */
  local: Float32Array;
  restPlace: Float32Array;
  clips: PeopleClips;
  /** Height of the pelvis, m: the measure of steps. */
  hipM: number;
}

const mix = createClipMix();
const turn = new Float64Array(BONES * 4);
const place = new Float64Array(BONES * 3);
const q = new Float64Array(8);
const v = new Float64Array(6);

/** `local` is the place of every bone of a shape in the body, RIG_FLOATS. */
export function createCrowdRig(
  restPlace: Float32Array,
  clips: PeopleClips,
  body?: CrowdRig['body'],
  load?: BodyLoad,
): CrowdRig {
  const local = new Float32Array(restPlace);
  for (let i = 0; i < BONES; i++) {
    const parent = BONE_PARENT[i]!;
    if (parent < 0) continue;
    for (let k = 0; k < 3; k++) local[i * 3 + k]! -= restPlace[parent * 3 + k]!;
  }
  if (load) support(local, load);
  return { body, load, local, restPlace, clips, hipM: restPlace[BONE.pelvis * 3 + 1]! };
}

/** Length of two steps of a clip for a body of this size, m. */
export function strideM(
  { clips, hipM, load }: CrowdRig,
  gait: 'walk' | 'run',
  scale: number,
): number {
  const { hipsPerS, durationS } = clips.clips[gait];
  return hipsPerS * durationS * hipM * scale * (load?.stride ?? 1);
}

/** Steps on by a distance on the ground, so that the feet do not slide. */
export function advanceGait(rig: CrowdRig, pose: CrowdPose, metres: number): void {
  const moving = pose.walk + pose.run;
  const run = moving > 0 ? pose.run / moving : 0;
  const walkM = strideM(rig, 'walk', pose.scale);
  pose.phase =
    (pose.phase + metres / (walkM + (strideM(rig, 'run', pose.scale) - walkM) * run)) % 1;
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
  const at = child * 3;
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

function mixClips({ clips, load }: CrowdRig, pose: CrowdPose): void {
  // Ease the whole action layer so hands and hips arrive together. Keep the gait
  // weights linear: they are already filtered by the locomotion controller.
  // If the optional moves file failed, let the base gait carry its weight.
  const act = pose.actWeight > 0 && hasClip(clips, pose.act) ? easeProgress(pose.actWeight) : 0;
  // Shorter steps must shorten the swing too, not just advance the same clip faster.
  const walking = Math.min(1, Math.max(0, pose.walk));
  const stride = load?.stride ?? 1;
  const walk = walking * stride;
  const run = Math.min(1 - walking, Math.max(0, pose.run)) * stride;
  const past =
    pose.pastWeight > 0 && hasClip(clips, pose.past)
      ? easeProgress(pose.pastWeight) * (1 - act)
      : 0;
  const rest = 1 - act - past;
  const { clips: info } = clips;
  beginMix(mix);
  addClip(mix, clips, 'idle', pose.timeS, (1 - walk - run) * rest);
  addClip(mix, clips, 'walk', pose.phase * info.walk.durationS, walk * rest);
  addClip(mix, clips, 'run', pose.phase * info.run.durationS, run * rest);
  addClip(mix, clips, pose.past, pose.pastS, past);
  addClip(mix, clips, pose.act, pose.actS, act);
  endMix(mix);
  if (load) mix.pelvis[0]! *= 1 + (load.sway - 1) * (walk + run) * rest;
  if (pose.mirrorX) mirrorMix(mix);
}

function poseBody(rig: CrowdRig, pose: CrowdPose): void {
  mixClips(rig, pose);
  const { local, hipM } = rig;
  const { turns, pelvis } = mix;
  const stoop =
    pose.stoop + (rig.load ? rig.load.breathRad * Math.sin(pose.timeS * (2 + pose.run * 1.8)) : 0);
  const end = pose.legs?.restore(place, turn) ?? BONES;
  for (let i = 0; i < end; i++) {
    const at = i * 3;
    const parent = BONE_PARENT[i]!;
    if (parent < 0) {
      for (let k = 0; k < 4; k++) turn[i * 4 + k] = turns[i * 4 + k]!;
      for (let k = 0; k < 3; k++) place[at + k] = local[at + k]!;
      continue;
    }
    const sway = i === BONE.pelvis ? hipM : 0;
    const x = local[at]! + pelvis[0]! * sway;
    const y = local[at + 1]! + pelvis[1]! * sway;
    const z = local[at + 2]! + pelvis[2]! * sway;
    rotate(turn, parent * 4, x, y, z, v, 0);
    for (let k = 0; k < 3; k++) place[at + k] = place[parent * 3 + k]! + v[k]!;
    mulQuat(turn, parent * 4, turns, i * 4, turn, i * 4);
    if (pose.leadKnee && (i === BONE.thigh_r || i === BONE.calf_r)) {
      bend(i, 1, 0, i === BONE.thigh_r ? -pose.leadKnee : pose.leadKnee * 1.38);
    } else if (pose.tuck !== 0) {
      if (i === BONE.thigh_l || i === BONE.thigh_r) bend(i, 1, 0, -pose.tuck);
      else if (i === BONE.calf_l || i === BONE.calf_r) bend(i, 1, 0, pose.tuck * SHIN_SHARE);
    }
    if (pose.trackedLegs && (i === BONE.thigh_l || i === BONE.calf_l))
      poseLimb(rig, i, pose.trackedLegs[0], 1);
    else if (pose.trackedLegs && (i === BONE.thigh_r || i === BONE.calf_r))
      poseLimb(rig, i, pose.trackedLegs[1], -1);
    else if (i === BONE.spine_01) bend(i, 1, 0, stoop);
    else if (i === BONE.neck_01) {
      bend(i, 1, 0, pose.lookPitch * NECK_SHARE - stoop * 0.7);
      bend(i, 0, 1, pose.lookYaw * NECK_SHARE);
    } else if (i === BONE.head) {
      bend(i, 1, 0, pose.lookPitch * (1 - NECK_SHARE));
      bend(i, 0, 1, pose.lookYaw * (1 - NECK_SHARE));
    } else if (i === BONE.upperarm_l || i === BONE.lowerarm_l) poseLimb(rig, i, pose.arms[0], 1);
    else if (i === BONE.upperarm_r || i === BONE.lowerarm_r) poseLimb(rig, i, pose.arms[1], -1);
  }
  if (end === BONES) pose.legs?.fit(place, turn);
}

/** Blends a tracked limb into the clip; `out` = x that leads away from the body. */
function poseLimb(rig: CrowdRig, i: number, arm: ArmPose, out: 1 | -1): void {
  if (arm.weight <= 0) return;
  const upper =
    i === BONE.upperarm_l || i === BONE.upperarm_r || i === BONE.thigh_l || i === BONE.thigh_r;
  aim(rig, i, i + 1, out, upper ? arm.upper : arm.lower, arm.weight);
}

/** Poses a person into `out` at `at`: BONE_FLOATS per bone, then per anchor, in world space. */
export function writeCrowdPose(
  rig: CrowdRig,
  pose: CrowdPose,
  out: Float32Array,
  at: number,
): void {
  poseBody(rig, pose);
  if (pose.riding) rideContact(pose.riding, rig.hipM, place, turn);
  mealContact(pose, rig.hipM, place, turn, rig.body);
  if (pose.target) handleContact(pose.target, pose.scale, place, turn);
  if (pose.secondTarget) handleContact(pose.secondTarget, pose.scale, place, turn);
  writeBones(rig, pose, place, turn, out, at);
}

/** What of a pose is left once the joints are placed: where the body is and how big. */
export type BodyPlace = Pick<
  CrowdPose,
  'root' | 'x' | 'y' | 'z' | 'scale' | 'headScale' | 'girth' | 'holds'
>;

/** Joints in body space, however they got there, as one row of the renderer. */
export function writeBones(
  rig: Pick<CrowdRig, 'restPlace'>,
  pose: BodyPlace,
  place: Float64Array,
  turn: Float64Array,
  out: Float32Array,
  at: number,
): void {
  const { root, scale } = pose;
  for (let i = 0; i < BONES; i++) {
    const o = at + i * BONE_FLOATS;
    let size = scale;
    if (i === BONE.head) size *= pose.headScale;
    else if (GIRTH_BONES.has(i)) size *= pose.girth;
    mulQuat(root, 0, turn, i * 4, out, o);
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

/** Bones and anchors of one person, as writeCrowdPose leaves them. */
export const POSE_FLOATS = (ANCHOR_BASE + 2) * BONE_FLOATS;
const UPRIGHT = new Float32Array([0, 0, 0, 1]);

/** The pose in body space, for `carryPose`. */
export function writeStillPose(rig: CrowdRig, pose: CrowdPose, out: Float32Array): void {
  const { root, x, y, z } = pose;
  pose.root = UPRIGHT;
  pose.x = pose.y = pose.z = 0;
  writeCrowdPose(rig, pose, out, 0);
  pose.root = root;
  pose.x = x;
  pose.y = y;
  pose.z = z;
}

/** Puts a still pose where the body is now: a fraction of the work of posing it again. */
export function carryPose(
  still: Float32Array,
  { root, x, y, z }: CrowdPose,
  out: Float32Array,
  at: number,
): void {
  for (let i = 0; i < POSE_FLOATS; i += BONE_FLOATS) {
    const o = at + i;
    mulQuat(root, 0, still, i, out, o);
    rotate(root, 0, still[i + 4]!, still[i + 5]!, still[i + 6]!, v, 0);
    out[o + 4] = x + v[0]!;
    out[o + 5] = y + v[1]!;
    out[o + 6] = z + v[2]!;
    out[o + 7] = still[i + 7]!;
  }
}
