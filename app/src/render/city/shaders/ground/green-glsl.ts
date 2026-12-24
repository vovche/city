// Lawn, meadow and bare ground: never one green, never a pattern. `greenTint` is the slow part,
// which blades of grass share with the ground they grow from.
import { GROUND_TONE, glslRatio } from '../../ground/tones';

/** Metres one repeat of the slowest noise covers. */
const FAR_NOISE_M = 733;

/**
 * For any shader that has NOISE_GLSL and, unless LEAN, the noise map as `uNoiseMap`; a vertex
 * shader too: the colour of grass at a place is `GROUND_TONE.lawn` (kept = 1) or
 * `GROUND_TONE.meadow` (kept = 0) times `greenTint(farNoise(P.xz), kept)`.
 */
export const GREEN_TINT_GLSL = `
/** Irregularity of whole blocks (r) and of yards (b). */
vec4 farNoise(vec2 xz) {
#ifdef LEAN
  return vec4(noise(xz / 137.0), 1.0, noise(xz.yx / 23.0 + 3.7), 0.5);
#else
  return texture(uNoiseMap, vec2(xz.y, -xz.x) / ${FAR_NOISE_M}.0);
#endif
}
vec3 greenTint(vec4 far, float kept) {
  // Dry spots turn to straw, rich ones are darker and a little blue.
  float dry = smoothstep(0.42, 0.95, far.r * 0.4 + far.b * 0.6) * mix(0.42, 0.26, kept);
  float rich = smoothstep(0.55, 0.9, 1.0 - far.r * 0.35 - far.b * 0.65);
  vec3 tint = mix(vec3(1.0), ${glslRatio(GROUND_TONE.dry, GROUND_TONE.lawn)}, dry);
  return tint * mix(vec3(1.0), vec3(0.84, 0.9, 0.93), rich * 0.7) * (1.0 + 0.16 * (far.b - 0.5));
}
`;

export const GREEN_GLSL = `
/** Lawn or meadow beside whatever it meets. */
void green(inout Ground g, Edges e, float slow, vec4 wide, vec4 close, float pixel, float kept) {
  vec3 own = kept > 0.5 ? LAWN_TONE : MEADOW_TONE;
  g.tint *= greenTint(far, kept) * (1.0 + 0.2 * (wide.r - 0.5));
  // Clover: low, dark, a little blue; in flat cushions of a step or two.
  float clover = smoothstep(0.56, 0.68, close.r) * smoothstep(0.42, 0.6, wide.b);
  g.tint *= mix(vec3(1.0), vec3(0.72, 0.9, 0.95), clover * 0.75);
  float tuft = close.b - 0.5;
  g.tint *= 1.0 + mix(0.5, 0.34, kept) * tuft + 0.22 * (close.r - 0.5);
  g.shade *= 1.0 + 0.3 * min(tuft, 0.0);

  // Straw of last year between the blades.
  float straw = smoothstep(0.62, 0.85, close.b) * smoothstep(0.35, 0.7, 1.0 - close.r * 0.6 - wide.b * 0.4);
  g.tint *= mix(vec3(1.0), vec3(1.7, 1.3, 1.5), straw * mix(0.8, 0.5, kept));

  // Trodden places: beside asphalt and slabs, over the rim of a path, and a few in the open.
  float ragged = close.b * 0.55 + close.r * 0.45;
  float edges = e.near * (1.0 - smoothstep(0.15, 0.7, pixel));
  float bare = max(1.0 - smoothstep(-0.08, 0.5, -e.asphalt), 0.5 - smoothstep(-0.05, 0.3, -e.slabs));
  bare = max(bare, 1.0 - smoothstep(-0.4, 0.28, -e.earth)) * edges;
  float open = 0.75 * smoothstep(0.68, 0.95, wide.r * 0.65 + slow * 0.35);
  bare = max(bare, open);
  float soft = 0.05 + pixel;
  float worn = smoothstep(ragged - soft, ragged + soft, bare);
  // Grass thins out before it ends.
  g.tint *= mix(vec3(1.0), vec3(1.35, 1.08, 1.15), smoothstep(-0.35, 0.0, bare - ragged));
  meet(g, own, OTHER_EARTH, EARTH_TONE * (0.8 + 0.4 * close.r), worn);

  // The gap some pavements leave beside the asphalt is filled up with grit.
  float gap = smoothstep(0.72, 0.9, e.share.r + e.share.g) * step(0.12, min(e.share.r, e.share.g));
  cover(g, mix(SAND_FILM, SLAB_TONE, 0.6) * (0.62 + 0.3 * close.b), gap * e.near * 0.92);
}

/** Forest floor, field, sand, banks, gravel: their own scan, with weeds where nobody walks. */
void soil(inout Ground g, float slow, vec4 wide, vec4 close, float pixel, bool weeds) {
  g.tint *= 1.0 + 0.3 * (wide.r - 0.5) + 0.22 * (close.r - 0.5) + 0.12 * (slow - 0.5);
  if (!weeds) return;
  float grown = 0.7 * smoothstep(0.45, 0.8, wide.r * 0.55 + close.r * 0.45);
  float soft = 0.06 + pixel;
  float share = smoothstep(close.b - soft, close.b + soft, grown);
  // Its own scan stays: weeds are thin here, a tint is enough.
  g.tint *= mix(vec3(1.0), vec3(0.62, 0.95, 0.5), 0.8 * share);
}

/** Gravel roads and ballast: dust of the road between the stones. */
void gravel(inout Ground g, float slow, vec4 wide, vec4 close, float pixel) {
  soil(g, slow, wide, close, pixel, true);
  cover(g, SAND_FILM * 0.9, 0.15 + 0.7 * smoothstep(0.35, 0.75, close.r * 0.6 + wide.b * 0.4));
  g.grain = 0.8;
}
`;
