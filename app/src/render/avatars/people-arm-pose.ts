// Arm correction for the MakeHuman rig: brings the clip-driven arms closer to the body.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PEOPLE_BONES, type RigBinding } from './people-anim';

const FRONT_AXIS = new Vector3(0, 0, 1);
const IDX_SPINE_03 = PEOPLE_BONES.indexOf('spine_03');
const IDX_UPPER_L = PEOPLE_BONES.indexOf('upperarm_l');
const IDX_LOWER_L = PEOPLE_BONES.indexOf('lowerarm_l');
const IDX_CLAVICLE_L = PEOPLE_BONES.indexOf('clavicle_l');
const IDX_UPPER_R = PEOPLE_BONES.indexOf('upperarm_r');
const IDX_LOWER_R = PEOPLE_BONES.indexOf('lowerarm_r');
const IDX_CLAVICLE_R = PEOPLE_BONES.indexOf('clavicle_r');

/** Parent bone index per PEOPLE_BONES entry (-1 for Root); the baked rig is fixed. */
const BONE_PARENT: readonly number[] = [
  -1, 0, 1, 2, 3, 4, 5, 4, 7, 8, 9, 4, 11, 12, 13, 1, 15, 16, 17, 1, 19, 20, 21,
];

/**
 * Extra arm adduction applied on top of the locomotion clips, radians. The Sam
 * clips keep the upper arms ~29 deg from vertical (A-pose-like); rotating the
 * upper arms toward the body and counter-rotating the forearms keeps hands by
 * the thighs without changing the forearm swing direction.
 */
export const ARM_HANGING_ADDUCTION_RAD = (12 * Math.PI) / 180;

const Q_LEFT = Quaternion.RotationAxis(FRONT_AXIS, -ARM_HANGING_ADDUCTION_RAD);
const Q_RIGHT = Quaternion.RotationAxis(FRONT_AXIS, ARM_HANGING_ADDUCTION_RAD);
const Q_LEFT_INV = Quaternion.RotationAxis(FRONT_AXIS, ARM_HANGING_ADDUCTION_RAD);
const Q_RIGHT_INV = Quaternion.RotationAxis(FRONT_AXIS, -ARM_HANGING_ADDUCTION_RAD);

const qDelta = new Quaternion();
const qLocal = new Quaternion();
const qWorld = new Quaternion();
const qParentWorld = new Quaternion();
const qClavicle = new Quaternion();
const qUpper = new Quaternion();
const qInv = new Quaternion();
const qConjA = new Quaternion();
const qOutA = new Quaternion();
const qOutB = new Quaternion();

/** Content-space orientation of the non-bone ancestors above Root (rest pose). */
export function contentRestPrefix(rootBone: TransformNode, content: TransformNode): Quaternion {
  const chain: Quaternion[] = [];
  let node = rootBone.parent as TransformNode | null;
  while (node && node !== content) {
    chain.push(
      node.rotationQuaternion?.clone() ??
        Quaternion.RotationYawPitchRoll(node.rotation.y, node.rotation.x, node.rotation.z),
    );
    node = node.parent as TransformNode | null;
  }
  const out = Quaternion.Identity();
  for (let i = chain.length - 1; i >= 0; i--) out.multiplyInPlace(chain[i]!);
  return out;
}

/** Appends one bone's sampled delta on top of its rest rotation to a world quat. */
function stepWorld(rig: RigBinding, rot: Float32Array, index: number, base: Quaternion): void {
  const k = index * 4;
  qDelta.set(rot[k]!, rot[k + 1]!, rot[k + 2]!, rot[k + 3]!);
  qDelta.multiplyToRef(rig.restQuats[index]!, qLocal);
  base.multiplyToRef(qLocal, qWorld);
  base.copyFrom(qWorld);
}

/** Current content-space world rotation for a bone from the rest prefix + clip deltas. */
function currentWorld(rig: RigBinding, rot: Float32Array, index: number, out: Quaternion): void {
  const parent = BONE_PARENT[index]!;
  if (parent < 0) {
    if (rig.restPrefix) out.copyFrom(rig.restPrefix);
    else out.set(0, 0, 0, 1);
  } else {
    currentWorld(rig, rot, parent, out);
  }
  stepWorld(rig, rot, index, out);
}

/** out = base^-1 * value * base, all rotations in content space. */
function conjugateInto(base: Quaternion, value: Quaternion, out: Quaternion): void {
  qInv.set(-base.x, -base.y, -base.z, base.w);
  qInv.multiplyToRef(value, qConjA);
  qConjA.multiplyToRef(base, out);
}

/**
 * Adducts the clip-driven arms in the content's front-back plane: the upper arm
 * swings toward the torso by a constant angle and the forearm counter-rotates
 * so its world swing direction is unchanged. Expects `rot` to hold raw clip
 * deltas.
 */
export function applyArmHangingCorrection(rig: RigBinding, rot: Float32Array): void {
  if (rig.restQuats.length <= IDX_LOWER_R) return;
  currentWorld(rig, rot, IDX_SPINE_03, qParentWorld);
  const sides: readonly [number, number, number, Quaternion, Quaternion][] = [
    [IDX_CLAVICLE_L, IDX_UPPER_L, IDX_LOWER_L, Q_LEFT, Q_LEFT_INV],
    [IDX_CLAVICLE_R, IDX_UPPER_R, IDX_LOWER_R, Q_RIGHT, Q_RIGHT_INV],
  ];
  for (const [clavicle, upper, lower, qUpperAdduct, qUpperUndo] of sides) {
    qClavicle.copyFrom(qParentWorld);
    stepWorld(rig, rot, clavicle, qClavicle);
    qUpper.copyFrom(qClavicle);
    stepWorld(rig, rot, upper, qUpper);

    // Adduct upper arm in world space, then re-express in the clavicle's frame.
    conjugateInto(qClavicle, qUpperAdduct, qOutA);
    const ku = upper * 4;
    qDelta.set(rot[ku]!, rot[ku + 1]!, rot[ku + 2]!, rot[ku + 3]!);
    qOutA.multiplyToRef(qDelta, qOutB);
    rot[ku] = qOutB.x;
    rot[ku + 1] = qOutB.y;
    rot[ku + 2] = qOutB.z;
    rot[ku + 3] = qOutB.w;

    // Keep the forearm's world orientation: undo the inherited upper-arm turn.
    conjugateInto(qUpper, qUpperUndo, qOutA);
    const kl = lower * 4;
    qDelta.set(rot[kl]!, rot[kl + 1]!, rot[kl + 2]!, rot[kl + 3]!);
    qOutA.multiplyToRef(qDelta, qOutB);
    rot[kl] = qOutB.x;
    rot[kl + 1] = qOutB.y;
    rot[kl + 2] = qOutB.z;
    rot[kl + 3] = qOutB.w;
  }
}
