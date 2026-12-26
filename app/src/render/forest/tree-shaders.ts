// Near trees: thousands of leaf cards around a trunk of wood, many trees per draw. What differs
// between two trees comes from a texture: the row `gl_InstanceID` of the group `gl_DrawID`.
import { TWIGS_GLSL } from './twigs-glsl';
import { WIND_GLSL } from '../city/wind-glsl';
import { FRAME_GLSL } from '../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../light/light-glsl';
import { LEAF_LIGHT_GLSL, TREE_TONE_GLSL } from './leaf-light';
import { TREE_ALPHA_TEST, TREE_TINT_GLSL } from './tree-format';
import { BARK_REPEAT_STEPS, PLACE_STEPS } from './tree-library';

export const TREE_ATTRIBUTE = { place: 0, normal: 1, uv: 2, kind: 3, bend: 4 } as const;
/** Leaves are cut out here, as the pictures were made for it. */
const ALPHA = TREE_ALPHA_TEST.toFixed(2);
/** Rows of the instance texture: three texels per tree, then the first tree of every group. */
export const BASE_ROW = 3;
export const INSTANCE_ROWS = 4;
/** Added to the layer of a leaf card that is bare in winter, for the depth shader. */
const BARE_LAYER = 16;
/** What the twigs of a tree of 12 m give in a gust, m. */
const TWIG_SWAY_M = 0.42;

const varyings = (way: 'in' | 'out'): string => `
${way} highp vec3 vPlace;   // from the eye, m
${way} vec3 vNormal;
${way} highp vec3 vUv;      // and the layer
${way} vec4 vLeaf;          // openness inside the crown, light that shines through, fade, dry
${way} highp vec4 vSite;    // height above the foot, shade around, sky around, seed
${way} vec3 vAmbient;
${way} vec3 vTone;
${way} float vEvergreen;
`;

/** `MULTI`: groups in one call; without it one call per group, told by `uGroup`. */
export const TREE_VERTEX = `#version 300 es
#ifdef MULTI
#extension GL_ANGLE_multi_draw : require
#endif
precision highp float;
precision highp int;
layout(location = ${TREE_ATTRIBUTE.place}) in vec4 aPlace; // w is not a number: sway and phase
layout(location = ${TREE_ATTRIBUTE.normal}) in vec4 aNormal;
layout(location = ${TREE_ATTRIBUTE.uv}) in vec2 aUv;
layout(location = ${TREE_ATTRIBUTE.kind}) in vec4 aKind;
layout(location = ${TREE_ATTRIBUTE.bend}) in vec2 aBend;
uniform highp sampler2D uInstances;
uniform int uGroup;
uniform vec4 uTilt; // a falling tree: axis x, z, sine, cosine
${FRAME_GLSL}
${WIND_GLSL}
#ifndef DEPTH_ONLY
${SKY_GLSL}
${TREE_TONE_GLSL}
${TREE_TINT_GLSL}
${varyings('out')}
#else
out highp vec3 vUv;
#endif
void main() {
#ifdef MULTI
  int group = gl_DrawID;
#else
  int group = uGroup;
#endif
  int i = int(texelFetch(uInstances, ivec2(group, ${BASE_ROW}), 0).x) + gl_InstanceID;
  vec4 place = texelFetch(uInstances, ivec2(i, 0), 0);
  vec4 shape = texelFetch(uInstances, ivec2(i, 1), 0);
  float s = sin(shape.x);
  float c = cos(shape.x);
  vec3 q = aPlace.xyz * vec3(shape.y, place.w, shape.y) / ${PLACE_STEPS}.0;
  q.xz = vec2(c * q.x + s * q.z, c * q.z - s * q.x);
  vec3 n = vec3(c * aNormal.x + s * aNormal.z, aNormal.y, c * aNormal.z - s * aNormal.x);
  // Boughs swing with the gust, each at its own beat; the leaves at their ends tremble.
  vec2 world = place.xz + uEye.xz;
  float bend = aBend.x * aBend.x;
  float beat = uEye.w * (1.3 + aBend.y * 0.9) + aBend.y * 40.0 + shape.w * 20.0;
  float gust = gustAt(world, uEye.w);
  float give = ${TWIG_SWAY_M} * bend * min(place.w * 1.2, 1.4);
  q.xz += windAt(world, uEye.w) * give * (1.1 + 0.5 * sin(beat));
  q += vec3(sin(beat * 2.3), 0.7 * sin(beat * 1.9 + 1.0), cos(beat * 2.7)) * give * gust * 0.22;
#ifdef FALLING
  vec3 axis = vec3(uTilt.x, 0.0, uTilt.y);
  q = q * uTilt.w + cross(axis, q) * uTilt.z + axis * dot(axis, q) * (1.0 - uTilt.w);
  n = n * uTilt.w + cross(axis, n) * uTilt.z + axis * dot(axis, n) * (1.0 - uTilt.w);
#endif
  vec3 p = place.xyz + q;
  gl_Position = uViewProjection * vec4(p, 1.0);
#ifdef WOOD
  vUv = vec3(aUv / ${BARK_REPEAT_STEPS}.0, aKind.x);
#else
  vUv = vec3(aUv / 65535.0, aKind.x);
#endif
#if defined(DEPTH_ONLY) && !defined(WOOD)
  // The shade of a bare tree is as thin as its crown: its layer says so to the depth shader.
  if (uSeason.x > 0.0 && aKind.y < 1.5) vUv.z += ${BARE_LAYER}.0;
#endif
#ifndef DEPTH_ONLY
  vec4 site = texelFetch(uInstances, ivec2(i, 2), 0);
#ifndef WOOD
  vEvergreen = aKind.y > 1.5 ? 1.0 : 0.0;
#endif
  vPlace = p;
  vNormal = n;
  vLeaf = vec4(aNormal.w, aKind.w / 255.0, shape.z, site.z);
  vSite = vec4(q.y, site.x, site.y, shape.w);
  vAmbient = ambientLight(normalize(n));
  vTone = treeTone(shape.w, site.z) * treeTint(aKind.z / 255.0);
#endif
}`;

