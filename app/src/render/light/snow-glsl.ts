// Snow lying on whatever faces the sky: inside the discs of uSnow (render/snow.ts), and all over the
// town in winter (uSeason.x). Needs FRAME_GLSL.
import { SNOW_DISCS } from '../snow';

/** Full depth up to this share of the radius; thins out to nothing at the radius. */
const FULL = 0.62;
/** Raggedness of the edge, m. */
const RAGGED_M = 16;

export const SNOW_GLSL = `
float snowHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float snowNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1, 0)), f.x),
    mix(snowHash(i + vec2(0, 1)), snowHash(i + vec2(1, 1)), f.x), f.y);
}
/** Share of snow at world place P on a surface whose normal rises by 'up'. */
float snowAt(vec3 P, float up) {
  float share = uSeason.x;
  if (share >= 1.0) return smoothstep(0.3, 0.7, up);
  for (int i = 0; i < ${SNOW_DISCS}; i++) {
    vec4 d = uSnow[i];
    if (d.w <= 0.0) continue;
    float r = distance(P.xz, d.xy);
    if (r > d.z + ${RAGGED_M.toFixed(1)}) continue;
    r += (snowNoise(P.xz * 0.11) - 0.5) * ${RAGGED_M.toFixed(1)} + (snowNoise(P.xz * 0.8) - 0.5) * 4.0;
    share = max(share, d.w * (1.0 - smoothstep(d.z * ${FULL}, d.z, r)));
  }
  return share * smoothstep(0.3, 0.7, up);
}
/** Turns a surface into snow by its share; 'cover' < 1 leaves some of it showing (grass, needles). */
void snowOver(inout vec3 albedo, inout float rough, inout vec3 normal, vec3 P, float cover) {
  float share = snowAt(P, normal.y) * cover;
  if (share <= 0.0) return;
  float drift = snowNoise(P.xz * 0.45);
  float grain = snowNoise(P.xz * 14.0);
  vec3 tone = mix(vec3(0.62, 0.69, 0.80), vec3(0.80, 0.82, 0.85), drift) * (0.95 + 0.1 * grain);
  albedo = mix(albedo, tone, share);
  rough = mix(rough, 0.85, share);
  vec3 lie = normalize(vec3((snowNoise(P.xz * 0.9 + 7.0) - 0.5) * 0.3, 1.0,
    (snowNoise(P.xz * 0.9 + 31.0) - 0.5) * 0.3));
  normal = normalize(mix(normal, lie, share * 0.85));
}
`;
