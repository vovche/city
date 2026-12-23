// Decodes the baked Sam locomotion clips (idle, walk, run) and samples local
// rotation deltas for the 23-joint MakeHuman game-engine rig. Clips are stored
// as compact base64 Float32 arrays: per frame 23 quaternions then pelvis XYZ.
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PEOPLE_CLIPS_B64 } from './people-clips';

export const PEOPLE_BONE_COUNT = 23;
const QUATS_PER_FRAME = PEOPLE_BONE_COUNT * 4;
// Packed block layout: all rotation frames (frames * 92 floats), then pelvis frames (frames * 3).

export const PEOPLE_BONES = [
  'Root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'ball_r',
] as const;

export type ClipKey = 'idle' | 'walk' | 'run';

/** Key counts include the duplicated loop endpoint (frames - 1 intervals). */
const CLIP_INFO: Record<ClipKey, { frames: number; durationS: number }> = {
  idle: { frames: 61, durationS: 6 },
  walk: { frames: 61, durationS: 2 },
  run: { frames: 41, durationS: 4 / 3 },
};

type ClipData = Float32Array;

let decoded: Record<ClipKey, ClipData> | null = null;

function decodeBase64(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const floats = new Float32Array(bytes.length / 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < floats.length; i++) floats[i] = view.getFloat32(i * 4, true);
  return floats;
}

export function clipData(): Record<ClipKey, ClipData> {
  if (decoded) return decoded;
  decoded = {
    idle: decodeBase64(PEOPLE_CLIPS_B64.idle),
    walk: decodeBase64(PEOPLE_CLIPS_B64.walk),
    run: decodeBase64(PEOPLE_CLIPS_B64.run),
  };
  return decoded;
}

/** Samples one clip at `timeS` into 92 quaternion floats (deltas, relative to rest). */
export function sampleClipRotations(key: ClipKey, timeS: number, out: Float32Array): void {
  const data = clipData()[key];
  const { frames, durationS } = CLIP_INFO[key];
  let t = timeS % durationS;
  if (t < 0) t += durationS;
  const pos = (t / durationS) * (frames - 1);
  const i0 = Math.min(frames - 2, Math.floor(pos));
  const alpha = pos - i0;
  const a = i0 * QUATS_PER_FRAME;
  const b = (i0 + 1) * QUATS_PER_FRAME;
  for (let k = 0; k < QUATS_PER_FRAME; k += 4) {
    const ax = data[a + k]!;
    const ay = data[a + k + 1]!;
    const az = data[a + k + 2]!;
    const aw = data[a + k + 3]!;
    let bx = data[b + k]!;
    let by = data[b + k + 1]!;
    let bz = data[b + k + 2]!;
    let bw = data[b + k + 3]!;
    if (ax * bx + ay * by + az * bz + aw * bw < 0) {
      bx = -bx;
      by = -by;
      bz = -bz;
      bw = -bw;
    }
    let x = ax + (bx - ax) * alpha;
    let y = ay + (by - ay) * alpha;
    let z = az + (bz - az) * alpha;
    let w = aw + (bw - aw) * alpha;
    const len = Math.hypot(x, y, z, w) || 1;
    x /= len;
    y /= len;
    z /= len;
    w /= len;
    out[k] = x;
    out[k + 1] = y;
    out[k + 2] = z;
    out[k + 3] = w;
  }
}

function pelvisAt(key: ClipKey, timeS: number): [number, number, number] {
  const data = clipData()[key];
  const { frames, durationS } = CLIP_INFO[key];
  let t = timeS % durationS;
  if (t < 0) t += durationS;
  const pos = (t / durationS) * (frames - 1);
  const i0 = Math.min(frames - 2, Math.floor(pos));
  const alpha = pos - i0;
  const pelvisBase = frames * QUATS_PER_FRAME;
  const a = pelvisBase + i0 * 3;
  const b = pelvisBase + (i0 + 1) * 3;
  return [
    data[a]! + (data[b]! - data[a]!) * alpha,
    data[a + 1]! + (data[b + 1]! - data[a + 1]!) * alpha,
    data[a + 2]! + (data[b + 2]! - data[a + 2]!) * alpha,
  ];
}

const scratchIdle = new Float32Array(QUATS_PER_FRAME);
const scratchWalk = new Float32Array(QUATS_PER_FRAME);
const scratchRun = new Float32Array(QUATS_PER_FRAME);

