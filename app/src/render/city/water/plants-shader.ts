// Cards of the shore plants. Near ones are two pictures crossed, far ones one picture that faces
// the eye and stands for several. Lilies lie on the water.
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { WIND_GLSL } from '../wind-glsl';
import { PLANT_KIND, SIZE_ONE } from './plant-planner';

export const PLANT_ATTRIBUTE = { place: 0, more: 1 } as const;
/** Corners of a near plant and of a far one. */
export const NEAR_CORNERS = 12;
export const FAR_CORNERS = 6;

const PLANT_VARYINGS = (way: 'in' | 'out'): string => `
${way} highp vec3 vPlace;
${way} vec2 vPicture;
${way} vec3 vNormal;
${way} vec3 vSky;
${way} vec3 vTone; // light and warmth of this plant, 1 - how edge-on its card is
`;

export const PLANTS_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = ${PLANT_ATTRIBUTE.place}) in vec3 aPlace;
layout(location = ${PLANT_ATTRIBUTE.more}) in vec4 aMore; // kind, size, turn, rank as bytes
uniform vec4 uReach; // far plants from here on m, end m, share that is left there, 0
${FRAME_GLSL}
${SKY_GLSL}
${WIND_GLSL}
${PLANT_VARYINGS('out')}
/** Width, height, m. */
const vec2 SIZES[4] = vec2[4](vec2(1.75, 2.7), vec2(1.5, 2.3), vec2(0.95, 0.95), vec2(1.8));
const vec2 CORNERS[6] = vec2[6](vec2(-0.5, 0.0), vec2(0.5, 0.0), vec2(0.5, 1.0), vec2(-0.5, 0.0), vec2(0.5, 1.0), vec2(-0.5, 1.0));
void main() {
  int kind = int(aMore.x + 0.5);
  vec3 foot = aPlace - uEye.xyz;
  float away = length(foot);
  bool lies = kind == ${PLANT_KIND.lilies};
  int card = gl_VertexID / 6;
  vec2 corner = CORNERS[gl_VertexID % 6];
  // Far away fewer plants stand for all of them, each a little wider.
  float share = mix(1.0, uReach.z, smoothstep(uReach.x * 0.5, uReach.y, away));
  float grown = clamp((share - aMore.w / 256.0) * 9.0, 0.0, 1.0) * (1.0 - smoothstep(uReach.y * 0.86, uReach.y, away));
  float turn = aMore.z * 0.0245437;
  vec2 size = SIZES[kind] * aMore.y / ${SIZE_ONE}.0;
  vec2 way = vec2(cos(turn), sin(turn));
  float mirror = fract(aMore.z * 0.5) > 0.25 ? -1.0 : 1.0;
  vec3 p = foot;
  vec3 n = vec3(0.0, 1.0, 0.0);
  float shown = 1.0;
  if (lies) {
    vec2 flat2 = (vec2(corner.x, corner.y - 0.5)) * size * grown;
    p.xz += vec2(flat2.x * way.x - flat2.y * way.y, flat2.x * way.y + flat2.y * way.x);
    if (card > 0) p = foot;
  } else {
    if (uReach.w > 0.5) way = normalize(vec2(-foot.z, foot.x));
    else if (card > 0) way = vec2(-way.y, way.x);
    float height = corner.y * size.y * grown;
    p.xz += way * corner.x * size.x * mix(1.0, 1.0 / sqrt(share), 0.7);
    p.y += height;
    vec2 wind = windAt(aPlace.xz, uEye.w);
    float bend = height * height * 0.055;
    p.xz += wind * bend + 0.012 * height * vec2(sin(uEye.w * 2.3 + aMore.z), cos(uEye.w * 1.9 + aMore.w));
    vec3 side = vec3(-way.y, 0.0, way.x);
    // Seen along its plane a card is a solid pillar: it leaves the picture to the other one.
    shown = smoothstep(0.1, 0.34, abs(dot(side.xz, foot.xz)) / max(length(foot.xz), 0.1));
    n = normalize(side * (dot(side, foot) > 0.0 ? -0.55 : 0.55) + vec3(way.x, 0.0, way.y) * corner.x * 1.1 + vec3(0.0, 0.75, 0.0));
  }
  gl_Position = uViewProjection * vec4(p, 1.0);
  if (grown <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vPlace = p;
  vNormal = n;
  vSky = ambientLight(n);
  vPicture = (vec2(kind & 1, kind >> 1) + vec2(corner.x * mirror * 0.985 + 0.5, (1.0 - corner.y) * 0.985 + 0.012)) * 0.5;
  vTone = vec3(0.86 + 0.28 * fract(aMore.w * 0.37), fract(aMore.w * 0.61), shown);
}`;

export const PLANTS_FRAGMENT = `#version 300 es
precision highp float;
${PLANT_VARYINGS('in')}
out vec4 colour;
uniform sampler2D uPlants;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
void main() {
  vec4 t = texture(uPlants, vPicture);
  // Small pictures lose their thin leaves: what is left counts for more.
  vec2 spread = fwidth(vPicture) * 1024.0;
  float smaller = max(0.0, log2(max(spread.x, spread.y)));
  float cover = t.a * (1.0 + 0.3 * smaller) * vTone.z;
#ifdef SMOOTH
  cover = clamp((cover - 0.42) / max(fwidth(cover), 0.08) + 0.5, 0.0, 1.0);
  if (cover < 0.1) discard;
#else
  if (cover < 0.42) discard;
#endif
  vec3 albedo = t.rgb * vTone.x * mix(vec3(0.82, 0.88, 0.86), vec3(1.0, 0.93, 0.78), vTone.y);
  vec3 N = normalize(vNormal);
  Site site = siteAt(vPlace + uEye.xyz, vec3(0.0, 1.0, 0.0));
  vec3 light = litLeaf(albedo, vPlace, N, vSky, site, 0.9, 0.3);
#ifndef SMOOTH
  cover = 1.0; // the page behind the canvas would shine through
#endif
  colour = vec4(display(throughAir(light, vPlace)), cover);
}`;
