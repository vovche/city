// GLSL of the shades that moving things lay on the ground: vehicles as two boxes, people as limbs.
// Each pixel works out the light of the ground with and without the thing and darkens the picture
// by exactly that, so a shade ends where a house already stands in the sun.
import { BONE } from '../avatars/people-bones';
import { ANCHOR_BASE } from '../avatars/crowd-format';
import { GROUND_TEXEL, PRINT_TEXEL } from '../avatars/crowd-material';
import { BONE_TEXELS } from '../avatars/crowd-pose';
import { FRAME_GLSL } from './frame-block';
import { SHARED_LIGHT_GLSL } from './babylon-light-glsl';
import { VEHICLE_KIND } from './page-light-state';

/** Low suns would throw a shade across the whole street, m per metre of height. */
const LONGEST_M = 3.2;
/** Shades are gone at this distance, m. */
export const VEHICLE_REACH_M = 130;
export const PEOPLE_REACH_M = 75;
/** Reflectance the shade is reckoned for: worn asphalt and paving. */
const GROUND = 0.17;
/** Gap between the street and the floor of a car, m. */
const FLOOR_GAP_M = 0.2;
/** How far the street may rise over the sheets of shade before it covers them, m. */
const VEHICLE_LIFT_M = 0.13;
const PEOPLE_LIFT_M = 0.045;
/** The most by which the depth of a shade comes nearer, m. */
const MOST_PULL_M = 2.5;
/** Light also climbs what stands ahead: its sheet rises by this share of the way. */
const BEAM_RISE = 0.06;
/** How far the light of two headlamps reaches, and half its width there, m. */
export const BEAM = { length: 21, halfWidth: 5.5 } as const;
/** Light of the lamps on the road where it is brightest; vec3(1) is white in the display. */
const BEAM_LIGHT = 'vec3(1.0, 0.86, 0.62) * 1.15';

const f = (value: number): string => (Number.isInteger(value) ? `${value}.0` : `${value}`);

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const COMMON_VERTEX = `
/** Way of a shade on level ground per metre of height. */
vec2 shadeWay() {
  vec2 away = -uSun.xz / max(uSun.y, 0.02);
  return away * min(1.0, ${f(LONGEST_M)} / max(length(away), 1e-3));
}
/**
 * The street is not as flat as the sheet that carries a shade: the sheet is drawn in place, but with
 * the depth of a sheet that floats lift metres higher.
 */
vec4 laidOn(vec3 v, float lift) {
  // Near the height of the eye that would be a long way: a shade must not pass a wall in front of it.
  float nearer = 1.0 - min(lift / max(-v.y, 1e-3), min(0.5, ${f(MOST_PULL_M)} / length(v)));
  vec4 clip = uViewProjection * vec4(v, 1.0);
  vec4 pulled = uViewProjection * vec4(v * nearer, 1.0);
  clip.z = pulled.z / pulled.w * clip.w;
  return clip;
}
`;

const COMMON_FRAGMENT = `
out vec4 colour;
in highp vec3 vPlace;
in float vFade;
const vec3 UP = vec3(0.0, 1.0, 0.0);
/**
 * hidden: share of the sky the thing hides from the ground, inSun: share of the sun it lets through,
 * added: light it throws on the ground.
 */
void shadeGround(float hidden, float inSun, vec3 added) {
  vec3 P = vPlace + uEye.xyz;
  Site site = siteOf(P);
  vec3 around = ambientLight(UP) * site.open + uBounce.rgb * (1.0 - site.open) + lampLight(P, UP);
  vec3 sun = uSunLight.rgb * max(uSun.y, 0.0) * sunShare(vPlace, UP, site);
  vec3 before = ${GROUND} * (around + sun);
  vec3 after = ${GROUND} * (around * (1.0 - hidden * vFade) + sun * mix(1.0, inSun, vFade) + added * vFade);
  vec3 was = display(throughAir(before, vPlace));
  vec3 is = display(throughAir(after, vPlace));
  vec3 left = is / max(was, vec3(1e-3));
  float cover = clamp(1.0 - min(left.r, min(left.g, left.b)), 0.0, 1.0);
  colour = vec4(max(is - was * (1.0 - cover), 0.0), cover);
}
`;

