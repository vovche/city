// What every kind of ground starts with: the state of one place, the noise it is irregular by, and
// how far away the next edge of asphalt, slabs or trodden earth is.
import { EDGE_BLUR_M } from '../../ground/edge-map';
import { CRACK_REACH } from '../../ground/noise-map';
import { GROUND_TONE, OTHER, glslTone } from '../../ground/tones';

/** Metres one repeat of the noise covers. */
export const WIDE_NOISE_M = 61;
const CLOSE_NOISE_M = 7.3;
export const CRACK_NOISE_M = 26;

export const GROUND_KIT_GLSL = `
uniform sampler2D uEdgeMap;   // ground/edge-map.ts
uniform sampler2D uNoiseMap;  // ground/noise-map.ts
uniform vec4 uEdgeWindow;     // x0, z0, 1 / size, reach in m; 0 = not there yet
uniform vec4 uOther[2];       // tint and layer of lawn and trodden earth
uniform vec4 uGroundMode;     // 1: the map has kerb stones of its own, forced wetness, 0, 0

const float CRACK_M = ${(CRACK_REACH * CRACK_NOISE_M).toFixed(3)}; // reach of the crack distance
const vec3 SAND_FILM = ${glslTone(GROUND_TONE.earth)};
const vec3 KERB_TONE = ${glslTone(GROUND_TONE.kerb)};
const vec3 PAINT_TONE = ${glslTone(GROUND_TONE.paint)};
const vec3 LAWN_TONE = ${glslTone(GROUND_TONE.lawn)};
const vec3 MEADOW_TONE = ${glslTone(GROUND_TONE.meadow)};
const vec3 EARTH_TONE = ${glslTone(GROUND_TONE.earth)};
const vec3 ASPHALT_MAIN = ${glslTone(GROUND_TONE.asphaltMain)};
const vec3 ASPHALT_OLD = ${glslTone(GROUND_TONE.asphaltOld)};
const vec3 SLAB_TONE = ${glslTone(GROUND_TONE.slabs)};
const vec3 OTHER_TONE[2] = vec3[2](LAWN_TONE, EARTH_TONE);

/** The slowest noise at the place of the pixel: farNoise. */
vec4 far;

/** One place while its look is put together. */
struct Ground {
  vec3 tint;    // of the scanned surface
  float layer;  // which scanned surface
  vec4 film;    // what lies on top of it: colour times share, share
  float grain;  // how much of the scan still shows in the film
  float bump;   // strength of the relief
  float rough;
  float shade;
  float paint;  // road paint 0..1
};
/** Metres to the next edge from inside of asphalt, slabs, earth: negative outside of them. */
struct Edges { float asphalt; float slabs; float earth; vec4 share; float near; };

vec3 edgeMetres(vec3 share) {
  // The blurred step turned back into a distance (inverse of the error function).
  vec3 x = clamp(share, 0.015, 0.985) * 2.0 - 1.0;
  vec3 xx = x * x;
  return ${EDGE_BLUR_M.toFixed(3)} * x * (1.2533 + 0.38 * xx + 0.5 * xx * xx * xx);
}
/** Far away and before the map is there: no edges anywhere. */
Edges edgesAt(vec2 xz, float distance) {
  vec4 m = texture(uEdgeMap, (xz - uEdgeWindow.xy) * uEdgeWindow.z);
  Edges e;
  e.share = m;
  e.near = uEdgeWindow.w > 0.0 ? 1.0 - smoothstep(0.45, 0.95, distance / uEdgeWindow.w) : 0.0;
  vec3 metres = edgeMetres(m.rgb);
  e.asphalt = metres.r;
  e.slabs = metres.g;
  e.earth = metres.b;
  return e;
}
/**
 * Where two surfaces meet: a pixel shows the scan of one of them, but its colour runs over within
 * the width of the border, so that no hard steps flicker. own: tone the look table gave this place,
 * share: 0 it stays what it is, 1 it is one of \`uOther\` in \`tone\`.
 */
void meet(inout Ground g, vec3 own, int other, vec3 tone, float share) {
  if (share <= 0.0) return;
  vec3 both = mix(g.tint * own / vTint.rgb, tone, share);
  if (share > 0.5) {
    g.layer = uOther[other].a;
    g.tint = both * uOther[other].rgb / OTHER_TONE[other];
    g.bump = 1.0;
  } else g.tint = both * vTint.rgb / own;
}
/** Half of the width of a ragged border, m: a pixel, but never a knife. */
float borderWidth(float pixel) {
  return 0.012 + 0.6 * pixel;
}
/** Lays a colour over the place; the last one lies on top. */
void cover(inout Ground g, vec3 tone, float share) {
  share = clamp(share, 0.0, 1.0);
  g.film = mix(g.film, vec4(tone, 1.0), share);
}
#define OTHER_LAWN ${OTHER.lawn}
#define OTHER_EARTH ${OTHER.earth}
`;

/** Reads the noise: \`wide\` for 2-15 m, \`close\` for less, \`slow\` for a whole block. */
export const GROUND_NOISE_GLSL = `
  float slow = far.r;
#ifdef LEAN
  // Phones: soft noises by arithmetic instead of pictures.
  vec4 wide = vec4(mix(far.r, far.b, 0.6), 1.0, far.b, 0.5);
  vec4 close = vec4(noise(P.xz / 1.3), 1.0, 0.5, 0.5);
#else
  // Turned, so that its repeats never line up with streets or with each other.
  vec4 wide = texture(uNoiseMap, vec2(P.x * 0.819 - P.z * 0.574, P.x * 0.574 + P.z * 0.819) / ${WIDE_NOISE_M}.0);
  vec4 close = texture(uNoiseMap, closeAt);
#endif
`;
export const closeScale = (cracked: boolean): string =>
  (cracked ? CRACK_NOISE_M : CLOSE_NOISE_M).toFixed(1);
