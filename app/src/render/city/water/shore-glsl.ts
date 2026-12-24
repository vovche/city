// The edge of the water, shared by the shader of the water and the shader of the ground: both draw
// the same mud at the same place, so their seam cannot be seen. Needs FRAME_GLSL and NOISE_GLSL.
import { SHORE_RANGE_M } from './shore-field';

/** Metres that the green channel of the map spans, from the lowest ground of the town. */
export const TOPS_RANGE_M = 160;

export const SHORE_GLSL = `
uniform mediump sampler2D uShoreMap; // distance to the edge of the water, top of what stands there
/** Metres from the edge of the water: more than zero in it, -12.7 where nobody knows. */
float insideWater(vec2 xz) {
  return (texture(uShoreMap, (xz - uMap.xy) * uMap.z).r - 0.5) * ${SHORE_RANGE_M.toFixed(1)};
}
/** The same without the steps of the texture filter, for the last metres before the eye. */
float insideWaterNear(vec2 xz) {
  vec2 q = (xz - uMap.xy) * uMap.z * vec2(textureSize(uShoreMap, 0)) - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = q - vec2(i);
  float north = mix(texelFetch(uShoreMap, i, 0).r, texelFetch(uShoreMap, i + ivec2(1, 0), 0).r, f.x);
  float south = mix(texelFetch(uShoreMap, i + ivec2(0, 1), 0).r, texelFetch(uShoreMap, i + ivec2(1, 1), 0).r, f.x);
  return (mix(north, south, f.y) - 0.5) * ${SHORE_RANGE_M.toFixed(1)};
}
/** Where the water really ends: a little inside its triangles, never in a straight line. */
float waterline(vec2 xz) {
  return 0.36 + 0.42 * (noise(xz * 0.55) - 0.5) + 0.24 * (noise(xz * 2.3) - 0.5)
    + 0.05 * (noise(xz * 11.0) - 0.5);
}
/**
 * Bare wet soil of the bank at a distance from the waterline, more than zero on land. Returns its
 * colour and how much of the ground it hides; grain: pattern of the ground, about 1.
 */
vec4 bankSoil(vec2 xz, float land, vec3 grain) {
  float wide = noise(xz * 0.075 + 7.0);
  // Mostly grass down to the water; here and there a place where cattle and anglers come down.
  float reach = 0.05 + 2.6 * wide * wide * wide * wide + 0.4 * (noise(xz * 1.4) - 0.4);
  float share = 1.0 - smoothstep(reach, reach + 0.25, land + 0.3 * (noise(xz * 6.0) - 0.5));
  float wet = 1.0 - smoothstep(0.08, 0.55, land);
  vec3 soil = mix(vec3(0.068, 0.051, 0.031), vec3(0.05, 0.042, 0.025), noise(xz * 0.4));
  return vec4(soil * grain * grain * mix(1.0, 0.42, wet), share);
}
float bankRough(float land) { return mix(0.6, 0.92, smoothstep(0.0, 0.5, land)); }
`;

/** For ground shaders: what the water does to the land beside it. */
export const BANK_GLSL = `${SHORE_GLSL}
void wetBank(inout Surface s, vec2 xz, float distance) {
  float inside = insideWater(xz);
  if (inside < -5.0) return;
  if (inside > -1.5 && distance < 25.0) inside = insideWaterNear(xz);
  float land = max(waterline(xz) - inside, 0.0);
  // Grass near the water stays green and dark all summer.
  s.albedo *= mix(vec3(0.62, 0.8, 0.66), vec3(1.0), smoothstep(0.5, 5.0, land + 1.5 * (noise(xz * 0.3) - 0.5)));
  vec3 grain = vec3(clamp(dot(s.albedo, vec3(7.0)), 0.4, 1.35));
  vec4 soil = bankSoil(xz, land, grain);
  s.albedo = mix(s.albedo, soil.rgb, soil.a);
  s.rough = mix(s.rough, bankRough(land), soil.a);
  s.f0 = mix(s.f0, vec3(0.02), soil.a);
}
`;
