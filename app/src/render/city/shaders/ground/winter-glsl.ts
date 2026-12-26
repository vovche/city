// The ground in winter, as a town lives in it: cleared streets are dark and wet with brown slush and
// ridges of ploughed snow, small streets are trampled snow cut by muddy ruts, pavements are trodden
// grey. Needs GROUND_KIT_GLSL and FRAME_GLSL (uSeason, winterDone of the fragment head).
import { BLACK_ICE_GLSL } from '../../../../season/ice';

const COMMON = `
const vec3 SNOW_CLEAN = vec3(0.74, 0.76, 0.80);
const vec3 SNOW_DIRTY = vec3(0.36, 0.34, 0.31);
const vec3 SLUSH = vec3(0.155, 0.112, 0.072);
const vec3 MUD = vec3(0.066, 0.046, 0.028);

float lumpAt(vec2 p) {
  return snowNoise(p * 2.3) + 0.5 * snowNoise(p * 6.1 + 4.0);
}
/** Tilts the normal as lumps of snow of this height (0..1) lie. */
void lumps(inout Surface s, vec2 p, float high) {
#ifndef LEAN
  if (high <= 0.01) return;
  float here = lumpAt(p);
  vec2 slope = vec2(lumpAt(p + vec2(0.08, 0.0)) - here, lumpAt(p + vec2(0.0, 0.08)) - here);
  s.normal = normalize(s.normal + vec3(-slope.x, 0.0, -slope.y) * 2.6 * high);
#endif
}
/** Lays a matte or wet stuff over the surface. */
void lay(inout Surface s, vec3 tone, float rough, float share) {
  share = clamp(share, 0.0, 1.0);
  s.albedo = mix(s.albedo, tone, share);
  s.rough = mix(s.rough, rough, share);
  s.shade = mix(s.shade, max(s.shade, 0.92), share);
}
`;

