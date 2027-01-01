// Where asphalt, slabs and trodden earth end around the player, as a picture seen from above. It is
// drawn from the pages themselves and then blurred, so that a value tells how far away an edge is:
// ribbons that overlap at a junction, the lawn beside them and rounded corners all agree.
import type { CullView } from '../page-cull';
import { sidePlanes } from '../page-view';
import { FULLSCREEN_VERTEX, createProgram, type GlProgram } from '../gl-program';

/** Metres per pixel, and the spread of the blur (one sigma) in pixels. */
export const EDGE_TEXEL_M = 0.4;
const BLUR_TEXELS = 1.35;
/** Distances up to about twice this can be read back, m. */
export const EDGE_BLUR_M = BLUR_TEXELS * EDGE_TEXEL_M;
/** Drawn again when the player is this far from its middle, m. */
const STALE_M = 16;
const SAMPLES = 4;
/** The map looks from this far above the player's eye, m. */
export const EDGE_ABOVE_M = 300;

/** Nine weights, two at a time through the filter of the sampler. */
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uStep;
out vec4 value;
float share(float at) { return exp(-0.5 * at * at / ${(BLUR_TEXELS ** 2).toFixed(4)}); }
void main() {
  vec2 q = gl_FragCoord.xy / vec2(textureSize(uFrom, 0));
  float weight = share(0.0);
  value = weight * textureLod(uFrom, q, 0.0);
  for (float at = 1.0; at < 4.0; at += 2.0) {
    float w = share(at) + share(at + 1.0);
    vec2 aside = uStep * (at + share(at + 1.0) / w);
    value += w * (textureLod(uFrom, q + aside, 0.0) + textureLod(uFrom, q - aside, 0.0));
    weight += 2.0 * w;
  }
  value /= weight;
}`;

export type CoverView = CullView & { readonly projection: Float32Array };

export interface EdgeMap {
  /** r: asphalt, g: slabs, b: trodden earth; shares of the place around a pixel. */
  readonly texture: WebGLTexture;
  /** x0, z0, 1 / size, 1 once it is drawn. */
  readonly window: Float32Array;
  /** Height of the player's eye when it was drawn, m. */
  readonly eyeM: number;
  /** Half of the side of the square around the player that is always inside, m. */
  readonly reachM: number;
  /** Draws it if it is stale; `draw` renders what lies on the ground in its colours. */
  update(eye: ArrayLike<number>, revision: number, draw: (view: CoverView) => void): boolean;
  dispose(): void;
}

export function createEdgeMap(gl: WebGL2RenderingContext, size: number): EdgeMap {
  const side = size * EDGE_TEXEL_M;
  const makeTexture = (levels: number): WebGLTexture => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    return texture;
  };
  const makeTarget = (texture: WebGLTexture): WebGLFramebuffer => {
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return target;
  };
  const texture = makeTexture(Math.log2(size) + 1);
  const half = makeTexture(1);
  const targets = [makeTarget(texture), makeTarget(half)] as const;

  const drawn = gl.createFramebuffer();
  const colour = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
  for (const [buffer, format, place] of [
    [colour, gl.RGBA8, gl.COLOR_ATTACHMENT0],
    [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ] as const) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, format, size, size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, buffer);
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const blur: GlProgram = createProgram(gl, {
    name: 'edge blur',
    vertex: FULLSCREEN_VERTEX,
    fragment: BLUR,
    units: { uFrom: 0 },
  });
  const empty = gl.createVertexArray();
  const window = new Float32Array(4);
  const view = {
    eye: new Float64Array(3),
    planes: new Float64Array(16),
    smallReach: 0,
    reachPerMetre: Infinity,
    projection: new Float32Array(16),
  };
  // Seen from above, north up; the depth of a pixel is only the level of its layer.
  view.projection[0] = view.projection[9] = 2 / side;
  view.projection[15] = 1;
  let drawnRevision = -1;

  function soften(from: WebGLTexture, to: WebGLFramebuffer, dx: number, dy: number): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform2f(blur.uniform('uStep'), dx / size, dy / size);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    texture,
    window,
    get eyeM() {
      return view.eye[1]! - EDGE_ABOVE_M;
    },
    reachM: side / 2 - STALE_M - 4 * EDGE_TEXEL_M,
    update(eye, revision, draw) {
      const off = Math.hypot(eye[0]! - view.eye[0]!, eye[2]! - view.eye[2]!);
      if ((revision === drawnRevision && off <= STALE_M) || !blur.ready()) return false;
      drawnRevision = revision;
      // Whole pixels: a stripe on the road falls on the same samples whenever it is drawn.
      for (const k of [0, 2])
        view.eye[k] = Math.round(eye[k]! / (EDGE_TEXEL_M * 8)) * EDGE_TEXEL_M * 8;
      view.eye[1] = eye[1]! + EDGE_ABOVE_M;
      sidePlanes(view.projection, view.eye, view.planes);
      window.set([view.eye[0]! - side / 2, view.eye[2]! - side / 2, 1 / side, 1]);

      gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
      gl.viewport(0, 0, size, size);
      for (const state of [gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST])
        gl.disable(state);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      draw(view);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets[0]);
      gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(blur.program);
      gl.bindVertexArray(empty);
      gl.activeTexture(gl.TEXTURE0);
      soften(texture, targets[1], 1, 0);
      soften(half, targets[0], 0, 1);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.enable(gl.DEPTH_TEST);
      return true;
    },
    dispose() {
      for (const target of [...targets, drawn]) gl.deleteFramebuffer(target);
      for (const buffer of [colour, depth]) gl.deleteRenderbuffer(buffer);
      for (const each of [texture, half]) gl.deleteTexture(each);
      gl.deleteVertexArray(empty);
      gl.deleteProgram(blur.program);
    },
  };
}