const FRAGMENT_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2DArray;
${varyings('in')}
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
${LEAF_LIGHT_GLSL}
Site siteOfTree() {
  Site s;
  s.height = max(vSite.x, 0.0);
  s.open = vSite.z;
  s.shadowTop = vSite.y;
  return s;
}
`;

export const LEAF_FRAGMENT = `${FRAGMENT_HEAD}
uniform sampler2DArray uLeaves;
uniform sampler2DArray uLeafNormals;
${TWIGS_GLSL}
void main() {
  if (isFadedOut(vLeaf.z, gl_FragCoord.xy)) discard;
  vec4 leaf = texture(uLeaves, vUv);
  // Winter: a broad leaf is gone, its card shows the twigs that carried it, hoar on top.
  bool bare = uSeason.x > 0.0 && vEvergreen < 0.5;
  if (bare) leaf.a *= twigsAt(vUv.xy);
#ifdef SMOOTH_EDGE
  // The rim is one pixel wide at every distance; the samples of the pixel are covered by it.
  leaf.a = clamp((leaf.a - ${ALPHA}) / max(fwidth(leaf.a), 1e-3) + 0.5, 0.0, 1.0);
  if (leaf.a < 0.05) discard;
#else
  if (leaf.a < ${ALPHA}) discard;
#endif
  vec3 N = normalize(vNormal);
#ifdef LEAF_RELIEF
  vec2 bend = texture(uLeafNormals, vUv).xy * 2.0 - 1.0;
  vec3 T = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-4, 0.0, 0.0));
  N = normalize(N + (T * bend.x + cross(N, T) * bend.y) * 0.7);
#endif
  vec3 albedo = leaf.rgb * vTone;
  if (bare) albedo = mix(vec3(0.075, 0.058, 0.048), vec3(0.5, 0.54, 0.62), smoothstep(0.1, 0.8, N.y + 0.35 * noise(vUv.xy * 300.0) - 0.1));
  else if (uSeason.x > 0.0)
    albedo = mix(albedo, vec3(0.72, 0.76, 0.82), smoothstep(0.05, 0.6, N.y + 0.5 * (noise(vUv.xy * 220.0) - 0.5)));
  vec3 light = litCrown(albedo, vPlace, N, vAmbient, siteOfTree(), vLeaf.x, vLeaf.y);
  colour = vec4(display(throughAir(light, vPlace)), leaf.a);
}`;

export const WOOD_FRAGMENT = `${FRAGMENT_HEAD}
uniform sampler2DArray uBarks;
void main() {
  if (isFadedOut(vLeaf.z, gl_FragCoord.xy)) discard;
  vec3 N = normalize(vNormal);
  vec3 bark = texture(uBarks, vUv).rgb;
  Site s = siteOfTree();
  // A trunk below its crown looks out to the sides.
  float open = mix(0.25, 1.0, vLeaf.x);
  // Wood stands on the ground: the last hand's breadth is dark.
  open *= 0.55 + 0.45 * smoothstep(0.0, 0.5, vSite.x);
  vec3 light = litSurface(bark, 0.95, vec3(0.03), vPlace, N, vAmbient, s, open);
  colour = vec4(display(throughAir(light, vPlace)), 1.0);
}`;

export const LEAF_DEPTH_FRAGMENT = `#version 300 es
precision highp float;
precision mediump sampler2DArray;
in highp vec3 vUv;
uniform sampler2DArray uLeaves;
${TWIGS_GLSL}
void main() {
  bool bare = vUv.z > ${BARE_LAYER}.0 - 0.5;
  float alpha = texture(uLeaves, vec3(vUv.xy, bare ? vUv.z - ${BARE_LAYER}.0 : vUv.z)).a;
  if (bare) alpha *= twigsAt(vUv.xy);
  if (alpha < ${ALPHA}) discard;
}`;
