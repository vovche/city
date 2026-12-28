// Unpacks a vertex of a page (page-format.ts) and looks up what it is made of. With DEPTH_ONLY it
// only places it, for shadow maps. With LOOSE the corner belongs to a body that broke off
// (loose-format.ts): its place counts from the middle of the body.
import { FACADE_KIND_STEP, FACADE_STYLE_STEP } from '../facade-contract';
import { LOOK_KIND, SEALED_KINDS } from '../look-kinds';
import { FRAME_GLSL } from '../../light/frame-block';
import { SKY_GLSL } from '../../light/light-glsl';
import { LOOK_GLSL } from '../look-table';
import { LOOSE_STEPS } from '../loose-format';
import { PAGE_HEADER_VECTORS } from '../page-uniforms';
import {
  CELLS_PER_SIDE,
  FINE_CELLS,
  FLAG_DEPTH_MASK,
  FLAG_GROUP_SHIFT,
  FOOT_STEP_M,
  HEIGHT_STEPS,
  KEY_FRAME_BITS,
  MAX_FRAMES,
} from '../page-format';

/** Bodies that can fly or lie about at once. */
export const LOOSE_POSES = 96;

/** Attribute places of a page; the position run and the surface run (page-format.ts). */
export const ATTRIBUTE = { place: 0, normal: 1, foot: 2, uv: 3, more: 4 } as const;

/**
 * What the colour shaders get. The look is read once per vertex: all corners of a triangle carry
 * the same one. No `flat` here: D3D would add a geometry shader for it.
 */
export const varyings = (way: 'in' | 'out'): string => `
${way} highp vec3 vPlace;   // from the eye, m
${way} vec3 vNormal;
${way} highp vec2 vUv;      // texture coordinates of the model
${way} highp vec2 vScan;    // repeats of the scanned surface, laid on the world
${way} vec4 vMore;          // ambient visibility, height above the ground m, seed, wear
${way} vec3 vAmbient;       // light of the sky for this normal
${way} vec4 vTint;          // colour factor of the scan, layer
${way} vec4 vLook;          // roughness, kind (look-rules.ts), strength of the relief, trait + size of the scan
${way} vec3 vGlow;
`;

