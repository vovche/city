// Decodes the baked Sam locomotion clips (idle, walk, run) and samples local
// rotation deltas for the 23-joint MakeHuman game-engine rig. Clips are stored
// as compact base64 Float32 arrays: per frame 23 quaternions then pelvis XYZ.
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PEOPLE_BONES } from './people-bones';
import { PEOPLE_CLIPS_B64 } from './people-clips';

export { PEOPLE_BONES } from './people-bones';

export const PEOPLE_BONE_COUNT = PEOPLE_BONES.length;
const QUATS_PER_FRAME = PEOPLE_BONE_COUNT * 4;
// Packed block layout: all rotation frames (frames * 92 floats), then pelvis frames (frames * 3).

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
    const len = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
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

/** Adds the pelvis shift of one clip, times `weight`, to `out`. */
function addPelvis(key: ClipKey, timeS: number, weight: number, out: Float32Array): void {
  const data = clipData()[key];
  const { frames, durationS } = CLIP_INFO[key];
  let t = timeS % durationS;
  if (t < 0) t += durationS;
  const pos = (t / durationS) * (frames - 1);
  const i0 = Math.min(frames - 2, Math.floor(pos));
  const alpha = pos - i0;
  const a = frames * QUATS_PER_FRAME + i0 * 3;
  for (let i = 0; i < 3; i++)
    out[i]! += (data[a + i]! + (data[a + 3 + i]! - data[a + i]!) * alpha) * weight;
}

const scratchClip = new Float32Array(QUATS_PER_FRAME);

/** Adds one clip, times `weight`, to the sums in `rot`, each joint turned the shorter way. */
function addClip(
  key: ClipKey,
  timeS: number,
  weight: number,
  rot: Float32Array,
  pelvis: Float32Array,
): void {
  if (weight <= 0) return;
  sampleClipRotations(key, timeS, scratchClip);
  addPelvis(key, timeS, weight, pelvis);
  for (let k = 0; k < QUATS_PER_FRAME; k += 4) {
    const x = scratchClip[k]!;
    const y = scratchClip[k + 1]!;
    const z = scratchClip[k + 2]!;
    const w = scratchClip[k + 3]!;
    const near = rot[k]! * x + rot[k + 1]! * y + rot[k + 2]! * z + rot[k + 3]! * w;
    const share = near < 0 ? -weight : weight;
    rot[k]! += x * share;
    rot[k + 1]! += y * share;
    rot[k + 2]! += z * share;
    rot[k + 3]! += w * share;
  }
}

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
  outRot.fill(0);
  outPelvis.fill(0);
  addClip('idle', idleTimeS, idleW, outRot, outPelvis);
  addClip(walkKey, walkTimeS, walkW, outRot, outPelvis);
  addClip(runKey, runTimeS, runW, outRot, outPelvis);
  for (let k = 0; k < QUATS_PER_FRAME; k += 4) {
    const x = outRot[k]!;
    const y = outRot[k + 1]!;
    const z = outRot[k + 2]!;
    const w = outRot[k + 3]!;
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    outRot[k] = x * scale;
    outRot[k + 1] = y * scale;
    outRot[k + 2] = z * scale;
    outRot[k + 3] = w * scale;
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
