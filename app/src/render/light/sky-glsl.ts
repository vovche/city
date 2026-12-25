// The photographed sky in GLSL: the dome and what shiny things mirror. Needs SKY_GLSL before it and
// the sampler `uSkyMap`.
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

/** What only the dome shows: disc of the sun, stars and moon at night. */
export const SKY_LIGHTS_GLSL = `
/** One star in every third cell of a grid; pixel: angle between two pixels. */
float stars(vec3 d, float pixel) {
  vec3 cell = floor(d * 46.0);
  vec3 dice = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)),
    dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
  vec3 star = normalize(cell + 0.2 + 0.6 * dice);
  float bright = fract(dice.x * 57.31 + dice.y * 91.7);
  bright = bright * bright * bright * bright;
  float size = max(pixel, 0.0009) * (0.7 + 0.5 * bright);
  float twinkle = 0.85 + 0.15 * sin(uEye.w * 0.0062831853 * (200.0 + 300.0 * dice.z) + dice.y * 40.0);
  return step(0.35, dice.z) * (0.12 + 1.3 * bright) * twinkle
    * (1.0 - smoothstep(0.3 * size, 1.3 * size, length(d - star)));
}
/** Colour of the moon and how much of the pixel it covers. */
vec4 moon(vec3 d, float pixel) {
  const float SIZE = 0.017;
  vec3 right = normalize(vec3(uSun.z, 0.0, -uSun.x));
  vec2 p = vec2(dot(d, right), dot(d, cross(uSun.xyz, right))) / SIZE;
  float r = length(p);
  // Dark seas on the bright disc.
  float seas = smoothstep(0.35, 0.75, noise(p * 1.7 + 4.3) * 0.65 + noise(p * 3.9 + 9.1) * 0.35);
  float cover = 1.0 - smoothstep(1.0 - pixel / SIZE, 1.0 + pixel / SIZE, r);
  return vec4(vec3(1.0, 0.99, 0.95) * (1.0 - 0.5 * seas), cover * step(0.0, dot(d, uSun.xyz)));
}
vec3 withLights(vec3 sky, vec3 d) {
  float pixel = length(fwidth(d)) * 0.7;
  if (uSun.w > 0.9) {
    vec4 disc = moon(d, pixel);
    float deep = smoothstep(0.9, 1.0, uSun.w);
    sky += vec3(0.85, 0.92, 1.0) * stars(d, pixel) * smoothstep(0.02, 0.25, d.y) * deep;
    return mix(sky, uSky.w * disc.rgb, disc.a * deep);
  }
  float near = max(dot(d, uSun.xyz), 0.0);
  float disc = smoothstep(0.99993, 0.99997, near);
  float glow = exp2((near - 1.0) * 2600.0) * 0.5 + exp2((near - 1.0) * 260.0) * 0.1;
  return sky + uSunLight.rgb * uSky.w * uSky.z * (1.0 - uBounce.w) * (disc + glow);
}
`;
