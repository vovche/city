// The far land in GLSL: fields, woods with a body and a shaded rim, lakes that mirror the sky,
// lamps of villages at night, all in the light and the air of the town.
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { CITY_HALF_M, LAND_KIND } from './land-files';
import { FLAG_DEPTH_MASK } from '../page-format';
import { LAND_GLSL } from './land-glsl';
import { LAST_LINE_M } from './land-grid';

/** Height of the crowns over the ground, m. */
const WOODS_M = 15;
/** Over this distance the single trees hand over to the body of the woods, m. */
const HAND_OVER_M = 500;
/**
 * Flat layers of a tile step back in depth by up to this many pixels of slope (page-vertex.ts); the
 * land under them must step back farther, or it shows through from a kilometre on.
 */
const STEPS_BACK = 1.5 * (FLAG_DEPTH_MASK + 1);
/** Depth of what lies beyond the far plane: just before the sky. */
const FARTHEST = 1 - 2 ** -20;

const kind = (value: number): string => value.toFixed(3);

/** Capacity of the local survey window passed to the far-land shader. */
/** One cutout per tile: 5 × 5 of an aerial survey window, 6 × 6 of a small town. */
export const LAND_CUTOUT_LIMIT = 36;

export const ATTRIBUTE = { corner: 0, normal: 1, covered: 2 } as const;

