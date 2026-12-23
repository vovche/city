// Screen-space pin shader of the issue markers. Every marker is one quad whose four vertices
// share the world anchor; the vertex shader spreads them by a fixed number of CSS pixels, so a
// pin keeps its size at any altitude. The fragment shader draws the pin as distance fields:
// a dark halo and a white ring around a coloured head (shape per kind) with an "!" glyph,
// readable on the dark blueprint and on the light city ground alike.
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';

/** Head radius, CSS pixels. */
export const HEAD_RADIUS_PX = 11;
/** Head centre above the anchor, head radii (the stem fills the gap). */
export const HEAD_Y_R = 2;
/** Half-width of the quad around a head and its bottom/top, head radii. */
export const QUAD_HALF_W_R = 1.45;
export const QUAD_BOTTOM_R = -0.5;
export const QUAD_TOP_R = HEAD_Y_R + 1.45;

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec2 uPxToClip;
uniform float uRadiusPx;
varying vec2 vP;
varying vec3 vFill;
varying vec2 vShapeFan;
void main(void) {
  vec4 c = viewProjection * vec4(position, 1.0);
  vP = uv;
  vFill = color.rgb;
  vShapeFan = uv2;
  if (c.w <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  c.xy += uv * uRadiusPx * uPxToClip * c.w;
  // Mid depth range (valid for both -1..1 and 0..1 conventions): never clipped by near/far.
  gl_Position = vec4(c.xy, 0.0, c.w);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vP;
varying vec3 vFill;
varying vec2 vShapeFan;
uniform float uAA;
const float HEAD_Y = ${HEAD_Y_R.toFixed(2)};
const float HALO = 0.2;
const float RING = 0.15;
const float HALO_ALPHA = 0.88;
const vec3 HALO_COL = vec3(0.04, 0.05, 0.07);
const vec3 RING_COL = vec3(1.0, 1.0, 1.0);
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}
float sdHex(vec2 p, float r) {
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}
float head(vec2 q, float s) {
  if (s < 0.5) return length(q) - 1.0;
  if (s < 1.5) return sdBox(q, vec2(0.9), 0.24);
  if (s < 2.5) return (abs(q.x) + abs(q.y) - 1.25) * 0.70710678;
  if (s < 3.5) return sdTri(q - vec2(0.0, -0.2), 1.32);
  return sdHex(q, 0.98);
}
void main(void) {
  float fan = vShapeFan.y;
  vec2 q = vP - vec2(fan, HEAD_Y);
  float hd = head(q, vShapeFan.x);
  float stem = sdSeg(vP, vec2(0.0), vec2(fan, HEAD_Y - 0.7)) - 0.13;
  float dot0 = length(vP) - 0.26;
  float d = min(hd, min(stem, dot0));
  float coverage = 1.0 - smoothstep(HALO - uAA, HALO, d);
  if (coverage <= 0.003) discard;
  float inside = 1.0 - smoothstep(-uAA, 0.0, d);
  vec3 col = mix(HALO_COL, RING_COL, inside);
  col = mix(col, vFill, 1.0 - smoothstep(-RING - uAA, -RING, hd));
  float glyph = min(sdSeg(q, vec2(0.0, -0.06), vec2(0.0, 0.5)) - 0.12, length(q - vec2(0.0, -0.44)) - 0.13);
  float lum = dot(vFill, vec3(0.2126, 0.7152, 0.0722));
  vec3 glyphCol = lum > 0.5 ? HALO_COL : RING_COL;
  col = mix(col, glyphCol, 1.0 - smoothstep(-uAA, 0.0, glyph));
  gl_FragColor = vec4(col, coverage * mix(HALO_ALPHA, 1.0, inside));
}
`;

/**
 * Depth test off and alpha blending on: pins show through roofs and terrain. `uPxToClip` is
 * written on every bind from the render size times the hardware scaling level (= CSS size),
 * so DPR and the `low` render scale never change the pin size; no work when nothing draws.
 */
export function issueMarkerMaterial(scene: Scene, name: string, radiusPx: number): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'uv', 'uv2', 'color'],
      uniforms: ['viewProjection', 'uPxToClip', 'uRadiusPx', 'uAA'],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.depthFunction = Constants.ALWAYS;
  material.setFloat('uRadiusPx', radiusPx);
  // One CSS pixel in head radii: the antialiasing band of every edge.
  material.setFloat('uAA', 1 / radiusPx);
  material.onBindObservable.add(() => {
    const engine = scene.getEngine();
    const scale = engine.getHardwareScalingLevel();
    const w = Math.max(1, engine.getRenderWidth() * scale);
    const h = Math.max(1, engine.getRenderHeight() * scale);
    material.getEffect()?.setFloat2('uPxToClip', 2 / w, 2 / h);
  });
  return material;
}
