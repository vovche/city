// Shaders of the layer press: a layer with all its levels becomes one run of blocks, written row by
// row into an integer picture that is copied into the compressed texture as it is.
import { BC5_GLSL, BC7_GLSL } from './bc-glsl';
import type { BlockFamily, BlockLevel, LayerKind } from './block-formats';
import { ETC2_GLSL, RG11_GLSL } from './etc-glsl';

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uSource;
`;
const TO_SRGB = `
vec3 toSrgb(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;
const ENCODERS: Record<Exclude<BlockFamily, 'plain'>, Record<LayerKind, string>> = {
  bc: { colour: BC7_GLSL, pair: BC5_GLSL },
  etc: { colour: ETC2_GLSL, pair: RG11_GLSL },
};

/** `uShift`: level of the source that has the size of level 0 of the layer; below 0 it is blown up. */
export function encodeFragment(
  family: Exclude<BlockFamily, 'plain'>,
  kind: LayerKind,
  levels: readonly BlockLevel[],
  width: number,
): string {
  return `${HEAD}
uniform float uShift;
out highp uvec4 block;
${TO_SRGB}
${ENCODERS[family][kind]}
const ivec2 LEVELS[${levels.length}] = ivec2[${levels.length}](${levels
    .map(({ side, first }) => `ivec2(${side}, ${first})`)
    .join(', ')});
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int number = at.y * ${width} + at.x;
  int level = 0;
  for (int i = 1; i < ${levels.length}; i++) if (number >= LEVELS[i].y) level = i;
  int side = LEVELS[level].x;
  int blocks = max(side / 4, 1);
  int here = number - LEVELS[level].y;
  ivec2 corner = ivec2(here % blocks, here / blocks) * 4;
  vec4 texels[16];
  for (int i = 0; i < 16; i++) {
    vec2 uv = (vec2(corner + ivec2(i & 3, i >> 2)) + 0.5) / float(side);
    vec4 c = textureLod(uSource, uv, float(level) + uShift);
    ${kind === 'colour' ? 'c.rgb = toSrgb(c.rgb);' : ''}
    texels[i] = clamp(c, 0.0, 1.0) * 255.0;
  }
  block = encodeBlock(texels);
}`;
}

/** Without compression: one level of the source drawn into one level of the layer. */
export const PLAIN_FRAGMENT = `${HEAD}
uniform vec2 uLevel; // level of the source, side of the target
out vec4 colour;
void main() {
  colour = textureLod(uSource, gl_FragCoord.xy / uLevel.y, uLevel.x);
}`;

/** Reads a finished layer back the way the game samples it, for the test of the driver. */
export const CHECK_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uLayers;
uniform vec3 uRead; // layer, level, 1 for sRGB
out vec4 colour;
${TO_SRGB}
void main() {
  vec4 c = texelFetch(uLayers, ivec3(gl_FragCoord.xy, uRead.x), int(uRead.y));
  colour = uRead.z > 0.5 ? vec4(toSrgb(c.rgb), c.a) : c;
}`;
