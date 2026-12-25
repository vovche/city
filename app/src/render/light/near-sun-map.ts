// Shadows of the sun around the player: one depth picture of the town seen from the sun. It is
// drawn again only when the player has left the middle of it or the town has changed.
import { sidePlanes } from '../city/page-view';
import type { CullView } from '../city/page-cull';

/** Half of the width it covers, and how far it looks up and down the light, m. */
const REACH_M = 110;
const DEPTH_M = 300;
export const SUN_MAP_DEPTH_M = 2 * DEPTH_M;
/** Things of this height at its rim are still in it, m. */
const TALL_M = 25;
/** The middle lies this high above the ground, m: the player may be in a plane. */
const MIDDLE_M = 3;
/** It sits ahead of the player by this share of its reach. */
const AHEAD = 0.55;
/** Farther from the middle than this it is drawn again, m. */
const STALE_M = 14;
const SLOPE_BIAS = 2;
const STEP_BIAS = 4;

export interface NearSunMap {
  readonly texture: WebGLTexture;
  /** Projection of positions relative to the present eye. */
  readonly projection: Float32Array;
  /** Draws the map if it is stale; `draw` renders the depth of what `view` sees. */
  update(
    eye: ArrayLike<number>,
    forward: ArrayLike<number>,
    ground: number,
    revision: number,
    draw: (view: CullView & { projection: Float32Array }) => void,
  ): boolean;
  /** The sun stands elsewhere: the map is drawn anew from there. */
  setSun(sun: readonly [number, number, number]): void;
  dispose(): void;
}

export function createNearSunMap(
  gl: WebGL2RenderingContext,
  size: number,
  towards: readonly [number, number, number],
): NearSunMap {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  for (const [name, value] of [
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /** Axes of the light: right, up, towards the sun. */
  const axesOf = (sun: readonly [number, number, number]) => {
    const flat = Math.hypot(sun[0], sun[2]) || 1;
    const right = [sun[2] / flat, 0, -sun[0] / flat] as const;
    const up = [
      sun[1] * right[2] - sun[2] * right[1],
      sun[2] * right[0] - sun[0] * right[2],
      sun[0] * right[1] - sun[1] * right[0],
    ] as const;
    // The low sun of the evening sees the ground almost edge on: less height, finer pixels.
    const reachUp = Math.min(REACH_M, REACH_M * sun[1] + TALL_M * flat);
    const axes = [
      right.map(v => v / REACH_M),
      up.map(v => v / reachUp),
      sun.map(v => -v / DEPTH_M),
    ];
    return { right, up, reachUp, axes };
  };
  let light = axesOf(towards);
  /** Moves a point to whole pixels of the map, so that edges of shadows stand still. */
  const snap = (point: Float64Array): void => {
    for (const [axis, reach] of [
      [light.right, REACH_M],
      [light.up, light.reachUp],
    ] as const) {
      const pixel = (2 * reach) / size;
      const at = point[0]! * axis[0] + point[1]! * axis[1] + point[2]! * axis[2];
      const move = Math.round(at / pixel) * pixel - at;
      for (let k = 0; k < 3; k++) point[k] = point[k]! + move * axis[k]!;
    }
  };
  const wanted = new Float64Array(3);
  const middle = new Float64Array(3);
  const projection = new Float32Array(16);
  let drawnRevision = -1;

  /** Row by row dot products with the axes, and the middle of the map in the middle of the clip. */
  const place = (origin: ArrayLike<number>, out: Float32Array): void => {
    for (let row = 0; row < 3; row++) {
      let move = 0;
      for (let k = 0; k < 3; k++) {
        out[k * 4 + row] = light.axes[row]![k]!;
        move += light.axes[row]![k]! * (origin[k]! - middle[k]!);
      }
      out[12 + row] = move;
    }
    out[15] = 1;
  };
  const view = {
    eye: new Float64Array(3),
    planes: new Float64Array(16),
    smallReach: REACH_M * 2,
    reachPerMetre: Infinity,
    projection: new Float32Array(16),
  };

  return {
    texture,
    projection,
    update(eye, forward, ground, revision, draw) {
      const ahead = (REACH_M * AHEAD) / (Math.hypot(forward[0]!, forward[2]!) || 1);
      wanted[0] = eye[0]! + forward[0]! * ahead;
      wanted[1] = ground + MIDDLE_M;
      wanted[2] = eye[2]! + forward[2]! * ahead;
      const off = Math.hypot(
        wanted[0] - middle[0]!,
        wanted[1] - middle[1]!,
        wanted[2] - middle[2]!,
      );
      const stale = revision !== drawnRevision || off > STALE_M;
      if (stale) {
        drawnRevision = revision;
        snap(wanted);
        middle.set(wanted);
        view.eye.set(wanted);
        place(wanted, view.projection);
        sidePlanes(view.projection, view.eye, view.planes);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.viewport(0, 0, size, size);
        gl.disable(gl.SCISSOR_TEST);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(SLOPE_BIAS, STEP_BIAS);
        draw(view);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      place(eye, projection);
      return stale;
    },
    setSun(sun) {
      light = axesOf(sun);
      drawnRevision = -1;
    },
    dispose() {
      gl.deleteFramebuffer(target);
      gl.deleteTexture(texture);
    },
  };
}