export const VEHICLE_ATTRIBUTE = { x: 0, y: 1, z: 2, place: 3, size: 4 } as const;

export const VEHICLE_VERTEX = `${HEAD}
layout(location = ${VEHICLE_ATTRIBUTE.x}) in vec4 aX;     // axes of the thing and its place, world
layout(location = ${VEHICLE_ATTRIBUTE.y}) in vec4 aY;
layout(location = ${VEHICLE_ATTRIBUTE.z}) in vec4 aZ;
layout(location = ${VEHICLE_ATTRIBUTE.place}) in vec4 aPlace;
layout(location = ${VEHICLE_ATTRIBUTE.size}) in vec4 aSize; // half width, half length, height, kind
${FRAME_GLSL}
${COMMON_VERTEX}
out highp vec3 vPlace;
out float vFade;
out highp vec2 vAt;
out vec4 vSize;
out vec2 vWay;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 way = shadeWay();
  // Along the axes of the thing.
  vWay = vec2(dot(way, normalize(aX.xz)), dot(way, normalize(aZ.xz)));
  vec2 reach = vWay * aSize.z;
  vec2 low = min(-aSize.xy, reach - aSize.xy) - 0.9;
  vec2 high = max(aSize.xy, reach + aSize.xy) + 0.9;
  if (aSize.w > 1.5) {
    low = vec2(-${f(BEAM.halfWidth)}, -aSize.y - ${f(BEAM.length)});
    high = vec2(${f(BEAM.halfWidth)}, -aSize.y + 0.3);
  }
  vAt = mix(low, high, corner);
  vSize = aSize;
  vPlace = aX.xyz * vAt.x + aY.xyz * 0.02 + aZ.xyz * vAt.y + (aPlace.xyz - uEye.xyz);
  float d = length(aPlace.xyz - uEye.xyz);
  vFade = 1.0 - smoothstep(${f(VEHICLE_REACH_M * 0.75)}, ${f(VEHICLE_REACH_M)}, d);
  float ahead = aSize.w > 1.5 ? -aSize.y - vAt.y : 0.0;
  gl_Position = laidOn(vPlace, ${VEHICLE_LIFT_M} + max(ahead, 0.0) * ${BEAM_RISE});
}`;