export const WINTER_SEALED_GLSL = `${BLACK_ICE_GLSL}${COMMON}
/** One rut of a tyre at distance x from its middle line: 1 in it, 0 beside. */
float rut(float x, float half_, float soft) {
  return 1.0 - smoothstep(half_ - soft, half_ + soft, abs(x));
}
/** road: metres along the street and from its middle; halfWidth 0 = junction or yard. */
void winterRoad(inout Surface s, vec2 road, float halfWidth, bool main, vec2 p, float pixel,
    vec4 wide, vec4 close) {
  float grain = close.b - 0.5;
  float patch_ = snowNoise(p * 0.21);
  float ragged = snowNoise(p * 1.7) - 0.5 + 0.6 * (snowNoise(p * 7.0) - 0.5);
  bool cleared = main || halfWidth > 4.5;
  bool street = halfWidth > 0.0;
  float off = abs(road.y);
  // No driver keeps to one line: the ruts sway along the street.
  float sway = street ? (snowNoise(vec2(road.x * 0.055, halfWidth)) - 0.5) * 0.7
    + (snowNoise(vec2(road.x * 0.23, halfWidth + 3.0)) - 0.5) * 0.22 : 0.0;
  float lane = halfWidth < 4.2 ? halfWidth * 0.5 : halfWidth < 6.5 ? 2.2
    : (min(floor(off / 3.6), floor(halfWidth / 3.6) - 1.0) + 0.5) * 3.6;
  float x = off - lane + sway;
  float wheel = abs(x) - 0.76;
  float soft = 0.05 + pixel;
  float track = rut(wheel + 0.07 * ragged, 0.24, soft);
  // Older ruts of those who pulled out or cut the corner.
  float stray = street ? rut(off - halfWidth * 0.55 - (snowNoise(vec2(road.x * 0.09, 17.0)) - 0.5) * 2.6,
    0.11, soft) * step(0.42, snowNoise(vec2(road.x * 0.04, 5.0))) : 0.0;
  if (!street) {
    // Curving tracks over junctions and yards.
    float bend = snowNoise(p * 0.13) * 9.0 + snowNoise(p * 0.047) * 14.0;
    track = rut(fract((p.x + bend) * 0.42) - 0.5, 0.11, soft * 0.42);
    stray = rut(fract((p.y - bend) * 0.33) - 0.5, 0.06, soft * 0.33);
  }
  float fromKerb = street ? halfWidth - off : 9.0;
  if (cleared) {
    // Wet black asphalt; brown slush in broken streaks between the wheels and toward the kerb.
    s.albedo *= 0.55;
    s.rough = mix(0.3, 0.1, track);
    s.albedo *= 1.0 - 0.3 * track;
    s.normal = normalize(mix(s.normal, vec3(0.0, 1.0, 0.0), 0.5));
    float streak = street ? snowNoise(vec2(road.x * 0.45, road.y * 11.0)) * 0.6
      + snowNoise(vec2(road.x * 1.6, road.y * 27.0)) * 0.4 : snowNoise(p * 2.0);
    float between = street ? 1.0 - smoothstep(0.15, 0.55, abs(x)) : 0.0;
    float crown = street ? 1.0 - smoothstep(0.05, 0.55, off) : 0.0;
    float left = max(between * 0.75, crown) * (main ? 0.8 : 1.0);
    left = max(left, smoothstep(1.8, 0.6, fromKerb));
    float slush = smoothstep(0.66, 0.92,
      left * (0.4 + 0.3 * snowNoise(p * 0.07)) + patch_ * 0.3 + 0.55 * streak + 0.2 * ragged) * (1.0 - track);
    lay(s, SLUSH * (0.75 + 0.9 * streak + 0.6 * grain), 0.38, slush * 0.9);
    lumps(s, p, slush * 0.5);
    float clots = smoothstep(0.78, 0.9, snowNoise(p * 5.0) * 0.5 + snowNoise(p * 1.3) * 0.5) * slush;
    lay(s, SNOW_DIRTY * 1.4, 0.7, clots * left);
    lay(s, SLUSH, 0.25, smoothstep(0.55, 0.85, streak) * 0.35 * (1.0 - track));
    lay(s, MUD * 1.6, 0.14, stray * 0.6);
  } else {
    // Trampled snow, browned where wheels throw the mud.
    float splash = 1.0 - smoothstep(0.25, 1.15, abs(wheel) + 0.7 * ragged + 0.5 * (snowNoise(p * 0.8) - 0.5));
    vec3 snow = mix(SNOW_CLEAN, SNOW_DIRTY, smoothstep(0.2, 0.85, patch_ + 0.4 * ragged)) * (1.0 + 0.2 * grain);
    lay(s, snow, 0.8, 0.97);
    lay(s, SLUSH * (1.0 + 0.7 * grain), 0.5, splash * (0.55 + 0.45 * snowNoise(p * 0.5)));
    float wetRut = max(track, stray * 0.85);
    lay(s, MUD * (1.0 + 0.5 * grain + 1.2 * snowNoise(p * 2.6)), 0.45, wetRut * 0.92);
    // Water stands in the deepest stretches.
    lay(s, MUD * 0.6, 0.05, track * smoothstep(0.55, 0.68, snowNoise(p * 0.33 + 9.0)));
    lumps(s, p, (1.0 - wetRut) * 0.8);
    float lip = rut(abs(wheel) - 0.31 - 0.08 * ragged, 0.07, soft) * step(0.4, patch_ + ragged);
    lay(s, SNOW_CLEAN * 0.85, 0.85, lip * 0.7);
  }
  // Ploughed ridge along the kerb.
  float ridge = 1.0 - smoothstep(0.4, 0.95, fromKerb + 0.55 * ragged + 0.3 * (patch_ - 0.5));
  lay(s, mix(SNOW_DIRTY, SNOW_CLEAN, smoothstep(0.55, 0.0, fromKerb + 0.4 * ragged)) * (1.0 + 0.25 * grain),
    0.85, ridge);
  lay(s, SLUSH, 0.45, ridge * (1.0 - ridge) * 2.4);
  lumps(s, p, min(1.0, ridge * 1.3));
  float ice = blackIceAt(p) * (1.0 - ridge);
  if (ice > 0.0) {
    s.albedo = mix(s.albedo, s.albedo * 0.75 + vec3(0.02, 0.03, 0.045), ice);
    s.rough = mix(s.rough, 0.04, ice * 0.95);
    s.normal = normalize(mix(s.normal, vec3(0.0, 1.0, 0.0), ice));
  }
}
/** Road paint shows through what the wheels leave. */
void winterPaint(inout Surface s, vec2 p) {
  float gone = smoothstep(0.38, 0.72, snowNoise(p * 0.8) * 0.6 + snowNoise(p * 4.0) * 0.4);
  lay(s, SLUSH, 0.45, 0.25 + 0.7 * gone);
}
/** Slabs and verges: trodden snow, a darker path, lumps left by the shovel. */
void winterWalk(inout Surface s, vec2 p, bool verge, float aside, vec4 close) {
  float patch_ = snowNoise(p * 0.6);
  float walked = verge ? 0.0 : smoothstep(0.35, 0.8, snowNoise(p * 0.23) * 0.5 + patch_ * 0.5);
  vec3 snow = mix(SNOW_CLEAN, SNOW_DIRTY * 1.15, walked) * (1.0 + 0.2 * (close.b - 0.5));
  lay(s, snow, 0.8, 0.97 - 0.3 * walked * step(0.62, snowNoise(p * 2.0)));
  float prints = step(0.66, snowNoise(p * 4.3)) * (verge ? 0.4 : 1.0);
  s.albedo *= 1.0 - 0.18 * prints;
  lumps(s, p, verge ? 0.35 : 0.2);
  float ice = blackIceAt(p) * walked;
  s.rough = mix(s.rough, 0.06, ice);
  s.albedo = mix(s.albedo, s.albedo * vec3(0.75, 0.8, 0.88), ice);
}
`;