export const LAND_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2DArray;
layout(location = ${ATTRIBUTE.corner}) in vec4 aCorner;   // x, z, height, metres to sink
layout(location = ${ATTRIBUTE.normal}) in vec4 aNormal;   // x, z, y
layout(location = ${ATTRIBUTE.covered}) in float aCovered; // detailed tiles above
uniform vec3 uWoods; // where the single trees end, m: in the town, outside; level of the picture per corner
uniform sampler2DArray uLandMap;
${FRAME_GLSL}
out highp vec3 vPlace;
out vec3 vNormal;
out float vCrowns; // height above the bare land, m
#ifdef SHOW_LAND
out float vCovered;
#endif
void main() {
  vec2 at = aCorner.xy;
  // The last line travels with the eye: nobody can fly to the end of the world.
  at += step(${LAST_LINE_M.toFixed(1)}, abs(at)) * uEye.xz;
  float covered = min(aCovered, 1.0);
  float away = distance(at, uEye.xz);
  float inRegion = step(max(abs(at.x), abs(at.y)), 15700.0);
  float woods = textureLod(uLandMap, vec3(at / 31280.0 + 0.5, 0.0), uWoods.z).a;
  woods = smoothstep(0.62, 0.9, woods) * inRegion;
  // Under a tile the land hides, but where its trees have ended the woods grow through it.
  float from = max(abs(at.x), abs(at.y)) < ${CITY_HALF_M}.0 ? uWoods.x : uWoods.y;
  float grown = woods * mix(1.0, smoothstep(from - ${HAND_OVER_M}.0, from, away), covered);
  float ground = aCorner.z - aCorner.w * covered * (1.0 - smoothstep(0.0, 0.3, grown));
  vCrowns = ${WOODS_M}.0 * grown;
#ifdef SHOW_LAND
  vCovered = covered;
#endif
  vPlace = vec3(at.x, ground + vCrowns, at.y) - uEye.xyz;
  vNormal = vec3(aNormal.x, aNormal.z, aNormal.y);
  gl_Position = uViewProjection * vec4(vPlace, 1.0);
  vec3 n = normalize(vNormal);
  float across = max(abs(dot(n, uRight.xyz)), abs(dot(n, uUp.xyz)));
  float back = uRight.w * across / max(abs(dot(n, vPlace)), 0.3) + 8.0 / 16777216.0;
  gl_Position.z += covered * (1.0 - smoothstep(0.0, 0.3, grown)) * ${STEPS_BACK.toFixed(1)} * back * gl_Position.w;
  gl_Position.z = min(gl_Position.z, ${FARTHEST.toFixed(8)} * gl_Position.w);
}`;

export const LAND_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
in highp vec3 vPlace;
in vec3 vNormal;
in float vCrowns;
#ifdef SHOW_LAND
in float vCovered;
#endif
out vec4 colour;
#ifdef SURVEY_CUTOUTS
uniform highp vec4 uLandCutouts[${LAND_CUTOUT_LIMIT}];
uniform int uLandCutoutCount;
#endif
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
${LAND_GLSL}

/** Lamps of a village as round dots, however flat the view; fades into an even glow far away. */
vec3 villageLamps(vec2 p, vec2 dx, vec2 dy, float distance) {
  const float CELL = 46.0;
  vec2 cell = floor(p / CELL);
  vec2 lamp = (cell + 0.3 + 0.4 * vec2(hash21(cell), hash21(cell + 31.7))) * CELL;
  vec2 d = lamp - p;
  // The same way counted in pixels of the screen.
  float area = dx.x * dy.y - dx.y * dy.x;
  vec2 onScreen = vec2(d.x * dy.y - d.y * dy.x, dx.x * d.y - dx.y * d.x) / (abs(area) + 1e-6);
  float dot2 = dot(onScreen, onScreen);
  float on = step(0.45, hash21(cell + 7.3));
  vec3 tone = mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.8, 0.52), hash21(cell + 3.1));
  float bright = min(3.0, 2600.0 / distance);
  float crowded = smoothstep(0.35, 1.2, max(length(dx), length(dy)) / CELL);
  return tone * on * mix(bright * exp(-dot2 * 0.9), 0.05 * bright, crowded);
}

void main() {
  vec3 P = vPlace + uEye.xyz;
  vec2 dx = dFdx(P.xz), dy = dFdy(P.xz);
#ifdef SURVEY_CUTOUTS
  for (int i = 0; i < uLandCutoutCount; i++) {
    vec4 bounds = uLandCutouts[i];
    if (all(greaterThanEqual(P.xz, bounds.xy)) && all(lessThanEqual(P.xz, bounds.zw))) discard;
  }
#endif
  float distance = length(vPlace);
  float pixel = max(length(dx), length(dy));
  vec3 V = -vPlace / distance;
  vec3 N = normalize(vNormal);
  vec4 land = landAt(raggedPlace(P.xz, pixel), dx, dy);
  float water = 1.0 - smoothstep(0.12, 0.36, land.a);

  if (water > 0.5) {
    // A lake seen from afar: a dark body under a mirror that ripples only blur.
    vec3 up = vec3(0.0, 1.0, 0.0);
    float facing = max(V.y, 0.02);
    vec3 R = vec3(-V.x, max(V.y, 0.03), -V.z);
    float share = 0.02 + 0.98 * pow(1.0 - facing, 5.0) * 0.72;
    vec3 body = vec3(0.022, 0.028, 0.02) * (ambientLight(up) + uSunLight.rgb * max(uSun.y, 0.0));
    colour = vec4(display(throughAir(mix(body, skyMirror(normalize(R), 0.22), share), vPlace)), 1.0);
    return;
  }

  float woods = woodsOf(land.a);
  vec3 albedo = land.rgb;
  float sunlit = 1.0;
  if (woods < 1.0) albedo *= mix(landGrain(P.xz, pixel), 1.0, woods);
  if (woods > 0.0) sunlit = mix(1.0, crownShade(P.xz, pixel), woods);
#ifndef LEAN
  if (uSun.w < 0.9 && woods < 0.95) {
    // The shade of a wood on the field beside it.
    float throwM = min(${WOODS_M}.0 / max(uSun.y, 0.1), 130.0);
    float shade = woodsOf(landAt(P.xz + normalize(uSun.xz) * throwM * 0.6, dx, dy).a);
    sunlit *= 1.0 - 0.75 * shade * (1.0 - woods);
  }
#endif
  float facing = max(dot(N, uSun.xyz), 0.0);
  vec3 sky = ambientLight(N);
  vec3 light = albedo * (sky * mix(1.0, sunlit, 0.4)
    + uSunLight.rgb * facing * sunlit * cloudShare(P.xz) + lampLight(P, N));
  // The faint shine that the ground of the tiles has too: without it their end shows as a step.
  light += sky * mirrorShare(vec3(0.04), 0.95, max(dot(N, V), 0.0));
  if (uSun.w > 0.0) {
    float built = smoothstep(${kind(0.53)}, ${kind(LAND_KIND.built - 0.03)}, land.a)
      * (1.0 - smoothstep(${kind(LAND_KIND.built + 0.03)}, ${kind(0.7)}, land.a));
    if (built > 0.0) light += built * uSun.w * uSun.w * villageLamps(P.xz, dx, dy, distance);
  }
#ifdef SHOW_LAND
  // Pink: beyond the tiles. Green: woods over a tile. Yellow: a fault, it shows through a tile.
  // Blue: the body of a wood hides a tile where no wood stands.
  bool under = vCovered > 0.999;
  colour = !under ? vec4(1.0, 0.0, 1.0, 1.0) : vCrowns < 0.5 ? vec4(1.0, 1.0, 0.0, 1.0)
    : woods > 0.2 ? vec4(0.0, 1.0, 0.0, 1.0) : vec4(0.0, 0.0, 1.0, 1.0);
  return;
#endif
  colour = vec4(display(throughAir(light, vPlace)), 1.0);
}`;