export const VEHICLE_FRAGMENT = `${HEAD}
${SHARED_LIGHT_GLSL}
${COMMON_FRAGMENT}
in highp vec2 vAt;
in vec4 vSize;
in vec2 vWay;
float boxEdge(vec2 p, vec2 size, float corner) {
  vec2 q = abs(p) - size + corner;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
}
/** Distance to the shade of an upright box between two heights: the box drawn along the light. */
float sweptEdge(vec2 p, vec2 size, float corner, float from, float to) {
  vec2 half_ = vWay * (to - from) * 0.5;
  p -= vWay * (from + to) * 0.5;
  size -= corner;
  vec2 q = abs(p) - size - abs(half_);
  vec2 way = normalize(half_ + 1e-5);
  float across = abs(p.x * way.y - p.y * way.x) - abs(size.x * way.y) - abs(size.y * way.x);
  return max(max(q.x, q.y), across) - corner;
}
void main() {
  if (vSize.w > ${f(VEHICLE_KIND.beam - 0.5)}) {
    // Two cones that melt into one patch, brightest a few metres ahead.
    float ahead = -(vAt.y + vSize.y);
    float spread = 0.55 + ahead * 0.2;
    float gap = vSize.x * 0.7;
    vec2 side = (vAt.x + vec2(-gap, gap)) / spread;
    vec2 cone = exp(-side * side);
    float reach = smoothstep(0.0, 4.5, ahead) * (1.0 - smoothstep(5.0, ${f(BEAM.length - 0.5)}, ahead));
    shadeGround(0.0, 1.0, ${BEAM_LIGHT} * (cone.x + cone.y) * reach * reach);
    return;
  }
  bool car = vSize.w < 0.5;
  float corner = car ? 0.32 : 0.05;
  // The sky: half of it is gone at the foot of the body, nearly all under the floor.
  float d = boxEdge(vAt, vSize.xy, corner);
  float wall = d > 0.0 ? min(vSize.z * 0.55, 1.4) : ${f(FLOOR_GAP_M)};
  float hidden = 0.5 - 0.5 * d / sqrt(d * d + wall * wall);
  hidden *= 1.0 - smoothstep(0.55, 0.9, d);
  // The sun: the body up to the windows, and the narrower cabin over it.
  bool cabin = car && vSize.z < 1.75;
  float edge = sweptEdge(vAt, vSize.xy, corner, ${f(FLOOR_GAP_M)}, vSize.z * (cabin ? 0.62 : 0.97));
  if (cabin)
    edge = min(edge, sweptEdge(vAt - vec2(0.0, vSize.y * 0.08), vSize.xy * vec2(0.76, 0.5), corner,
      vSize.z * 0.6, vSize.z * 0.97));
  float soft = max(0.035 + 0.07 * smoothstep(0.0, 4.0, length(vAt) - vSize.x), fwidth(edge));
  shadeGround(hidden, smoothstep(-soft, soft, edge), vec3(0.0));
}`;

/** Joints of the shade of a person and where they are at rest, in shares of the height. */
const JOINTS: readonly (readonly [name: string, bone: number, rest: readonly number[]])[] = [
  ['footL', BONE.foot_l, [0.109, 0.02, 0.03]],
  ['kneeL', BONE.calf_l, [0.085, 0.284, 0.025]],
  ['footR', BONE.foot_r, [-0.109, 0.02, 0.03]],
  ['kneeR', BONE.calf_r, [-0.085, 0.284, 0.025]],
  ['hips', BONE.pelvis, [0, 0.53, 0.009]],
  ['chest', BONE.spine_03, [0, 0.77, 0]],
  ['head', BONE.head, [0, 0.935, 0.027]],
  ['elbowL', BONE.lowerarm_l, [0.197, 0.681, 0.014]],
  ['elbowR', BONE.lowerarm_r, [-0.197, 0.681, 0.014]],
  ['handL', ANCHOR_BASE + 1, [0, 0, 0]],
  ['handR', ANCHOR_BASE, [0, 0, 0]],
];
const ALL = JOINTS.map(([name]) => name);
const pairs = Array.from({ length: Math.ceil(ALL.length / 2) }, (_, i) => [
  ALL[i * 2]!,
  ALL[i * 2 + 1] ?? ALL[i * 2]!,
]);

