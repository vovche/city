// The photographed sky in GLSL: the dome and what shiny things mirror. Needs SKY_GLSL before it and
// the sampler `uSkyMap`.
import {
  COLOUR_FROM,
  COLOUR_SPAN,
  FACE_CELLS,
  FACES_ACROSS,
  LIGHT_FULL,
  OFFSET_FROM,
  OFFSET_SPAN,
} from '../../sky/star-map';
import { TONE_BEND } from './tone';

export const SKY_PICTURE_GLSL = `
/** The picture alone; the levels of its mip chain blur it. */
vec3 skyPicture(vec3 d, float level) {
  vec2 q = vec2(atan(d.x, -d.z) * 0.1591549 + uSky.x, 1.0 - asin(clamp(d.y, 0.0, 1.0)) * 0.6366198);
  vec3 p = textureLod(uSkyMap, q, level).rgb;
  return p / (1.0 - ${TONE_BEND} * p);
}
/** The whole sky: its lowest degrees melt into the haze that also swallows the far land. */
vec3 skyDome(vec3 d, float level) {
  vec3 mean = skyColour(d);
  float share = uSky.z * (1.0 - uBounce.w) * smoothstep(0.0, 0.08, d.y);
  return share > 0.0 ? mix(mean, skyPicture(d, level), share) : mean;
}
/** What water, glass and lacquer mirror from direction d; rough 0..1 blurs it. */
vec3 skyMirror(vec3 d, float rough) {
  vec3 sky = skyDome(d, max(uSky.y + 2.0 * log2(max(rough, 1e-3)), 0.0));
  // Below the horizon stands the town.
  return mix(sky, uBounce.rgb, smoothstep(0.02 + rough * 0.3, -0.06 - rough * 0.3, d.y));
}
`;

/** What only the dome shows: disc of the sun, stars and moon at night. Needs `uStarMap`. */
export const SKY_LIGHTS_GLSL = `
/** The real stars (sky/star-map.ts): one texel tells the star near d. pixel: angle between two. */
vec3 stars(vec3 d, float pixel) {
  vec3 a = abs(d);
  int face;
  vec2 q;
  if (a.x >= a.y && a.x >= a.z) { face = d.x > 0.0 ? 0 : 1; q = d.zy / a.x; }
  else if (a.y >= a.z) { face = d.y > 0.0 ? 2 : 3; q = d.xz / a.y; }
  else { face = d.z > 0.0 ? 4 : 5; q = d.xy / a.z; }
  vec2 at = (q * 0.5 + 0.5) * ${FACE_CELLS}.0;
  ivec2 cell = ivec2(clamp(at, 0.0, ${FACE_CELLS - 1}.0));
  vec4 s = texelFetch(uStarMap,
    ivec2(face % ${FACES_ACROSS}, face / ${FACES_ACROSS}) * ${FACE_CELLS} + cell, 0);
  if (s.z <= 0.0) return vec3(0.0);
  vec2 p = (vec2(cell) + s.xy * ${OFFSET_SPAN}.0 + float(${OFFSET_FROM}))
    / ${FACE_CELLS}.0 * 2.0 - 1.0;
  float major = (face & 1) == 0 ? 1.0 : -1.0;
  vec3 star = normalize(face < 2 ? vec3(major, p.y, p.x)
    : face < 4 ? vec3(p.x, major, p.y) : vec3(p, major));
  float light = s.z * ${LIGHT_FULL}.0;
  float size = max(pixel, 0.0009) * (0.75 + 0.6 * light);
  float twinkle = 0.88 + 0.12 * sin(uEye.w * (1.3 + 4.0 * s.x) + s.y * 40.0);
  float bv = s.w * ${COLOUR_SPAN} + float(${COLOUR_FROM});
  vec3 tint = bv < 0.6 ? mix(vec3(0.7, 0.8, 1.0), vec3(1.0), clamp((bv + 0.2) / 0.8, 0.0, 1.0))
    : mix(vec3(1.0), vec3(1.0, 0.72, 0.45), clamp((bv - 0.6) / 1.0, 0.0, 1.0));
  return tint * light * twinkle * (1.0 - smoothstep(0.3 * size, 1.3 * size, length(d - star)));
}
/** Colour of the moon and how much of the pixel it covers; the dark side stays faintly seen. */
vec4 moon(vec3 d, float pixel) {
  const float SIZE = 0.013;
  vec3 to = uMoon.xyz;
  vec3 right = normalize(cross(to, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, to);
  vec2 p = vec2(dot(d, right), dot(d, up)) / SIZE;
  float r = length(p);
  // Dark seas on the bright disc.
  float seas = smoothstep(0.35, 0.75, noise(p * 1.7 + 4.3) * 0.65 + noise(p * 3.9 + 9.1) * 0.35);
  float cover = (1.0 - smoothstep(1.0 - pixel / SIZE, 1.0 + pixel / SIZE, r))
    * step(0.0, dot(d, to)) * step(1e-4, uMoon.w);
  // The face of the ball at this point, and whether the sun lights it.
  vec3 normal = p.x * right + p.y * up - sqrt(max(1.0 - r * r, 0.0)) * to;
  float lit = 0.04 + 0.96 * smoothstep(-0.05, 0.12, dot(normal, uMoonSun.xyz));
  return vec4(vec3(1.0, 0.99, 0.95) * (1.0 - 0.5 * seas) * lit, cover);
}
/**
 * Sky of a clear night without the glow that the photograph and the light of the town's «moon»
 * have: the Moon stands where it really is.
 */
vec3 nightDome(vec3 d) {
  float band = pow(1.0 - max(d.y, 0.0), 4.0);
  return mix(uZenith.rgb, uHorizon.rgb, band);
}
vec3 withLights(vec3 sky, vec3 d) {
  float pixel = length(fwidth(d)) * 0.7;
  if (uSun.w > 0.9) {
    float deep = smoothstep(0.9, 1.0, uSun.w);
    float clear = 1.0 - uBounce.w;
    sky = mix(sky, nightDome(d), deep);
    vec4 disc = moon(d, pixel);
    float near = max(dot(d, uMoon.xyz), 0.0);
    sky += vec3(0.25, 0.32, 0.45) * uMoon.w * step(1e-4, uMoon.w) * deep * clear
      * (exp2((near - 1.0) * 900.0) * 0.6 + exp2((near - 1.0) * 60.0) * 0.15);
    sky += stars(d, pixel) * smoothstep(0.02, 0.25, d.y) * deep * clear;
    return mix(sky, uSky.w * disc.rgb, disc.a * deep * clear);
  }
  float near = max(dot(d, uSun.xyz), 0.0);
  float disc = smoothstep(0.99993, 0.99997, near);
  float glow = exp2((near - 1.0) * 2600.0) * 0.5 + exp2((near - 1.0) * 260.0) * 0.1;
  return sky + uSunLight.rgb * uSky.w * uSky.z * (1.0 - uBounce.w) * (disc + glow);
}
`;
