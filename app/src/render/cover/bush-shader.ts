// A bush is a dome of leaf cards. Its light follows the dome and not the cards, so that it reads as
// one round thing with a dark inside.
import { GROUND_MAP_GLSL } from '../city/ground-map/ground-map-glsl';
import { BUSHES } from './bush-plan';
import { BUSH_CARDS } from './bush-mesh';
import { PLANT_VERTEX_HEAD } from './cover-glsl';
import { CUT } from './mip-coverage';

export const BUSH_ATTRIBUTE = { card: 0, corner: 1, bush: 2 } as const;
/** Bushes end here, m; phones see them half as far. */
export const BUSH_REACH_M = 120;
/** Between these distances the small cards vanish into the large ones, m. */
export const BUSH_FULL_M = [26, 38] as const;

export const BUSH_VERTEX = `${PLANT_VERTEX_HEAD}
precision highp sampler2DArray;
${GROUND_MAP_GLSL}
layout(location = ${BUSH_ATTRIBUTE.card}) in ivec4 aCard;     // direction from the middle, number
layout(location = ${BUSH_ATTRIBUTE.corner}) in ivec4 aCorner; // corner, turn, tilt
layout(location = ${BUSH_ATTRIBUTE.bush}) in vec4 aBush;      // foot in the world, species + seed
uniform vec4 uBushes[${BUSHES.length * 3}]; // place in the picture; layer, own colour, sizes
uniform float uReach;
void main() {
  nowhere();
  int species = int(aBush.w);
  float seed = fract(aBush.w);
  vec3 foot = aBush.xyz - uEye.xyz;
  float distance = length(foot);
  if (distance > uReach) return;
  Cover made = coverAt(aBush.xz);
  if (max(made.bed, made.hard) > 0.5) return;
  vec4 rect = uBushes[species * 3];
  vec4 body = uBushes[species * 3 + 1];  // layer, own colour, smallest height, span
  vec2 wide = uBushes[species * 3 + 2].xy; // smallest half width, span
  float grown = fract(seed * 13.7);
  float height = body.z + body.w * grown;
  float half_ = wide.x + wide.y * fract(grown * 0.7 + seed * 0.6);
  float gone = smoothstep(uReach * 0.82, uReach, distance);
  height *= 1.0 - gone;
  half_ *= 1.0 - gone;

#ifndef DEPTH_ONLY
  float pressed = pressedAt(aBush.xz, distance);
  height *= 1.0 - 0.75 * pressed;
  half_ *= 1.0 + 0.25 * pressed;
#endif
  float turn = seed * 40.0;
  mat2 yaw = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec3 d = vec3(aCard.xyz) / 127.0;
  d.xz = yaw * d.xz;
  // Far away a few large cards do the work of all.
  float full = 1.0 - smoothstep(${BUSH_FULL_M[0].toFixed(1)}, ${BUSH_FULL_M[1].toFixed(1)}, distance);
  bool extra = aCard.w >= ${BUSH_CARDS.far};
  float size = extra ? full : mix(1.32, 0.95, full);
  if (size <= 0.0) return;
  size *= 0.54 * min(half_, height * 0.62) * (0.85 + 0.3 * fract(seed * 31.0 + float(aCard.w) * 0.37));
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), d) + vec3(1e-3, 0.0, 0.0));
  vec3 B = cross(d, T);
  float lean = float(aCorner.w) / 127.0 * 1.2;
  B = normalize(B * cos(lean) + d * sin(lean));
  float spin = (float(aCorner.z) / 127.0) * 0.6;
  vec2 c = vec2(aCorner.xy);
  c = vec2(c.x * cos(spin) - c.y * sin(spin), c.x * sin(spin) + c.y * cos(spin)) * size;
  // No bush is a ball: some boughs reach out, others are short.
  d *= 0.7 + 0.62 * fract(seed * 57.0 + float(aCard.w) * 0.618);
  vec3 local = vec3(d.x * half_ * 0.82, height * (0.47 + 0.35 * d.y), d.z * half_ * 0.56)
    + T * c.x + B * c.y;
  local.y = max(local.y, 0.02);
  float up = clamp(local.y / height, 0.0, 1.0);
  local.xz += windAt(aBush.xz, uEye.w) * 0.07 * up * up * height;
  vec3 v = foot + local;
  vec3 round_ = vec3(local.x / half_, (up - 0.4) * 1.5, local.z / half_);
  vec3 N = normalize(round_ + vec3(0.0, 0.35, 0.0));
  gl_Position = uViewProjection * vec4(v, 1.0);
  vUv = vec3(mix(rect.x, rect.z, float(aCorner.x) * 0.5 + 0.5),
    mix(rect.w, rect.y, float(aCorner.y) * 0.5 + 0.5), body.x);
  vFoot = vec4(vec3(0.05, 0.1, 0.03), 1.0);
#ifndef DEPTH_ONLY
  // Leaves inside and at the foot get little of the sky.
  float shade = mix(0.35, 1.0, clamp(length(round_) * 0.75, 0.0, 1.0)) * mix(0.6, 1.0, up);
  shine(body.y * mix(vec3(0.85, 0.9, 1.0), vec3(1.1, 1.05, 0.92), fract(seed * 7.0)), v + N * 0.3, N, shade, 0.4);
#endif
}`;

export const BUSH_DEPTH_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uPlants;
in highp vec3 vUv;
void main() {
  if (textureLod(uPlants, vUv, 1.0).a < ${CUT}) discard;
}`;
