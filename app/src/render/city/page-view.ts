// What the camera of the game means to the city pass: matrices around the eye, planes, reaches.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { CullView } from './page-cull';

/** Pieces that span fewer pixels than this are left out. */
const SMALLEST_PIXELS = 2.5;

export interface PageView extends CullView {
  /** Clip space of positions relative to the eye. */
  readonly viewProjection: Float32Array;
  readonly fromClip: Float32Array;
  readonly right: Float64Array;
  readonly up: Float64Array;
  readonly forward: Float64Array;
  /** Depth between neighbouring pixels of a surface seen edge on, at distance 1 (page-vertex.ts). */
  depthPerPixel: number;
}

export const createPageView = (): PageView => ({
  eye: new Float64Array(3),
  planes: new Float64Array(16),
  viewProjection: new Float32Array(16),
  fromClip: new Float32Array(16),
  right: new Float64Array(3),
  up: new Float64Array(3),
  forward: new Float64Array(3),
  smallReach: 0,
  reachPerMetre: 0,
  depthPerPixel: 0,
});

/** Product of two column-major matrices, `a` applied last. */
export function multiply(a: ArrayLike<number>, b: ArrayLike<number>, out: Float32Array): void {
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[column * 4 + k]!;
      out[column * 4 + row] = sum;
    }
}

/** The four side planes of a matrix that takes positions relative to `eye`, in the world. */
export function sidePlanes(m: ArrayLike<number>, eye: ArrayLike<number>, out: Float64Array): void {
  for (let p = 0; p < 4; p++) {
    const axis = p >> 1;
    const sign = p & 1 ? -1 : 1;
    const o = p * 4;
    for (let k = 0; k < 4; k++) out[o + k] = m[k * 4 + 3]! + sign * m[k * 4 + axis]!;
    out[o + 3] = out[o + 3]! - out[o]! * eye[0]! - out[o + 1]! * eye[1]! - out[o + 2]! * eye[2]!;
  }
}

const around = new Float32Array(16);

/** Reads the camera; `height` is the height of the picture in pixels. */
export function readCamera(view: PageView, camera: Camera, height: number): void {
  const at = camera.globalPosition;
  view.eye[0] = at.x;
  view.eye[1] = at.y;
  view.eye[2] = at.z;
  const toView = camera.getViewMatrix().m;
  // The same turn without the move: positions already count from the eye.
  for (let i = 0; i < 16; i++) around[i] = toView[i]!;
  around[12] = around[13] = around[14] = 0;
  const projection = camera.getProjectionMatrix().m;
  multiply(projection, around, view.viewProjection);
  sidePlanes(view.viewProjection, view.eye, view.planes);
  for (let k = 0; k < 3; k++) {
    view.right[k] = around[k * 4]!;
    view.up[k] = around[k * 4 + 1]!;
    view.forward[k] = -around[k * 4 + 2]!;
  }
  // Back from the far plane to directions, for the sky.
  const sx = projection[0]!;
  const sy = projection[5]!;
  for (let k = 0; k < 3; k++) {
    view.fromClip[k] = view.right[k]! / sx;
    view.fromClip[4 + k] = view.up[k]! / sy;
    view.fromClip[8 + k] = 0;
    view.fromClip[12 + k] = view.forward[k]!;
  }
  view.fromClip[15] = 1;
  const pixels = (sy * height) / 2;
  view.reachPerMetre = pixels / SMALLEST_PIXELS;
  const { minZ, maxZ } = camera;
  view.depthPerPixel = (2 * minZ * maxZ) / (maxZ - minZ) / pixels;
}
