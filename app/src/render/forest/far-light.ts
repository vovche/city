// What houses and hills do to the light of every single tree, read once from the light map of the
// town, and what the crowns do to the light map in return. Both run once, after the plants came.
import type { CityContext } from '../city/city-layer';
import { runFullscreen } from '../city/gl-program';
import { FRAME_GLSL } from '../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../light/light-glsl';
import { CROWN_MAP_SIZE, CROWN_STEP_M } from './crown-map';
import { GROUND_STEP_M, PLACE_STEP_M, RECORDS_WIDE, type FarRecords } from './far-records';

/** Range of the red channel, as in the light map, m. */
export const LIGHT_HEIGHTS_M = 63.75;
export const LIGHT_HEIGHTS_FROM_M = 2;

const PLANT_LIGHT = ({ x0, z0 }: FarRecords): string => `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uPlants;
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
void main() {
  uvec4 r = texelFetch(uPlants, ivec2(gl_FragCoord.xy), 0);
  vec3 foot = vec3(float(r.x & 0x1ffffu) * ${PLACE_STEP_M} + ${x0.toFixed(1)},
    float(r.z & 0xffffu) * ${GROUND_STEP_M}, float(r.y & 0x1ffffu) * ${PLACE_STEP_M} + ${z0.toFixed(1)});
  Site s = siteAt(foot + vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 0.0));
  vec2 q = abs((foot.xz - uMap.xy) * uMap.z - 0.5);
  float outside = step(0.5, max(q.x, q.y));
  float shade = (s.shadowTop + ${LIGHT_HEIGHTS_FROM_M.toFixed(1)}) / ${LIGHT_HEIGHTS_M};
  colour = vec4(mix(clamp(shade, 0.0, 1.0), 0.0, outside), mix(s.open, 1.0, outside), 0.0, 1.0);
}`;

/** One pixel per plant, in the order of the records. */
export function bakePlantLight(
  { gl, frame }: CityContext,
  far: FarRecords,
  plants: WebGLTexture,
  lightMap: WebGLTexture,
  into?: WebGLTexture,
): WebGLTexture {
  const height = far.words.length / 4 / RECORDS_WIDE;
  const texture = into ?? gl.createTexture();
  if (!into) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, RECORDS_WIDE, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  }
  runFullscreen(gl, PLANT_LIGHT(far), { target: texture, width: RECORDS_WIDE, height }, program => {
    frame.connect(program);
    frame.upload();
    frame.bind();
    const at = (unit: number, name: string, value: WebGLTexture): void => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, value);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    };
    at(0, 'uPlants', plants);
    at(1, 'uLightMap', lightMap);
  });
  return texture;
}

/** Steps on the way to the sun, in pixels of the map. */
const STEPS = 14;
/** Ground under a closed wood sees this much sky. */
const LEAST_SKY = 0.2;

const crownPass = (
  sun: readonly [number, number, number],
  { width, size }: LightMapFrame,
  body: string,
): string => {
  const ratio = CROWN_MAP_SIZE / size;
  const flat = Math.hypot(sun[0], sun[2]) || 1;
  const pixel = width / CROWN_MAP_SIZE;
  return `#version 300 es
precision highp float;
uniform highp sampler2D uCrowns;
out vec4 colour;
const vec2 STEP = vec2(${(sun[0] / flat / CROWN_MAP_SIZE).toFixed(8)}, ${(sun[2] / flat / CROWN_MAP_SIZE).toFixed(8)});
const float FALL = ${((sun[1] / flat) * pixel).toFixed(5)};
void main() {
  vec2 q = gl_FragCoord.xy / vec2(textureSize(uCrowns, 0)) * ${ratio.toFixed(4)};
  ${body}
}`;
};
const CROWN_M = (255 * CROWN_STEP_M).toFixed(1);
const SHADE_BODY = `
  float top = -2.0;
  for (int i = 0; i <= ${STEPS}; i++) {
    float crown = textureLod(uCrowns, q + STEP * float(i), 0.0).r * ${CROWN_M};
    if (crown > 1.0) top = max(top, crown - FALL * float(i));
  }
  colour = vec4(clamp((top + ${LIGHT_HEIGHTS_FROM_M.toFixed(1)}) / ${LIGHT_HEIGHTS_M}, 0.0, 1.0));`;
/** The reader raises green to the power 2.5 (light-glsl.ts). */
const SKY_BODY = `
  float over = textureLod(uCrowns, q, 0.0).r * ${CROWN_M};
  float around = textureLod(uCrowns, q, 2.0).r * ${CROWN_M};
  float sky = 1.0 - ${(1 - LEAST_SKY).toFixed(2)} * clamp(over / 9.0 * 0.45 + around / 11.0, 0.0, 1.0);
  colour = vec4(pow(sky, 0.4));`;

/** Metres and pixels per side of the light map. */
export interface LightMapFrame {
  width: number;
  size: number;
}

/** Adds the crowns to a light map of the same square: the higher shade, the smaller sky. */
export function addCrownsToLight(
  gl: WebGL2RenderingContext,
  crowns: Uint8Array,
  lightMap: WebGLTexture,
  sun: readonly [number, number, number],
  frame: LightMapFrame,
): void {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 4, gl.R8, CROWN_MAP_SIZE, CROWN_MAP_SIZE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const place = [0, 0, CROWN_MAP_SIZE, CROWN_MAP_SIZE] as const;
  gl.texSubImage2D(gl.TEXTURE_2D, 0, ...place, gl.RED, gl.UNSIGNED_BYTE, crowns);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  const target = { target: lightMap, width: frame.size, height: frame.size };
  const paint = (body: string, setup: () => void): void =>
    runFullscreen(gl, crownPass(sun, frame, body), target, program => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(gl.getUniformLocation(program, 'uCrowns'), 0);
      gl.enable(gl.BLEND);
      setup();
    });
  paint(SHADE_BODY, () => {
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.colorMask(true, false, false, false);
  });
  paint(SKY_BODY, () => {
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    gl.colorMask(false, true, false, false);
  });
  gl.disable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ZERO);
  gl.colorMask(true, true, true, true);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, lightMap);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteTexture(texture);
}