export const PAGE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = ${ATTRIBUTE.place}) in vec4 aPlace;
layout(location = ${ATTRIBUTE.normal}) in vec2 aNormal;
layout(location = ${ATTRIBUTE.foot}) in vec2 aFoot;
layout(location = ${ATTRIBUTE.uv}) in vec2 aUv;
layout(location = ${ATTRIBUTE.more}) in vec4 aMore;
#ifdef LOOSE
uniform vec4 uPage;
#else
// The tile, fine cells and larger frames share a single upload (page-uniforms.ts).
uniform vec4 uPageData[${PAGE_HEADER_VECTORS + MAX_FRAMES - FINE_CELLS}];
#endif
${FRAME_GLSL}
#ifdef LOOSE
// Per body the turn from its axes to the world, row by row, and its middle.
layout(std140) uniform LoosePoses { vec4 uPose[${LOOSE_POSES * 3}]; };
#endif
#ifndef DEPTH_ONLY
${SKY_GLSL}
${LOOK_GLSL}
${varyings('out')}
#endif
void main() {
  int key = int(aPlace.w) & 65535;
#ifdef LOOSE
  int body = int(aMore.w * 255.0 + 0.5) * 3;
  mat3 turned = transpose(mat3(uPose[body].xyz, uPose[body + 1].xyz, uPose[body + 2].xyz));
  vec3 local = turned * (aPlace.xyz / ${LOOSE_STEPS}.0)
    + vec3(uPose[body].w, uPose[body + 1].w, uPose[body + 2].w);
#else
  vec4 uPage = uPageData[0]; // middle of the tile from the eye, first row of looks
  vec4 uCells = uPageData[1]; // size of a fine cell, step in it, middle x and z
  int frame = key & ${(1 << KEY_FRAME_BITS) - 1};
  vec4 f = frame < ${FINE_CELLS}
    ? vec4((vec2(frame % ${CELLS_PER_SIDE}, frame / ${CELLS_PER_SIDE}) - ${((CELLS_PER_SIDE - 1) / 2).toFixed(1)}) * uCells.x, uCells.y, 0.0)
    : uPageData[${PAGE_HEADER_VECTORS} + frame - ${FINE_CELLS}];
  vec3 local = vec3(aPlace.x * f.z + f.x, aPlace.y / ${HEIGHT_STEPS}.0, aPlace.z * f.z + f.y);
#endif
  vec3 p = local + uPage.xyz;
  gl_Position = uViewProjection * vec4(p, 1.0);
  int flags = int(aMore.y * 255.0 + 0.5);
  if (((int(uUp.w) >> (flags >> ${FLAG_GROUP_SHIFT})) & 1) == 1) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#ifndef DEPTH_ONLY
  vec3 n = vec3(aNormal.x, 1.0 - abs(aNormal.x) - abs(aNormal.y), aNormal.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
  n = normalize(n);
#ifdef LOOSE
  n = turned * n;
#endif
  // Flat layers a few centimetres apart: each steps back by as much depth as a pixel spans.
  float under = float(flags & ${FLAG_DEPTH_MASK});
  if (under > 0.0) {
    float across = max(abs(dot(n, uRight.xyz)), abs(dot(n, uUp.xyz)));
    float step = uRight.w * across / max(abs(dot(n, p)), 0.3) + 8.0 / 16777216.0;
    gl_Position.z += under * step * gl_Position.w;
  }
#ifdef LOOSE
  Look look = lookAt(key);
#else
  Look look = lookAt(int(uPage.w) + (key >> ${KEY_FRAME_BITS}));
#endif
#if defined(ONLY_SEALED) || defined(ONLY_SOIL)
  // The ground is drawn by two programs, each leaves out what belongs to the other.
  int kind = int(look.kind + 0.5);
  bool sealed = ${SEALED_KINDS.map(kind => `kind == ${kind}`).join(' || ')};
#ifdef ONLY_SEALED
  if (!sealed) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#else
  if (sealed) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif
#endif
  vPlace = p;
  vNormal = n;
  vUv = aUv;
  // Scans lie flat on the ground; on walls and slopes they run along the level and down the fall,
  // so they never stretch. Whole repeats of the tile's own place are dropped: a float has no
  // digits for them.
  float level = under > 0.0 ? 0.75 : 0.985;
  vec3 along = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-6, 0.0, 0.0));
#ifdef LOOSE
  vScan = aUv * look.repeats;
#else
  vScan = look.ownUv > 0.5 ? aUv * look.repeats : abs(n.y) > level
    ? local.xz * look.repeats + fract(uCells.zw * look.repeats)
    : vec2(dot(local, along), -dot(local, cross(n, along))) * look.repeats;
#endif
  vMore = vec4(aMore.x, aFoot.x * ${(255 * FOOT_STEP_M).toFixed(2)}, aFoot.y, aMore.z);
  vAmbient = ambientLight(n);
  vTint = vec4(look.tint, look.layer);
  vLook = vec4(look.rough, look.kind, look.relief, look.trait + min(look.repeats, 1.0) * 0.99);
  vGlow = look.glow;
  // Bays without the kind of their side: hundreds would leave the fragment shader no digits for
  // the size of a pixel.
  if (look.kind == ${LOOK_KIND.facade}.0) {
    float side = floor(aUv.x / ${FACADE_KIND_STEP}.0 + 0.001);
    vUv.x -= side * ${FACADE_KIND_STEP}.0;
    vLook.z += side * ${FACADE_STYLE_STEP}.0;
  }
#endif
}`;

export const DEPTH_FRAGMENT = `#version 300 es
precision highp float;
void main() {}`;
