// The lamp map: light of all street lamps around the player seen from above, one soft disc per
// lamp, drawn on the GPU. The two windows of lamps are drawn again only when the player has moved
// on or a lamp fell; the small window with the headlights of other cars follows them.
import type { HeightfieldMeta } from '../city-heightfield';
import { createProgram } from '../city/gl-program';
import {
  CAR_WINDOW,
  FAR_WINDOW,
  LAMP_HEIGHT_M,
  NEAR_WINDOW_M,
  OFFSET_RANGE_M,
  STORED_SHARE,
} from './lamp-glsl';

/** Side of the near window, pixels; the atlas is this wide and one and a half times as high. */
export const LAMP_MAP_PIXELS = { full: 1024, lean: 768 } as const;
/** The middle moves in steps of whole pixels of every window, m: pools must not shimmer. */
export const SNAP_M = 24;
/** Farther from the wished middle than this the map is drawn again, m. */
const STALE_M = 30;
/** Numbers per light: x, z, reach m, strength, whiteness 0..1, hidden by houses 0 or 1. */
export const DISC_FLOATS = 6;
/** Numbers per car: x, z of its front, direction x, z, strength. */
export const BEAM_FLOATS = 5;
export const MOST_BEAMS = 12;
const BEAM_AHEAD_M = 26;
const BEAM_HALF_WIDTH_M = 8;

const f = (value: number): string => value.toFixed(5);
const CORNER = 'vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0';
const PACK = `
/** Sums of light, so that lamps can be added: strength, offset to the lamp, whiteness. */
vec4 packed(float light, vec2 toLamp, float white) {
  vec2 share = clamp(toLamp / ${f(OFFSET_RANGE_M)} * 0.5 + 0.5, 0.0, 1.0);
  return light * ${f(STORED_SHARE)} * vec4(1.0, share, white);
}`;

