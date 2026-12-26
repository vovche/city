// The one light model of the game in GLSL: sky, sun with shadows, ambient light, air, tone curve.
// All values are linear and exposed until `display` (tone.ts). Needs FRAME_GLSL before it.
import { LAMP_GLSL } from './lamp-glsl';
import { SUN_MAP_DEPTH_M } from './near-sun-map';
import { shadeGlsl } from './shade-glsl';
import { SNOW_GLSL } from './snow-glsl';
import { SKY_PICTURE_GLSL } from './sky-glsl';
import { TONE_GLSL } from './tone';

export const SKY_GLSL = `
/** Mean colours of the sky (skyAt in sky-model.ts); below the horizon that of the haze. */
vec3 skyColour(vec3 d) {
  float h = 1.0 - max(d.y, 0.0);
  float band = h * h * h * h;
  float near = max(dot(d, uSun.xyz), 0.0);
  float n2 = near * near;
  float n6 = n2 * n2 * n2;
  float n12 = n6 * n6;
  float n24 = n12 * n12;
  float glow = 0.35 * n6 + 0.65 * n24 * n24;
  return mix(uZenith.rgb, uHorizon.rgb, band) + uHalo.rgb * glow * (0.35 + 0.65 * band);
}
vec3 ambientLight(vec3 n) {
  return max(vec3(0.0), uAmbient[0].rgb + uAmbient[1].rgb * n.y + uAmbient[2].rgb * n.z
    + uAmbient[3].rgb * n.x + uAmbient[4].rgb * n.x * n.y + uAmbient[5].rgb * n.y * n.z
    + uAmbient[6].rgb * (3.0 * n.z * n.z - 1.0) + uAmbient[7].rgb * n.x * n.z
    + uAmbient[8].rgb * (n.x * n.x - n.y * n.y));
}
/** Light that arrives from relative position v after crossing the air (air.ts). */
vec3 throughAir(vec3 colour, vec3 v) {
  float r = length(v);
  float q = uHorizon.w * r;
  // Clear air scatters blue four times as much as red, haze takes all alike.
  vec3 left = exp(-(uZenith.w * r * vec3(0.53, 1.0, 2.2) + q * q / (1.0 + 0.5 * q)));
  // The town ends in haze, never in an edge: uMisc.w is where its tiles stop.
#ifndef BEYOND_EDGE
  left *= 1.0 - smoothstep(uMisc.w * 0.7, uMisc.w, r);
#endif
  return colour * left + skyColour(v / r) * (1.0 - left);
}
${TONE_GLSL}`;

/** Samplers every lit program binds. */
export const LIGHT_SAMPLERS_GLSL = `
uniform highp sampler2D uLightMap;
uniform highp sampler2DShadow uSunMap;
uniform mediump sampler2D uLampMap;
uniform mediump sampler2D uSkyMap;
`;

export const LIGHT_GLSL = `
${SNOW_GLSL}
${SKY_PICTURE_GLSL}
#ifdef LEAN
const float MATTE_FROM = 0.35;
#else
const float MATTE_FROM = 0.6;
#endif
struct Site { float height; float open; float shadowTop; };
/** What the light map knows about a place: P in world metres, N pushes the reader off walls. */
Site siteAt(vec3 P, vec3 N) {
  vec2 q = (P.xz + N.xz * 7.0 * (1.0 - abs(N.y)) - uMap.xy) * uMap.z;
  vec4 m = texture(uLightMap, q);
  Site s;
  s.height = max(P.y - m.b * uMap.w, 0.0);
  s.open = mix(pow(m.g, 2.5), 1.0, smoothstep(0.0, 12.0, s.height));
  s.shadowTop = m.r * 63.75 - 2.0;
  // The map ends with the town: beyond it lies open land, not the shade of the last pixels.
  if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.493) s = Site(0.0, 1.0, -2.0);
  return s;
}
${shadeGlsl(SUN_MAP_DEPTH_M)}
/** Share of a mirrored picture a surface returns, by roughness and angle. */
vec3 mirrorShare(vec3 f0, float rough, float facing) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * facing)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
${LAMP_GLSL}/**
 * Light a matte or painted surface sends to the eye. v: position from the eye, sky:
 * ambientLight(N), shade: baked ambient visibility 0..1.
 */
vec3 litSurface(vec3 albedo, float rough, vec3 f0, vec3 v, vec3 N, vec3 sky, Site s, float shade) {
  vec3 V = -normalize(v);
  vec3 ambient = (sky * s.open + uBounce.rgb * (1.0 - s.open)) * shade;
  float facing = max(dot(N, uSun.xyz), 0.0);
  vec3 sun = facing > 0.0 ? uSunLight.rgb * facing * sunShare(v, N, s) : vec3(0.0);
  // Matte things show no picture, only its mean: the light that falls on them.
  vec3 mirrored = sky;
  if (rough < MATTE_FROM)
    mirrored = mix(skyMirror(reflect(-V, N), rough), sky, smoothstep(0.4 * MATTE_FROM, MATTE_FROM, rough));
  mirrored *= mix(0.3, 1.0, s.open) * shade;
  vec3 H = normalize(uSun.xyz + V);
  float a = max(rough * rough, 0.01);
  float nh = max(dot(N, H), 0.0);
  float lh = max(dot(uSun.xyz, H), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  vec3 glint = f0 * a * a / (d * d * 4.0 * max(lh * lh, 0.1) * (rough + 0.5));
  return albedo * ambient + mirrored * mirrorShare(f0, rough, max(dot(N, V), 0.0))
    + (albedo + glint) * sun
    + lampShine(v + uEye.xyz, N, V, s.height, albedo, rough, f0) * (0.4 + 0.6 * shade);
}
/** Leaves and grass: matte on both sides, the share through of the sunlight shines through them. */
vec3 litLeaf(vec3 albedo, vec3 v, vec3 N, vec3 sky, Site s, float shade, float through) {
  vec3 ambient = (sky * s.open + uBounce.rgb * (1.0 - s.open)) * shade + lampLight(v + uEye.xyz, N);
  float side = dot(N, uSun.xyz);
  float lit = max(side, 0.0) + through * max(-side, 0.0);
  vec3 sun = lit > 0.0 ? uSunLight.rgb * lit * sunShare(v, N, s) : vec3(0.0);
  return albedo * (ambient + sun);
}
`;

export const NOISE_GLSL = `
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
    mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
`;
