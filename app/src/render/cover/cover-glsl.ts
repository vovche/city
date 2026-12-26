// What all shaders of the plants share: numbers from a place, the tone of the ground, gusts, and
// the end of the colour shader.
import { TWIGS_GLSL } from '../forest/twigs-glsl';
import { FRAME_GLSL } from '../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../light/light-glsl';
import { GROUND_KIND } from '../city/ground-kinds';
import { GROUND_TONE, glslTone } from '../city/ground/tones';
import { GREEN_TINT_GLSL } from '../city/shaders/ground/green-glsl';
import { WIND_GLSL } from '../city/wind-glsl';
import { CUT } from './mip-coverage';
import { WINDOW_GLSL } from './ground-window';
import { PRESSED_GLSL } from './pressed-grass';

/** Four numbers 0..1 that belong to a place in a cell of the world, never to the camera. */
export const HASH_GLSL = `
vec4 hashOf(ivec3 place) {
  uvec4 v = uvec4(place, place.x ^ place.y) * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4(v >> 8u) / 16777216.0;
}
`;

/** Average colour of the lawn or meadow at a place, the one the ground shader paints there. */
export const GROUND_TONE_GLSL = `
uniform sampler2D uNoiseMap;
${GREEN_TINT_GLSL}
vec3 groundTone(vec2 xz, int kind) {
  bool kept = kind == ${GROUND_KIND.lawn};
  vec3 tone = kept ? ${glslTone(GROUND_TONE.lawn)} : ${glslTone(GROUND_TONE.meadow)};
  // Under trees grass is darker than in the open.
  if (kind == ${GROUND_KIND.forest}) tone *= vec3(0.55, 0.72, 0.6);
  return tone * greenTint(farNoise(xz), kept ? 1.0 : 0.0);
}
`;

export const PLANT_VERTEX_HEAD = `#version 300 es
precision highp float;
precision highp int;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
${WIND_GLSL}
${WINDOW_GLSL}
${PRESSED_GLSL}
${HASH_GLSL}
out highp vec3 vUv;   // place in the picture, layer
out vec3 vLight;      // light on the leaf times its tint, weakened by the air
out vec3 vAir;        // light of the air in front of it
out vec4 vFoot;       // average colour of the picture, height above the ground 0..1
/** Leaves the triangle out. */
void nowhere() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vUv = vec3(0.0);
  vLight = vAir = vec3(0.0);
  vFoot = vec4(0.0);
}
/** Light and air of a leaf at v from the eye; the fragment only multiplies. */
void shine(vec3 albedo, vec3 v, vec3 N, float shade, float through) {
  Site site = siteAt(v + uEye.xyz, vec3(0.0, 1.0, 0.0));
  // Seen against the sun a blade glows: the light comes through it.
  float against = max(dot(normalize(v), uSun.xyz), 0.0);
  // What still sticks out of the snow is dry: its green picture turns to straw.
  albedo = mix(albedo, vec3(1.3, 0.75, 1.0), snowAt(v + uEye.xyz, 1.0));
  vec3 light = litLeaf(albedo, v, N, ambientLight(N), site, shade, through);
  light *= 1.0 + through * 0.9 * against * against * against;
  vAir = throughAir(vec3(0.0), v);
  vLight = throughAir(light, v) - vAir;
}
`;

/** Colour of a plant. SOFT: the mask becomes coverage of the samples of the pixel. */
export const PLANT_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
${FRAME_GLSL}
${TWIGS_GLSL}
${SKY_GLSL}
uniform sampler2DArray uPlants;
in highp vec3 vUv;
in vec3 vLight;
in vec3 vAir;
in vec4 vFoot;
out vec4 colour;
void main() {
  vec4 leaf = texture(uPlants, vUv);
  // The foot melts into the ground: no card ends in a line.
  float risen = smoothstep(0.0, 0.22, vFoot.w);
  leaf.rgb = mix(vFoot.rgb, leaf.rgb, 0.25 + 0.75 * risen);
  // Winter strips bushes and weeds to their twigs.
  if (uSeason.x > 0.0) leaf.a *= twigsAt(vUv.xy * 0.7);
#ifdef SOFT
  float seen = clamp((leaf.a - ${CUT}) / max(fwidth(leaf.a), 0.02) + 0.5, 0.0, 1.0) * (0.15 + 0.85 * risen);
  if (seen < 0.03) discard;
#else
  float seen = 1.0;
  if (leaf.a < ${CUT}) discard;
#endif
  colour = vec4(display(leaf.rgb * vLight + vAir), seen);
}`;