const DISC_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aDisc;
layout(location = 1) in vec2 aMore;
uniform vec3 uWindow; // middle, half of the side
out vec2 vFrom;       // from the lamp, m
out vec4 vDisc;
out vec2 vMore;
void main() {
  vFrom = (${CORNER}) * aDisc.z;
  vDisc = aDisc;
  vMore = aMore;
  gl_Position = vec4((aDisc.xy + vFrom - uWindow.xy) / uWindow.z, 0.0, 1.0);
}`;

const STEPS = 10;
const discFragment = (meta: HeightfieldMeta): string => `#version 300 es
precision highp float;
uniform highp sampler2D uHeights;
in vec2 vFrom;
in vec4 vDisc;
in vec2 vMore;
out vec4 colour;
${PACK}
/** Share of the lamp that no house hides from the ground. */
float unhidden(float far) {
  float blocked = 0.0;
  for (int i = 1; i < ${STEPS}; i++) {
    float t = float(i) / ${STEPS}.0;
    vec2 p = vDisc.xy + vFrom * t;
    float house = textureLod(uHeights, (p - vec2(${f(meta.x0)}, ${f(meta.z0)})) / vec2(${f(meta.width)}, ${f(meta.depth)}), 0.0).r * ${f(255 * meta.heightScale)};
    // Houses are blurred in the height map: next to the lamp and to the lit place they do not count.
    float sure = smoothstep(1.0, 4.5, far * t) * smoothstep(1.0, 4.5, far * (1.0 - t));
    blocked = max(blocked, sure * smoothstep(0.2, 2.2, house - ${f(LAMP_HEIGHT_M)} * (1.0 - t)));
  }
  return 1.0 - blocked;
}
void main() {
  float far = length(vFrom);
  float rim = 1.0 - (far * far) / (vDisc.z * vDisc.z);
  if (rim <= 0.0) discard;
  float across = far / ${f(LAMP_HEIGHT_M)};
  // A street lamp throws more light to the sides than down, up to its shade.
  float throws = 1.0 + 0.35 * smoothstep(0.3, 1.7, across) - 0.35 * smoothstep(2.6, 5.0, across);
  float light = vDisc.w * throws / (1.0 + across * across) * rim * rim;
  if (vMore.y > 0.5) light *= unhidden(far);
  colour = packed(light, -vFrom, vMore.x);
}`;

const BEAM_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aCar;
layout(location = 1) in float aStrength;
uniform vec3 uWindow;
out vec2 vAt; // to the right of the car and ahead of it, m
out vec3 vCar;
void main() {
  vec2 corner = ${CORNER};
  vAt = vec2(corner.x * ${f(BEAM_HALF_WIDTH_M)}, (corner.y * 0.5 + 0.5) * ${f(BEAM_AHEAD_M)});
  vCar = vec3(aCar.zw, aStrength);
  vec2 p = aCar.xy + aCar.zw * vAt.y + vec2(-aCar.w, aCar.z) * vAt.x;
  gl_Position = vec4((p - uWindow.xy) / uWindow.z, 0.0, 1.0);
}`;
const BEAM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec3 vCar;
out vec4 colour;
${PACK}
void main() {
  float ahead = vAt.y;
  float wide = vAt.x / (0.9 + 0.2 * ahead);
  float end = 1.0 - ahead / ${f(BEAM_AHEAD_M)};
  float side = 1.0 - abs(vAt.x) / ${f(BEAM_HALF_WIDTH_M)};
  float light = vCar.z * exp(-wide * wide) * smoothstep(0.1, 4.0, ahead) * end
    * smoothstep(0.0, 0.3, side) / (1.0 + 0.004 * ahead * ahead);
  vec2 from = vCar.xy * (ahead + 1.0) + vec2(-vCar.y, vCar.x) * vAt.x;
  colour = packed(light, -from, 1.0);
}`;

export interface LampMap {
  /** World x, z of the corner of the near window, 1 / side: the first three of `uLamps`. */
  readonly place: readonly [number, number, number];
  /** False until the programs are linked. */
  ready(): boolean;
  /** All lights of the town, `DISC_FLOATS` each. */
  setLights(discs: Float32Array): void;
  /** Draws the lamps anew when the wished middle has gone too far or the lights changed. */
  update(x: number, z: number): boolean;
  /** Draws the headlights of `count` cars, `BEAM_FLOATS` each. */
  drawBeams(cars: Float32Array, count: number): void;
  dispose(): void;
}

interface Batch {
  vertices: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
}

function createBatch(gl: WebGL2RenderingContext, floats: number): Batch {
  const vertices = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [place, size, at] of [
    [0, 4, 0],
    [1, floats - 4, 16],
  ] as const) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, floats * 4, at);
    gl.vertexAttribDivisor(place, 1);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return { vertices, buffer };
}

/** Half floats where the device can draw them, else eight bits: the numbers mean the same. */
function createTarget(gl: WebGL2RenderingContext, side: number) {
  const target = gl.createFramebuffer();
  if (!target) return null;
  for (const format of [gl.RGBA16F, gl.RGBA8]) {
    const texture = gl.createTexture();
    if (!texture) continue;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, side, side * 1.5);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (whole) return { texture, target };
    gl.deleteTexture(texture);
  }
  gl.deleteFramebuffer(target);
  return null;
}

/** Call everything between two frames, inside `context.raw`. */
export function createLampMap(
  gl: WebGL2RenderingContext,
  side: number,
  heights: WebGLTexture,
  meta: HeightfieldMeta,
  show: (texture: WebGLTexture) => void,
): LampMap {
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('EXT_color_buffer_half_float');
  let atlas: ReturnType<typeof createTarget> | undefined;
  const disc = createProgram(gl, {
    name: 'lamp disc',
    vertex: DISC_VERTEX,
    fragment: discFragment(meta),
    units: { uHeights: 0 },
  });
  const beam = createProgram(gl, {
    name: 'car beam',
    vertex: BEAM_VERTEX,
    fragment: BEAM_FRAGMENT,
  });
  const discs = createBatch(gl, DISC_FLOATS);
  const beams = createBatch(gl, BEAM_FLOATS);
  gl.bindBuffer(gl.ARRAY_BUFFER, beams.buffer);
  gl.bufferData(gl.ARRAY_BUFFER, MOST_BEAMS * BEAM_FLOATS * 4, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  const place: [number, number, number] = [0, 0, 1 / NEAR_WINDOW_M];
  let middleX = Infinity;
  let middleZ = Infinity;
  let lights = 0;
  let stale = true;
  let beamsShown = false;

  /** Clears one window of the atlas and makes everything drawn land in it. */
  function open(program: WebGLProgram, window: WebGLUniformLocation | null, scale: number): void {
    const half = side / 2;
    if (scale === 1) gl.viewport(0, 0, side, side);
    else gl.viewport(scale === FAR_WINDOW ? 0 : half, side, half, half);
    if (scale === 1) gl.scissor(0, 0, side, side);
    else gl.scissor(scale === FAR_WINDOW ? 0 : half, side, half, half);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform3f(window, middleX, middleZ, (NEAR_WINDOW_M * scale) / 2);
  }

  function begin(): boolean {
    // Keep the renderer's black pixel through daylight. The first lit frame
    // fills the atlas before any street or car can sample it.
    if (atlas === undefined) {
      atlas = createTarget(gl, side);
      if (atlas) show(atlas.texture);
      else console.warn('No renderable format for the lamp map');
    }
    if (!atlas) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, atlas.target);
    for (const state of [gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(state);
    gl.enable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.colorMask(true, true, true, true);
    return true;
  }

  function end(): void {
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  return {
    place,
    ready: () => [disc.ready(), beam.ready()].every(Boolean),
    setLights(numbers) {
      gl.bindBuffer(gl.ARRAY_BUFFER, discs.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      lights = numbers.length / DISC_FLOATS;
      stale = true;
    },
    update(x, z) {
      if (!stale && Math.hypot(x - middleX, z - middleZ) < STALE_M) return false;
      if (!begin()) return false;
      stale = false;
      middleX = Math.round(x / SNAP_M) * SNAP_M;
      middleZ = Math.round(z / SNAP_M) * SNAP_M;
      place[0] = middleX - NEAR_WINDOW_M / 2;
      place[1] = middleZ - NEAR_WINDOW_M / 2;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, heights);
      gl.bindVertexArray(discs.vertices);
      for (const scale of [1, FAR_WINDOW]) {
        open(disc.program, disc.uniform('uWindow'), scale);
        if (lights) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lights);
      }
      end();
      return true;
    },
    drawBeams(cars, count) {
      if (!count && !beamsShown) return;
      if (!begin()) return;
      beamsShown = count > 0;
      open(beam.program, beam.uniform('uWindow'), CAR_WINDOW);
      if (count) {
        gl.bindBuffer(gl.ARRAY_BUFFER, beams.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cars, 0, count * BEAM_FLOATS);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.bindVertexArray(beams.vertices);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      end();
    },
    dispose() {
      for (const { vertices, buffer } of [discs, beams]) {
        gl.deleteVertexArray(vertices);
        gl.deleteBuffer(buffer);
      }
      for (const { program } of [disc, beam]) gl.deleteProgram(program);
      if (atlas) {
        gl.deleteFramebuffer(atlas.target);
        gl.deleteTexture(atlas.texture);
      }
    },
  };
}
