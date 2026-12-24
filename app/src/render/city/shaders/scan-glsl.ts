// More out of a scanned surface close to the eye. Needs `uColours` before it.

/** Repeats of the grain in one repeat of the scan: no whole number, or both would show one grid. */
const GRAIN_REPEATS = 3.7;
/** Level of a 1024 px layer that holds nothing but blotches; taken out of the grain. */
const BLOTCH_LEVEL = 5;
/** The grain is there up to the first distance and gone at the second, m. */
const GRAIN_REACH_M = [3, 9] as const;

export const SCAN_GLSL = `
/**
 * Brightness of a grain finer than the pixels of the scan, around 1, for the ground at one's feet:
 * the same layer read again at a smaller scale, without its blotches. For surfaces without a
 * pattern (asphalt, soil, sand, gravel, plaster, concrete), never for bricks, slabs or boards. Two
 * reads, and only within ${GRAIN_REACH_M[1]} m. Phones do without.
 */
float scanGrain(vec2 uv, float layer, float distance) {
#ifdef LEAN
  return 1.0;
#else
  if (distance > ${GRAIN_REACH_M[1].toFixed(1)}) return 1.0;
  vec3 at = vec3(uv.yx * ${GRAIN_REPEATS.toFixed(1)} + 0.23, layer);
  float grain = texture(uColours, at).g / max(textureLod(uColours, at, ${BLOTCH_LEVEL.toFixed(1)}).g, 0.004);
  return mix(1.0, clamp(grain, 0.5, 1.8), 0.7 * (1.0 - smoothstep(${GRAIN_REACH_M[0].toFixed(1)}, ${GRAIN_REACH_M[1].toFixed(1)}, distance)));
#endif
}
`;
