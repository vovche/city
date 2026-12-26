// Far trees: one upright picture each, turned to the eye. No vertex buffer: every number of a tree
// is read from a texture by the number of the corner.
import { FRAME_GLSL } from '../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../light/light-glsl';
import {
  GROUND_STEP_M,
  HEIGHT_STEP_M,
  PLACE_STEP_M,
  RECORD_BITS,
  RECORDS_WIDE,
} from './far-records';
import { OPEN_FROM } from './far-camera';
import { TILE_COLUMNS, TILE_ROWS } from './far-pictures';
import { LEAF_LIGHT_GLSL, TREE_TONE_GLSL } from './leaf-light';
import { SHADE_STEP_M, WIDTHS } from './plants';
import { SPECIES, SPECIES_NUMBER, type Species } from './species';
import { HEIGHT_RANGE_M, NORMAL_HEIGHT_M } from './tree-choice';
import { LIGHT_HEIGHTS_M, LIGHT_HEIGHTS_FROM_M } from './far-light';

const varyings = (way: 'in' | 'out'): string => `
${way} highp vec3 vPlace;
${way} highp vec2 vAt;      // place on the picture, 0..1 from the lower left corner
${way} vec4 vTile;          // first tile of the lower and the upper row, next side, picture
${way} vec4 vPick;          // share of the next side, share of the upper row, finer level, fade
${way} vec4 vSite;          // shade, sky, height, seed
${way} vec3 vRight;
${way} vec3 vUp;
${way} vec3 vBack;
${way} vec3 vLeaves;
${way} vec3 vWood;
${way} vec3 vSkyUp;
${way} vec3 vSkySide;
${way} float vBare;
`;

const EVERGREEN_TEST = ['spruce', 'pine', 'blue_spruce', 'thuja']
  .map(name => `species == ${SPECIES_NUMBER[name as Species]}`)
  .join(' || ');

export const FAR_VERTEX = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uPlants;
uniform highp sampler2D uPlantLight;
uniform highp sampler2D uFarColours;
#ifdef LISTED
uniform highp sampler2D uList;
#endif
uniform vec4 uOrigin;                     // corner of the records from the eye, begin of the static forest
uniform vec4 uReach;                      // thinning begins, end of the forest, pixels per radian, tile height
uniform vec4 uKinds[${SPECIES.length}];   // picture, half width over height, crown begins, 0
${FRAME_GLSL}
${SKY_GLSL}
${TREE_TONE_GLSL}
${varyings('out')}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  int id = gl_VertexID >> 2;
  float fade = 1.0;
#ifdef LISTED
  // The trees around the eye come from a list with their share in the change of models.
  vec4 entry = texelFetch(uList, ivec2(id, 0), 0);
  id = int(entry.x);
  fade = entry.y;
#endif
  ivec2 cell = ivec2(id % ${RECORDS_WIDE}, id / ${RECORDS_WIDE});
  uvec4 r = texelFetch(uPlants, cell, 0);
  uint tall = r.z >> ${RECORD_BITS.height};
  if (tall == 0u) return;
  float height = float(tall) * ${HEIGHT_STEP_M.toFixed(3)};
  vec3 foot = vec3(float(r.x & 0x1ffffu), 0.0, float(r.y & 0x1ffffu)) * ${PLACE_STEP_M.toFixed(3)}
    + vec3(uOrigin.x, float(r.z & 0xffffu) * ${GROUND_STEP_M.toFixed(6)} + uOrigin.y, uOrigin.z);
  vec3 middle = foot + vec3(0.0, height * 0.5, 0.0);
  float far = length(middle);
#ifndef LISTED
  // The same measure as in tree-choice.ts: the list ends where this forest begins.
  float away = far * sqrt(${NORMAL_HEIGHT_M.toFixed(1)}
    / clamp(height, ${HEIGHT_RANGE_M[0].toFixed(1)}, ${HEIGHT_RANGE_M[1].toFixed(1)}));
  if (away < uOrigin.w) return;