/**
 * Blends idle, walk and run clips by weights (walkWeight + runWeight <= 1) into
 * `outRot` (92 floats) and `outPelvis` (3 floats, metres before body scaling).
 */
export function sampleLocomotion(
  idleTimeS: number,
  walkKey: ClipKey,
  walkTimeS: number,
  walkWeight: number,
  runKey: ClipKey,
  runTimeS: number,
  runWeight: number,
  outRot: Float32Array,
  outPelvis: Float32Array,
): void {
  const walkW = Math.min(1, Math.max(0, walkWeight));
  const runW = Math.min(1 - walkW, Math.max(0, runWeight));
  const idleW = 1 - walkW - runW;
  sampleClipRotations('idle', idleTimeS, scratchIdle);
  if (walkW > 0) sampleClipRotations(walkKey, walkTimeS, scratchWalk);
  if (runW > 0) sampleClipRotations(runKey, runTimeS, scratchRun);
  const idlePelvis = pelvisAt('idle', idleTimeS);
  const walkPelvis = walkW > 0 ? pelvisAt(walkKey, walkTimeS) : idlePelvis;
  const runPelvis = runW > 0 ? pelvisAt(runKey, runTimeS) : idlePelvis;
  for (let k = 0; k < QUATS_PER_FRAME; k += 4) {
    let x = scratchIdle[k]! * idleW;
    let y = scratchIdle[k + 1]! * idleW;
    let z = scratchIdle[k + 2]! * idleW;
    let w = scratchIdle[k + 3]! * idleW;
    if (walkW > 0) {
      const sign =
        x * scratchWalk[k]! +
          y * scratchWalk[k + 1]! +
          z * scratchWalk[k + 2]! +
          w * scratchWalk[k + 3]! <
        0
          ? -1
          : 1;
      x += scratchWalk[k]! * walkW * sign;
      y += scratchWalk[k + 1]! * walkW * sign;
      z += scratchWalk[k + 2]! * walkW * sign;
      w += scratchWalk[k + 3]! * walkW * sign;
    }
    if (runW > 0) {
      const sign =
        x * scratchRun[k]! +
          y * scratchRun[k + 1]! +
          z * scratchRun[k + 2]! +
          w * scratchRun[k + 3]! <
        0
          ? -1
          : 1;
      x += scratchRun[k]! * runW * sign;
      y += scratchRun[k + 1]! * runW * sign;
      z += scratchRun[k + 2]! * runW * sign;
      w += scratchRun[k + 3]! * runW * sign;
    }
    const len = Math.hypot(x, y, z, w) || 1;
    outRot[k] = x / len;
    outRot[k + 1] = y / len;
    outRot[k + 2] = z / len;
    outRot[k + 3] = w / len;
  }
  for (let i = 0; i < 3; i++) {
    outPelvis[i] = idlePelvis[i]! * idleW + walkPelvis[i]! * walkW + runPelvis[i]! * runW;
  }
}

export interface RigBinding {
  nodes: TransformNode[];
  restQuats: Quaternion[];
  restPos: Vector3[];
  /** Orientation of non-bone ancestors above Root at rest (content-local). */
  restPrefix?: Quaternion;
}

/** Applies sampled deltas (local rotation delta * rest, pelvis translation) to bones. */
export function applyRigPose(
  rig: RigBinding,
  rot: Float32Array,
  pelvis: Float32Array,
  pelvisScale: number,
): void {
  for (let i = 0; i < rig.nodes.length; i++) {
    const node = rig.nodes[i]!;
    const k = i * 4;
    const q = node.rotationQuaternion ?? (node.rotationQuaternion = new Quaternion());
    q.set(rot[k]!, rot[k + 1]!, rot[k + 2]!, rot[k + 3]!);
    q.multiplyInPlace(rig.restQuats[i]!);
  }
  const pelvisIndex = 1; // PEOPLE_BONES: Root, pelvis
  const pelvisNode = rig.nodes[pelvisIndex];
  if (pelvisNode && pelvis.length >= 3) {
    const rest = rig.restPos[pelvisIndex]!;
    pelvisNode.position.set(
      rest.x + pelvis[0]! * pelvisScale,
      rest.y + pelvis[1]! * pelvisScale,
      rest.z + pelvis[2]! * pelvisScale,
    );
  }
}