export const WINTER_SOIL_GLSL = `${COMMON}
/** Lawns, yards, paths and dirt roads: snow, dirty heaps beside the asphalt, mud where one drives. */
void winterSoil(inout Surface s, vec2 p, int road, Edges e, vec4 wide, vec4 close) {
  float patch_ = snowNoise(p * 0.45);
  float ragged = snowNoise(p * 1.7) - 0.5;
  vec3 snow = mix(SNOW_CLEAN * vec3(0.9, 0.95, 1.02), SNOW_CLEAN * 1.08, patch_) * (0.95 + 0.1 * close.b);
  // Straw and twigs still prick through the snow of the open ground.
  float straw = road == 0 ? smoothstep(0.74, 0.9, snowNoise(p * 9.0) * 0.6 + close.r * 0.5) * 0.3 : 0.0;
  // Drifts and hollows of metres, so that a field is not one sheet.
  snow *= 0.86 + 0.22 * snowNoise(p * 0.11) + 0.08 * snowNoise(p * 1.1);
  lay(s, snow, 0.85, 1.0 - straw);
  lumps(s, p, 0.22);
  if (road > 0) {
    float worn = smoothstep(0.3, 0.75, snowNoise(p * 0.31) * 0.6 + patch_ * 0.4 + 0.4 * ragged);
    lay(s, mix(SNOW_DIRTY, SLUSH, worn) * (1.0 + 0.4 * (close.b - 0.5)), 0.65, road == 2 ? 0.9 : 0.6);
    float mud = smoothstep(0.62, 0.72, snowNoise(p * 0.75 + 3.0) * 0.55 + snowNoise(p * 2.4) * 0.45);
    lay(s, MUD, 0.2, mud * (road == 2 ? 1.0 : 0.3));
  }
  // What the plough threw beside the street: a grey bank of lumps.
  float beside = e.near * step(0.02, e.share.r) * (1.0 - smoothstep(0.3, 1.5, -e.asphalt + 0.6 * ragged));
  if (beside > 0.0) {
    lay(s, mix(SNOW_CLEAN * 0.95, SNOW_DIRTY, smoothstep(0.35, 0.8, snowNoise(p * 3.1) + 0.4 * ragged)),
      0.85, beside);
    lumps(s, p, beside);
  }
}
`;
