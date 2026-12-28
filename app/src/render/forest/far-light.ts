// What houses and hills do to the light of every single tree, read once from the light map of the
// town, and what the crowns do to the light map in return. Both run again when the sun turns.
import type { CityContext } from '../city/city-layer';
import {
  createProgram,
  drawFullscreen,
  FULLSCREEN_VERTEX,
  resetUnpacking,
  type GlProgram,
} from '../city/gl-program';
import { FRAME_GLSL } from '../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../light/light-glsl';
import { CROWN_MAP_SIZE, CROWN_STEP_M } from './crown-map';
import {
  GROUND_STEP_M,
  PLACE_STEP_M,
  RECORDS_WIDE,
  RECORD_WORDS,
  type FarRecords,
} from './far-records';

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

/** Steps on the way to the sun, in pixels of the map. */
const STEPS = 14;
/** Ground under a closed wood sees this much sky. */
const LEAST_SKY = 0.2;

const crownPass = (size: number, body: string): string => {
  const ratio = CROWN_MAP_SIZE / size;
  return `#version 300 es
precision highp float;
uniform highp sampler2D uCrowns;
uniform vec3 uSunStep;
out vec4 colour;
void main() {
  vec2 q = gl_FragCoord.xy / vec2(textureSize(uCrowns, 0)) * ${ratio.toFixed(4)};
  ${body}
}`;
};
const CROWN_M = (255 * CROWN_STEP_M).toFixed(1);
const SHADE_BODY = `
  float top = -2.0;
  for (int i = 0; i <= ${STEPS}; i++) {
    float crown = textureLod(uCrowns, q + uSunStep.xy * float(i), 0.0).r * ${CROWN_M};
    if (crown > 1.0) top = max(top, crown - uSunStep.z * float(i));
  }
  colour = vec4(clamp((top + ${LIGHT_HEIGHTS_FROM_M.toFixed(1)}) / ${LIGHT_HEIGHTS_M}, 0.0, 1.0));`;
/** The reader raises green to the power 2.5 (light-glsl.ts). */
const SKY_BODY = `
  float over = textureLod(uCrowns, q, 0.0).r * ${CROWN_M};
  float around = textureLod(uCrowns, q, 2.0).r * ${CROWN_M};
  float sky = 1.0 - ${(1 - LEAST_SKY).toFixed(2)} * clamp(over / 9.0 * 0.45 + around / 11.0, 0.0, 1.0);
  colour = vec4(pow(sky, 0.4));`;

/** Metres and pixels per side of the light map. */
interface LightMapFrame {
  width: number;
  size: number;
}

export interface ForestLight {
  /** One pixel per plant, in the order of the records. */
  readonly texture: WebGLTexture;
  ready(): boolean;
  bake(lightMap: WebGLTexture, sun: readonly [number, number, number]): void;
  dispose(): void;
}

/** Link once with the rest of the forest. A change of hour needs only a new sun step. */
export function createForestLight(
  { gl, frame }: Pick<CityContext, 'gl' | 'frame'>,
  far: FarRecords,
  plants: WebGLTexture,
  crowns: Uint8Array,
  { width, size }: LightMapFrame,
): ForestLight {
  const height = far.words.length / RECORD_WORDS / RECORDS_WIDE;
  const pixel = width / CROWN_MAP_SIZE;
  const texture = gl.createTexture();
  const programs: GlProgram[] = [];
  let closed = false;

  function dispose(): void {
    if (closed) return;
    closed = true;
    for (const program of programs) program.dispose();
    gl.deleteTexture(texture);
  }

  function link(
    name: string,
    fragment: string,
    units: Record<string, number>,
    connect?: (program: WebGLProgram) => void,
  ): GlProgram {
    const source = { name, vertex: FULLSCREEN_VERTEX, fragment, units };
    const program = createProgram(gl, source, connect);
    programs.push(program);
    return program;
  }

  let plant: GlProgram, shade: GlProgram, sky: GlProgram;
  try {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, RECORDS_WIDE, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    plant = link('plant light', PLANT_LIGHT(far), { uPlants: 0, uLightMap: 1 }, frame.connect);
    shade = link('crown shade', crownPass(size, SHADE_BODY), { uCrowns: 0 });
    sky = link('crown sky', crownPass(size, SKY_BODY), { uCrowns: 0 });
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    texture,
    ready: () => !closed && programs.every(program => program.ready()),
    bake(lightMap, sun) {
      if (closed) return;
      // First the light the houses leave to the trees, then the shade of the trees for the rest.
      drawFullscreen(gl, plant.program, { target: texture, width: RECORDS_WIDE, height }, () => {
        frame.upload();
        frame.bind();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, plants);
        gl.activeTexture(gl.TEXTURE0 + 1);
        gl.bindTexture(gl.TEXTURE_2D, lightMap);
      });
      const flat = Math.hypot(sun[0], sun[2]) || 1;
      const target = { target: lightMap, width: size, height: size };
      const map = gl.createTexture();
      try {
        uploadCrowns(gl, map, crowns);
        drawFullscreen(gl, shade.program, target, () => {
          // Keep the precision of the former shader literals for all sun directions.
          gl.uniform3f(
            shade.uniform('uSunStep'),
            Number((sun[0] / flat / CROWN_MAP_SIZE).toFixed(8)),
            Number((sun[2] / flat / CROWN_MAP_SIZE).toFixed(8)),
            Number(((sun[1] / flat) * pixel).toFixed(5)),
          );
          gl.enable(gl.BLEND);
          gl.blendEquation(gl.MAX);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.colorMask(true, false, false, false);
        });
        drawFullscreen(gl, sky.program, target, () => {
          gl.enable(gl.BLEND);
          gl.blendEquation(gl.FUNC_ADD);
          gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
          gl.colorMask(false, true, false, false);
        });
      } finally {
        gl.disable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE, gl.ZERO);
        gl.colorMask(true, true, true, true);
        gl.deleteTexture(map);
      }
      gl.bindTexture(gl.TEXTURE_2D, lightMap);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    dispose,
  };
}

/** Temporary during each bake. The rest of the time the crowns take no GPU memory. */
function uploadCrowns(gl: WebGL2RenderingContext, texture: WebGLTexture, crowns: Uint8Array): void {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 4, gl.R8, CROWN_MAP_SIZE, CROWN_MAP_SIZE);
  resetUnpacking(gl);
  const place = [0, 0, CROWN_MAP_SIZE, CROWN_MAP_SIZE] as const;
  gl.texSubImage2D(gl.TEXTURE_2D, 0, ...place, gl.RED, gl.UNSIGNED_BYTE, crowns);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
}
