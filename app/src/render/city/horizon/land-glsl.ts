// How shaders read the pictures of the far land: the far land itself and the bare ground of the
// region tiles that stand in it, so that both have the same colours by construction.
import {
  CITY_HALF_M,
  LAND_KIND,
  LAND_LAYER,
  REGION_HALF_M,
  TOWN_HALF_M,
  TOWN_USED_M,
} from './land-files';

const f = (value: number): string => value.toFixed(7);

/** Width of the band where the lawns at the rim of the town take over the colours outside, m. */
const RIM_M = 300;
/** Lawns of the town keep their own look up to here, and have lost it there, m from the eye. */
const OWN_UNTIL_M = [260, 1000] as const;
/** Red + green + blue of a mean lawn: what the grit of its scan is measured against. */
const GRIT_MEAN = 0.19;

/** The mirrored town would lie 10.5 km beyond the rim: by then only broad tones are left, m. */
const PLAIN_FROM_M = [4000, 9500] as const;

/** Needs `precision highp sampler2DArray` and NOISE_GLSL. */
export const LAND_GLSL = `
uniform sampler2DArray uLandMap; // far land: linear reflectance, kind of land (land-files.ts)
#ifdef LEAN
const float PLAIN_LEVEL = 7.0;
#else
const float PLAIN_LEVEL = 8.0;
#endif
/** Reflectance and kind at p in the world; dx, dy: how p changes from pixel to pixel. */
vec4 landAt(vec2 p, vec2 dx, vec2 dy) {
  bool town = max(abs(p.x), abs(p.y)) < ${TOWN_USED_M.toFixed(1)};
  float scale = town ? ${f(1 / (2 * TOWN_HALF_M))} : ${f(1 / (2 * REGION_HALF_M))};
  float layer = town ? ${LAND_LAYER.town}.0 : ${LAND_LAYER.region}.0;
  vec4 land = textureGrad(uLandMap, vec3(p * scale + 0.5, layer), dx * scale, dy * scale);
  // Beyond the known country the picture goes on mirrored: woods and fields, but no second town.
  float past = max(abs(p.x), abs(p.y)) - ${REGION_HALF_M.toFixed(1)};
  if (past > 0.0) {
    if (land.a < ${LAND_KIND.woods - 0.15}) land.a = mix(land.a, ${LAND_KIND.open}, smoothstep(0.0, 1500.0, past));
    vec4 plain = textureLod(uLandMap, vec3(p * scale + 0.5, layer), PLAIN_LEVEL);
    land = mix(land, vec4(plain.rgb, ${LAND_KIND.open}), smoothstep(${PLAIN_FROM_M[0]}.0, ${PLAIN_FROM_M[1]}.0, past));
  }
  return land;
}
/** The place whose colour a pixel shows: ragged borders of fields instead of blurred ones. */
vec2 raggedPlace(vec2 p, float pixel) {
#ifdef LEAN
  return p;
#else
  float near = 1.0 - smoothstep(2.0, 6.0, pixel);
  if (near <= 0.0) return p;
  vec2 bend = vec2(noise(p / 9.0), noise(p.yx / 9.0 + 5.2)) + 0.5 * vec2(noise(p / 2.6), noise(p.yx / 2.6 + 9.1));
  return p + near * 15.0 * (bend - 0.75);
#endif
}
/** What the pictures are too coarse for: stands and gaps of grass, about 1; pixel in metres. */
float landGrain(vec2 p, float pixel) {
  float grain = 0.16 * (noise(p / 47.0) - 0.5) * (1.0 - smoothstep(14.0, 40.0, pixel));
#ifndef LEAN
  float fine = 1.0 - smoothstep(2.5, 7.0, pixel);
  if (fine > 0.0) grain += 0.2 * fine * (noise(p / 8.5) - 0.5);
  float finest = 1.0 - smoothstep(0.6, 1.8, pixel);
  if (finest > 0.0) grain += finest * (0.26 * (noise(p / 2.3) - 0.5) + 0.2 * (noise(p.yx / 0.9) - 0.5));
#endif
  return 1.0 + grain;
}
/** 1 in the woods. */
float woodsOf(float kind) { return smoothstep(0.66, 0.84, kind); }
/** The nearest crown, about 1 apart: the way from its middle to p, its own brightness 0..1. */
vec3 crownAt(vec2 p) {
  vec2 cell = floor(p);
  vec3 best = vec3(1.0, 0.0, 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 corner = cell + vec2(i & 1, i >> 1);
    float dice = hash21(corner);
    vec2 d = p - corner - 0.8 * vec2(dice, hash21(corner + 17.3)) + 0.4;
    if (dot(d, d) < dot(best.xy, best.xy)) best = vec3(d, fract(dice * 57.0));
  }
  return best;
}
/** Crowns seen from outside, as share of the sun they catch: about 0.8. */
float crownShade(vec2 place, float pixel) {
  // Turned, so that the grid of the noise never runs along the view of a compass direction.
  vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * place;
  float wide = noise(p / 41.0);
  float shade = 0.82 + 0.45 * (wide - 0.5);
#ifndef LEAN
  vec2 toSun = mat2(0.8, 0.6, -0.6, 0.8) * normalize(uSun.xz + 1e-4);
  shade += 0.6 * (wide - noise((p + toSun * 12.0) / 41.0));
  float near = 1.0 - smoothstep(2.5, 8.0, pixel);
  if (near > 0.0) {
    // Every crown is a dome: bright towards the sun, with night between it and the next one.
    vec3 crown = crownAt(p / 8.5 + 0.5 * vec2(noise(p / 19.0), noise(p.yx / 23.0 + 3.1)));
    float rim = smoothstep(0.28, 0.72, length(crown.xy));
    float dome = 0.28 + 0.8 * dot(crown.xy, toSun) * (1.0 - rim) - 0.62 * rim + 0.4 * (crown.z - 0.5);
    dome += 0.5 * (1.0 - smoothstep(0.5, 1.5, pixel)) * (noise(p / 1.9) - 0.5);
    shade += near * dome;
  }
#endif
  return clamp(shade, 0.16, 1.6);
}
/**
 * Colour of open ground of the tiles at p, own without it: the region wears the far land, the town
 * does so far from the eye and at its rim, so nothing changes where the tiles end. distance: m.
 */
vec3 onLand(vec3 own, vec2 p, float distance) {
  float beyond = max(abs(p.x), abs(p.y)) - ${CITY_HALF_M.toFixed(1)};
  // From afar lawns of the town are gardens, fields and rough pasture too.
  float share = max(smoothstep(-${RIM_M.toFixed(1)}, -10.0, beyond),
    smoothstep(${OWN_UNTIL_M[0]}.0, ${OWN_UNTIL_M[1]}.0, distance));
  if (share <= 0.0) return own;
  vec2 dx = dFdx(p), dy = dFdy(p);
  float pixel = max(length(dx), length(dy));
  vec4 land = landAt(raggedPlace(p, pixel), dx, dy);
  // Black: there is no far land (an old package, or it is switched off) or not yet.
  if (land.r + land.g <= 0.0) return own;
  float crowns = woodsOf(land.a) * smoothstep(120.0, 420.0, distance);
  vec3 far = land.rgb * mix(landGrain(p, pixel), crownShade(p, pixel), crowns);
  // Close by, the blades and stones of the own scan show through.
  float grit = dot(own, vec3(1.0)) / ${GRIT_MEAN.toFixed(3)};
  far *= mix(1.0, clamp(grit, 0.5, 1.7), 0.8 * (1.0 - smoothstep(30.0, 140.0, distance)));
  return mix(own, far, share);
}
`;