#endif
  // Far away fewer trees stand for all of them; each shrinks away at its own distance.
  float rank = float((r.w >> 16u) & 255u) / 255.0;
  float share = min(1.0, uReach.x / far);
  float stay = clamp((share - rank) * 12.0 + 1.0, 0.0, 1.0) * clamp((uReach.y - far) / 120.0, 0.0, 1.0);
  if (stay <= 0.0) return;
  int species = int((r.x >> ${RECORD_BITS.species}u) & 31u);
  vec4 kind = uKinds[species];
  float seed = float((r.y >> ${RECORD_BITS.seed}u) & 255u) / 255.0;
  const vec4 widths = vec4(${WIDTHS.map(w => w.toFixed(2)).join(', ')});
  float size = stay * inversesqrt(max(share, 0.12));
  float wide = kind.y * height * widths[int((r.x >> ${RECORD_BITS.width}u) & 3u)] * size;
  float high = height * mix(1.0, size, 0.35) * min(1.0, stay * 2.0);

  vec3 back = -normalize(middle);
  back.y = max(back.y, 0.0);
  back = normalize(back + vec3(1e-4, 0.0, 0.0));
  vec3 right = normalize(vec3(back.z, 0.0, -back.x));
  vec3 up = cross(back, right);
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1);
  float halfHigh = high * 0.5 * length(back.xz) + wide * back.y;
  vec3 p = foot + vec3(0.0, high * 0.5, 0.0) + right * (corner.x * 2.0 - 1.0) * wide
    + up * (corner.y * 2.0 - 1.0) * halfHigh;
  gl_Position = uViewProjection * vec4(p, 1.0);

  float turn = (atan(back.z, back.x) / 6.2831853 + seed) * 8.0;
  float side = floor(turn);
  float rise = asin(clamp(back.y, 0.0, 1.0)) / 0.7853982;
  float row = min(floor(rise), 1.0);
  vPlace = p;
  vAt = corner;
  vTile = vec4(mod(side, 8.0), mod(side + 1.0, 8.0), row, kind.x);
  vPick = vec4(smoothstep(0.3, 0.7, turn - side), smoothstep(0.3, 0.7, rise - row),
    max(log2(uReach.w * far / (uReach.z * height)) - 0.35, 0.0), fade);
  vec4 light = texelFetch(uPlantLight, cell, 0);
  float shade = max(float(r.w & 255u) * ${SHADE_STEP_M.toFixed(3)},
    light.r * ${LIGHT_HEIGHTS_M.toFixed(2)} - ${LIGHT_HEIGHTS_FROM_M.toFixed(1)});
  vSite = vec4(shade, float((r.w >> 8u) & 255u) / 255.0 * light.g, height, seed);
  vRight = right;
  vUp = up;
  vBack = back;
  vec3 tone = treeTone(seed, float((r.x >> ${RECORD_BITS.dry}u) & 1u));
  vec3 leaves = texelFetch(uFarColours, ivec2(int(kind.x), 0), 0).rgb;
  vec3 wood = texelFetch(uFarColours, ivec2(int(kind.x), 1), 0).rgb;
  vLeaves = leaves * leaves * tone;
  // Spruce, pine, blue spruce, thuja stay green under their snow; the others stand bare.
  bool evergreen = ${EVERGREEN_TEST};
  vBare = uSeason.x > 0.0 && !evergreen ? 1.0 : 0.0;
  if (uSeason.x > 0.0 && evergreen) vLeaves = mix(vLeaves, vec3(0.45, 0.5, 0.57), 0.45);
  vWood = wood * wood;
  vSkyUp = ambientLight(vec3(0.0, 1.0, 0.0));
  vSkySide = ambientLight(vec3(back.x, 0.0, back.z));
}`;

export const FAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2DArray;
${varyings('in')}
out vec4 colour;
uniform sampler2DArray uFarPictures;
uniform vec2 uTile; // half a pixel of a tile
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
${LEAF_LIGHT_GLSL}
/** Row 0 at eye level, 1 from 45 degrees above, 2 the one picture from the top. */
vec4 tileAt(float row, float side) {
  float tile = row > 1.5 ? 16.0 : floor(row + 0.5) * 8.0 + side;
  vec2 corner = vec2(mod(tile + 0.5, ${TILE_COLUMNS}.0) - 0.5, floor((tile + 0.5) / ${TILE_COLUMNS}.0));
  vec2 uv = (corner + clamp(vAt, uTile, 1.0 - uTile)) / vec2(${TILE_COLUMNS}.0, ${TILE_ROWS}.0);
  return textureLod(uFarPictures, vec3(uv, vTile.w), vPick.z);
}
/** Two pictures, each with the weight of what it covers. */
vec4 blend(vec4 a, vec4 b, float t) {
  vec2 w = vec2((1.0 - t) * a.a, t * b.a) + 1e-4;
  return vec4((a.rgb * w.x + b.rgb * w.y) / (w.x + w.y), w.x + w.y);
}
vec4 rowAt(float row) {
  vec4 one = tileAt(row, vTile.x);
  if (row > 1.5 || vPick.x < 0.01) return one;
  return blend(one, tileAt(row, vTile.y), vPick.x);
}
void main() {
  if (isFadedOut(vPick.w, gl_FragCoord.xy)) discard;
  // A tree that is seen between two directions shows both pictures; phones take the nearer one.
#ifdef LEAN
  vec4 picture = tileAt(vTile.z + step(0.5, vPick.y), vPick.x < 0.5 ? vTile.x : vTile.y);
#else
  vec4 picture = rowAt(vTile.z);
  if (vPick.y > 0.01) picture = blend(picture, rowAt(vTile.z + 1.0), vPick.y);
#endif
  if (vBare > 0.5) {
    // A lace of twigs: most of the crown lets the sky through, the trunk stays.
    float leafy = smoothstep(${(OPEN_FROM * 0.25).toFixed(2)}, ${(OPEN_FROM * 0.75).toFixed(2)}, picture.z);
    float lace = step(0.62, ditherAt(gl_FragCoord.xy + 17.0));
    picture.a *= mix(1.0, lace, leafy);
  }
#ifdef SMOOTH_EDGE
  float cover = clamp(picture.a * 1.35 - 0.08, 0.0, 1.0);
  if (cover < 0.06) discard;
#else
  float cover = 1.0;
  if (picture.a < 0.4) discard;
#endif
  vec2 bend = picture.xy * 2.0 - 1.0;
  vec3 N = normalize(vRight * bend.x + vUp * bend.y + vBack * sqrt(max(1.0 - dot(bend, bend), 0.04)));
  Site s;
  s.height = vAt.y * vSite.z;
  s.open = vSite.y;
  s.shadowTop = vSite.x;
  float wood = 1.0 - smoothstep(${(OPEN_FROM * 0.25).toFixed(2)}, ${(OPEN_FROM * 0.75).toFixed(2)}, picture.z);
  // Small pictures even out what lies deep in the crown and what stands out: both are brought back.
  // Where bark meets leaves the channel means neither, so nothing gets darker than the inside.
  float leafOpen = (picture.z - ${OPEN_FROM.toFixed(2)}) / ${(1 - OPEN_FROM).toFixed(2)};
  float open = max(leafOpen * 1.35 - 0.2, mix(0.22, 0.7, wood));
  vec3 albedo = mix(vBare > 0.5 ? vec3(0.17, 0.16, 0.17) : vLeaves, vWood, wood);
  vec3 sky = mix(vSkySide, vSkyUp, clamp(N.y, 0.0, 1.0)) * (0.7 + 0.3 * clamp(N.y + 1.0, 0.0, 1.0));
  vec3 light = litCrown(albedo, vPlace, N, sky, s, open, 0.5 * (1.0 - wood));
  colour = vec4(display(throughAir(light, vPlace)), cover);
}`;
