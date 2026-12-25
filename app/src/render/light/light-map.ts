// The light map of the whole town, baked once on the GPU from the height map of the package:
// red = height above the ground up to which a place lies in the shade of the sun, green = how much
// sky it sees, blue = height of the ground.
import type { HeightfieldMeta } from '../city-heightfield';
import { createProgram, FULLSCREEN_VERTEX, runFullscreen } from '../city/gl-program';

export const LIGHT_MAP_PIXELS = 2048;
const SIZE = LIGHT_MAP_PIXELS;
/** A light map made behind the game is drawn in this many frames. */
const SLICES = 32;
/** Highest thing of the town, m: so far must a ray towards a low sun look. */
const TALLEST_M = 40;
/** The first step of the ray is a pixel of the height map, each next one this much longer. */
const STEP_GROWTH = 1.04;
/** The red channel holds heights from -2 to 61.75 m. */
const RED_RANGE_M = 63.75;
const RED_BELOW_M = 2;

const BAKE = (meta: HeightfieldMeta, sun: readonly [number, number, number]): string => {
  const flat = Math.hypot(sun[0], sun[2]) || 1;
  const step = meta.width / meta.size;
  const reach = (TALLEST_M * flat) / Math.max(sun[1], 0.05);
  const steps = Math.ceil(Math.log(1 + (reach / step) * (STEP_GROWTH - 1)) / Math.log(STEP_GROWTH));
  return `#version 300 es
precision highp float;
uniform highp sampler2D uHeights;
out vec4 colour;
void main() {
  vec2 p = gl_FragCoord.xy / ${SIZE}.0;
  vec4 here = texture(uHeights, p);
  float ground = here.g * ${meta.groundRange.toFixed(3)};
  float top = -1e3;
  float d = 0.0;
  float stride = ${step.toFixed(4)};
  for (int i = 0; i < ${steps}; i++) {
    d += stride;
    stride *= ${STEP_GROWTH.toFixed(3)};
    vec2 q = p + vec2(${(sun[0] / flat / meta.width).toFixed(9)}, ${(sun[2] / flat / meta.depth).toFixed(9)}) * d;
    vec4 there = texture(uHeights, q);
    top = max(top, there.g * ${meta.groundRange.toFixed(3)}
      + there.r * ${(255 * meta.heightScale).toFixed(3)} - ${(sun[1] / flat).toFixed(5)} * d);
  }
  float shade = clamp(top - ground, ${(-RED_BELOW_M).toFixed(1)}, ${(RED_RANGE_M - RED_BELOW_M).toFixed(2)});
  colour = vec4((shade + ${RED_BELOW_M.toFixed(1)}) / ${RED_RANGE_M}, here.a, here.g, 1.0);
}`;
};

function createMap(gl: WebGL2RenderingContext, levels: number): WebGLTexture {
  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, SIZE, SIZE);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return map;
}

export function bakeLightMap(
  gl: WebGL2RenderingContext,
  heights: WebGLTexture,
  meta: HeightfieldMeta,
  sun: readonly [number, number, number],
): WebGLTexture {
  const map = createMap(gl, Math.log2(SIZE) + 1);
  runFullscreen(gl, BAKE(meta, sun), { target: map, width: SIZE, height: SIZE }, program => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, heights);
    gl.uniform1i(gl.getUniformLocation(program, 'uHeights'), 0);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.generateMipmap(gl.TEXTURE_2D);
  return map;
}

export interface LightMapBaker {
  readonly sun: readonly [number, number, number];
  done(): boolean;
  /** Draws one slice; nothing while the program links. */
  step(): void;
  /** Puts the finished picture into a light map and builds its levels. */
  copyTo(lightMap: WebGLTexture): void;
  dispose(): void;
}

/** The same bake behind the running game: the program links aside, a slice per frame. */
export function createLightMapBaker(
  gl: WebGL2RenderingContext,
  heights: WebGLTexture,
  meta: HeightfieldMeta,
  sun: readonly [number, number, number],
): LightMapBaker {
  const program = createProgram(gl, {
    name: 'light map',
    vertex: FULLSCREEN_VERTEX,
    fragment: BAKE(meta, sun),
    units: { uHeights: 0 },
  });
  const map = createMap(gl, 1);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const vertices = gl.createVertexArray();
  const rows = SIZE / SLICES;
  let slice = 0;

  return {
    sun,
    done: () => slice >= SLICES,
    step() {
      if (slice >= SLICES || !program.ready()) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, SIZE, SIZE);
      for (const state of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.STENCIL_TEST])
        gl.disable(state);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, slice * rows, SIZE, rows);
      gl.colorMask(true, true, true, true);
      gl.useProgram(program.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, heights);
      gl.bindVertexArray(vertices);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      slice++;
    },
    copyTo(lightMap) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lightMap);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, SIZE, SIZE);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    },
    dispose() {
      gl.deleteFramebuffer(frame);
      gl.deleteVertexArray(vertices);
      gl.deleteTexture(map);
      gl.deleteProgram(program.program);
    },
  };
}