export const PEOPLE_VERTEX = `${HEAD}
uniform highp sampler2D uRows;
${FRAME_GLSL}
${COMMON_VERTEX}
out highp vec3 vPlace;
out float vFade;
out highp vec2 vAt;
out float vBody; // height of a person, 0 for an animal
${pairs.map((_, i) => `out highp vec4 vJoint${i};`).join('\n')}
vec3 turned(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
vec2 castDown(int row, int bone, vec3 rest, vec4 ground, vec2 way) {
  vec4 turn = texelFetch(uRows, ivec2(bone * ${BONE_TEXELS}, row), 0);
  vec4 place = texelFetch(uRows, ivec2(bone * ${BONE_TEXELS} + 1, row), 0);
  vec3 p = place.xyz + turned(turn, rest * place.w) - ground.xyz;
  return p.xz + way * max(p.y, 0.0);
}
void main() {
  int row = gl_InstanceID;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec4 ground = texelFetch(uRows, ivec2(${GROUND_TEXEL}, row), 0);
  float d = distance(ground.xyz, uEye.xyz);
  vFade = 1.0 - smoothstep(${f(PEOPLE_REACH_M * 0.6)}, ${f(PEOPLE_REACH_M)}, d);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (ground.w <= 0.0 || vFade <= 0.0) return;
  vec2 way = shadeWay();
  // The rows of animals say that they are one metre tall.
  float tall = 1.0 / texelFetch(uRows, ivec2(${PRINT_TEXEL}, row), 0).z;
  bool animal = tall < 1.01;
  vBody = animal ? 0.0 : tall;
${JOINTS.map(
  ([name, bone, rest]) =>
    `  vec2 ${name} = animal ? way * 0.3 : castDown(row, ${bone}, vec3(${rest.map(f).join(', ')}) * tall, ground, way);`,
).join('\n')}
  vec2 low = min(${ALL.slice(0, -1).join(', min(')}, ${ALL.at(-1)!}${')'.repeat(ALL.length - 1)};
  vec2 high = max(${ALL.slice(0, -1).join(', max(')}, ${ALL.at(-1)!}${')'.repeat(ALL.length - 1)};
  if (animal) { low = min(low, vec2(0.0)); high = max(high, vec2(0.0)); }
  vAt = mix(low - 0.35, high + 0.35, corner);
${pairs.map(([a, b], i) => `  vJoint${i} = vec4(${a}, ${b});`).join('\n')}
  vPlace = vec3(vAt.x, 0.015, vAt.y) + (ground.xyz - uEye.xyz);
  gl_Position = laidOn(vPlace, ${PEOPLE_LIFT_M});
}`;

const limb = (a: string, b: string, from: number, to: number): string =>
  `edge = min(edge, limb(${a}, ${b}, ${f(from)}, ${f(to)}));`;

export const PEOPLE_FRAGMENT = `${HEAD}
${SHARED_LIGHT_GLSL}
${COMMON_FRAGMENT}
in highp vec2 vAt;
in float vBody;
${pairs.map((_, i) => `in highp vec4 vJoint${i};`).join('\n')}
/** Distance to a round stick between two joints that grows from radius ra to rb. */
float limb(vec2 a, vec2 b, float ra, float rb) {
  vec2 way = b - a;
  float t = clamp(dot(vAt - a, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
  return length(vAt - a - way * t) - mix(ra, rb, t);
}
void main() {
${pairs.map(([a, b], i) => `  vec2 ${a} = vJoint${i}.xy;${a === b ? '' : ` vec2 ${b} = vJoint${i}.zw;`}`).join('\n')}
  float edge;
  float near;
  if (vBody <= 0.0) {
    edge = limb(footL * 0.6, footL * 1.3, 0.14, 0.14);
    near = length(vAt) * 0.8;
  } else {
    edge = limb(footL, kneeL, 0.045, 0.055);
    ${limb('footR', 'kneeR', 0.045, 0.055)}
    ${limb('kneeL', 'hips', 0.06, 0.1)}
    ${limb('kneeR', 'hips', 0.06, 0.1)}
    ${limb('hips', 'chest', 0.13, 0.16)}
    ${limb('chest', 'head', 0.07, 0.1)}
#ifndef LEAN
    ${limb('elbowL', 'handL', 0.04, 0.035)}
    ${limb('elbowR', 'handR', 0.04, 0.035)}
    ${limb('chest', 'elbowL', 0.05, 0.04)}
    ${limb('chest', 'elbowR', 0.05, 0.04)}
#endif
    near = min(length(vAt - footL), length(vAt - footR));
  }
  // The edge blurs with the height of what throws it.
  float soft = max(0.02 + 0.03 * length(vAt - footL), fwidth(edge));
  float hidden = 0.6 * exp(-near * near * 22.0) + 0.2 * exp(-near * near * 4.0);
  shadeGround(hidden, smoothstep(-soft, soft, edge), vec3(0.0));
}`;
