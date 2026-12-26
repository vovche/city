// What every colour shader of a page starts with, and how it reads a scanned surface.
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { varyings } from './page-vertex';
import { SCAN_GLSL } from './scan-glsl';

export const FRAGMENT_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
${varyings('in')}
out vec4 colour;
uniform sampler2DArray uColours;   // scanned surfaces, sRGB; alpha = open pores 0..1
uniform sampler2DArray uReliefs;   // normal x, y; nothing else
uniform sampler2DArray uPictures;  // pictures of the map package
${SCAN_GLSL}
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}

/**
 * One place of a surface before the light: matte colour, roughness, normal, open pores 0..1, share
 * it mirrors when seen straight on (0.04 for everything but metal and water).
 */
struct Surface { vec3 albedo; float rough; vec3 normal; float shade; vec3 f0; };

/** Set by a shader that laid its own snow (the ground). */
bool winterDone = false;

/** Axes of the scan on a surface with normal N: right and up of its picture. */
void scanAxes(vec3 N, out vec3 T, out vec3 B) {
  T = abs(N.y) > 0.75 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(N.z, 0.0, -N.x));
  B = cross(N, T);
}
/** Bends the normal of s by the relief of a scan at uv; fades out before it would shimmer. */
void addRelief(inout Surface s, vec2 uv, float layer, float strength, float distance) {
  if (distance > uMisc.y) return;
  vec2 relief = texture(uReliefs, vec3(uv, layer)).rg;
  float near = 1.0 - smoothstep(uMisc.y * 0.6, uMisc.y, distance);
  vec3 T, B;
  scanAxes(s.normal, T, B);
  vec2 bend = (relief * 2.0 - 1.0) * near * strength;
  s.normal = normalize(s.normal + T * bend.x + B * bend.y);
}
/** Light, own glow, air and tone curve: the end of every shader. */
vec4 finish(Surface s, Site site, vec3 glow) {
#if defined(SHOW_COLOUR)
  return vec4(pow(s.albedo, vec3(1.0 / 2.2)), 1.0);
#elif defined(SHOW_LAYER)
  return vec4(hash21(vec2(vTint.a, 1.0)), hash21(vec2(vTint.a, 2.0)), hash21(vec2(vTint.a, 3.0)), 1.0);
#elif defined(SHOW_AMBIENT)
  return vec4(vAmbient, 1.0);
#elif defined(SHOW_NORMAL)
  return vec4(s.normal * 0.5 + 0.5, 1.0);
#elif defined(SHOW_OPEN)
  return vec4(vec3(site.open), 1.0);
#elif defined(SHOW_SHADE)
  return vec4(vec3(s.shade), 1.0);
#elif defined(SHOW_SUN)
  return vec4(vec3(sunShare(vPlace, s.normal, site)), 1.0);
#endif
#if defined(SHOW_GREY) || defined(SHOW_WHITE)
  // Only the light: the reflectances the calibration is measured with (light-calibration.test.ts).
#ifdef SHOW_GREY
  s.albedo = vec3(0.18);
#else
  s.albedo = vec3(0.7);
#endif
  s.rough = 1.0;
  s.f0 = vec3(0.0);
#endif
  if (!winterDone) snowOver(s.albedo, s.rough, s.normal, vPlace + uEye.xyz, 1.0);
  vec3 light = litSurface(s.albedo, s.rough, s.f0, vPlace, s.normal, vAmbient, site, s.shade);
  return vec4(display(throughAir(light + glow, vPlace)), 1.0);
}
`;
