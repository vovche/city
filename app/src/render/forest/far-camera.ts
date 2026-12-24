// The programs that take the pictures of the far trees (far-pictures.ts).
import { TREE_ALPHA_TEST, TREE_TINT_GLSL } from './tree-format';
import { PLACE_STEPS } from './tree-library';
import { TREE_ATTRIBUTE } from './tree-shaders';

/** Blue: below this a pixel is wood, from here to 1 goes the openness of the leaves. */
export const OPEN_FROM = 0.35;

export const CAMERA_VERTEX = `#version 300 es
precision highp float;
layout(location = ${TREE_ATTRIBUTE.place}) in vec4 aPlace;
layout(location = ${TREE_ATTRIBUTE.normal}) in vec4 aNormal;
layout(location = ${TREE_ATTRIBUTE.uv}) in vec2 aUv;
layout(location = ${TREE_ATTRIBUTE.kind}) in vec4 aKind;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec4 uScale; // 1 / half width, 1 / half height, height of the middle, 1 / depth
out vec3 vUv;
out vec4 vShape;
out vec3 vTint;
${TREE_TINT_GLSL}
void main() {
  vec3 p = aPlace.xyz / ${PLACE_STEPS}.0 - vec3(0.0, uScale.z, 0.0);
  gl_Position = vec4(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y, -dot(p, uBack) * uScale.w, 1.0);
  vUv = vec3(aKind.y > 0.5 ? aUv / 65535.0 : aUv / 4096.0, aKind.x);
  vec3 n = normalize(aNormal.xyz);
  vShape = vec4(dot(n, uRight), dot(n, uUp), aNormal.w, aKind.y);
  vTint = aKind.y > 0.5 ? treeTint(aKind.z / 255.0) : vec3(1.0);
}`;

export const CAMERA_FRAGMENT = `#version 300 es
precision highp float;
precision mediump sampler2DArray;
in vec3 vUv;
in vec4 vShape;
in vec3 vTint;
uniform sampler2DArray uLeaves;
uniform sampler2DArray uBarks;
layout(location = 0) out vec4 shape;
layout(location = 1) out vec4 tint;
void main() {
  vec4 leaf = vShape.w > 0.5 ? texture(uLeaves, vUv) : vec4(texture(uBarks, vUv).rgb, 1.0);
  if (leaf.a < ${TREE_ALPHA_TEST.toFixed(2)}) discard;
  float open = vShape.w > 0.5 ? mix(${OPEN_FROM.toFixed(2)}, 1.0, vShape.z) : 0.0;
  shape = vec4(vShape.xy * 0.5 + 0.5, open, 1.0);
  tint = vec4(sqrt(leaf.rgb * vTint), 1.0);
}`;

/** Reads the scratch with whole pixels of a coarser level and takes the coverage out again. */
export const COPY = `#version 300 es
precision highp float;
uniform highp sampler2D uFrom;
uniform vec4 uTile; // corner in the target, 1 / size
uniform float uLevel;
out vec4 colour;
void main() {
  vec2 at = (gl_FragCoord.xy - uTile.xy) * uTile.zw;
  vec4 c = textureLod(uFrom, at, uLevel);
  // Empty places take what is next to them: a filter at the rim reads them too.
  vec4 near = c;
  for (float up = 1.0; up < 9.0 && near.a < 0.02; up++) near = textureLod(uFrom, at, uLevel + up);
  colour = vec4(near.rgb / max(near.a, 1e-3), c.a);
}`;

/** Mean colour of everything the scratch shows. */
export const MEAN = `#version 300 es
precision highp float;
uniform highp sampler2D uFrom;
out vec4 colour;
void main() {
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 48; y++)
    for (int x = 0; x < 32; x++)
      sum += textureLod(uFrom, (vec2(x, y) + 0.5) / vec2(32.0, 48.0), 1.0);
  colour = vec4(sum.rgb / max(sum.a, 1e-3), 1.0);
}`;
