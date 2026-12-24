// The light on leaves: what near trees and far pictures of trees have in common.
// Needs FRAME_GLSL, SKY_GLSL, LIGHT_SAMPLERS_GLSL and LIGHT_GLSL before it.

export const TREE_TONE_GLSL = `
/** No two trees of a street have quite the same green. seed 0..1. */
vec3 treeTone(float seed, float dry) {
  float value = 0.86 + 0.28 * fract(seed * 7.31);
  float warm = fract(seed * 13.7) - 0.5;
  vec3 tone = value * vec3(1.0 + 0.16 * warm, 1.0 + 0.02 * warm, 1.0 - 0.22 * warm);
  return mix(tone, tone * vec3(2.6, 1.35, 0.7), dry);
}
`;

export const LEAF_LIGHT_GLSL = `
/** Noise that fills every small square evenly: decides which pixels of a fading tree stay. */
float ditherAt(vec2 pixel) {
  return fract(52.9829189 * fract(dot(floor(pixel), vec2(0.06711056, 0.00583715))));
}
/** fade > 0: the tree covers this share of its pixels; fade < 0: exactly the others. */
bool isFadedOut(float fade, vec2 pixel) {
  if (fade >= 1.0) return false;
  float n = ditherAt(pixel);
  return fade > 0.0 ? n >= fade : n < -fade;
}
/**
 * open: how much sky this place inside the crown sees; through: share of the sunlight that goes
 * through a leaf.
 */
vec3 litCrown(vec3 albedo, vec3 v, vec3 N, vec3 sky, Site s, float open, float through) {
  vec3 around = sky * s.open + uBounce.rgb * (1.0 - s.open) * 0.5;
  vec3 light = around * open + lampLight(v + uEye.xyz, N);
  // Light that has been from leaf to leaf reaches everything under a crown the sun stands on.
  float above = 1.0 - smoothstep(-1.0, 3.0, s.shadowTop - s.height);
  light += uSunLight.rgb * vec3(1.15, 1.2, 0.6) * (0.3 * through * open * above);
  float side = dot(N, uSun.xyz);
  // Where no map of the shadows reaches, the inside of a crown lies in the shade of its outside.
  float inner = smoothstep(0.05, 0.6, open);
#ifdef SUN_MAP
  inner = mix(1.0, inner, smoothstep(60.0, 95.0, length(v.xz)));
#endif
  float lit = clamp((side + 0.25) / 1.25, 0.0, 1.0) * inner;
  // Against the sun the thin leaves at the rim glow.
  float against = max(dot(normalize(v), uSun.xyz), 0.0);
  float glow = through * (0.25 * max(-side, 0.0) + 0.7 * against * against * against) * open;
  vec3 sun = vec3(0.0);
  if (lit + glow > 0.004)
    sun = uSunLight.rgb * sunShare(v, N, s) * (lit + glow * vec3(1.25, 1.2, 0.45));
  return albedo * (light + sun);
}
`;
