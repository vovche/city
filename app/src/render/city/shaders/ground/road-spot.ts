import { BROKEN_EDGE } from '../../../../weather/road-spots';
import { FRAME_GLSL } from '../../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../../light/light-glsl';
import { STREET_GLSL } from '../../street-sampling';
import { BROKEN_ASPHALT } from './broken-asphalt';

export const ROAD_SPOT_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPlace;
layout(location=1) in vec2 aAt;
layout(location=2) in vec3 aHole;
${FRAME_GLSL}
out vec3 vPlace;
out vec2 vAt;
flat out vec3 vHole;
void main(){
  vPlace = aPlace - uEye.xyz;
  vAt = aAt;
  vHole = aHole;
  gl_Position = uViewProjection * vec4(vPlace, 1.0);
}
`;

export const ROAD_SPOT_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vPlace;
in vec2 vAt;
flat in vec3 vHole;
uniform highp sampler2DArray uColours;
uniform highp sampler2DArray uReliefs;
uniform mediump sampler2D uRipples;
uniform float uRoadRain;
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
${NOISE_GLSL}
#ifndef LEAN
${STREET_GLSL}
#endif

struct Patch {
  vec3 normal;
  vec3 albedo;
  float alpha;
  float shade;
  float water;
};

vec3 stone(vec2 at, float layer, vec4 slope) {
  return textureGrad(uColours, vec3(at, layer), slope.xy, slope.zw).rgb;
}
${BROKEN_ASPHALT}

void puddle(inout Patch s, vec2 P, vec4 slope) {
  float mud = vHole.x;
  float d = length(vAt) + 0.32 * (noise(P * 2.7) - 0.5) + 0.15 * (noise(P * 8.5) - 0.5);
  s.water = (1.0 - smoothstep(0.52, 0.75, d)) * smoothstep(0.12, 0.82, uHalo.w);
  s.alpha = max(mud * 0.71, s.water) * (1.0 - smoothstep(0.67, 0.97, d));
  s.alpha *= 1.0 - smoothstep(0.84, 0.955, length(vAt));
  if (s.alpha < 0.002) discard;
  if (s.water >= 1.0) return;
  s.albedo = stone(P * SCAN_DIRT_ROAD.y, SCAN_DIRT_ROAD.x, slope * SCAN_DIRT_ROAD.y);
  s.albedo *= 0.58 - 0.32 * uHalo.w;
  s.shade = 0.82;
}

#ifndef LEAN
// One rain impact per cell, with staggered starts across the pool.
// Each ring expands and decays before it reaches the next cell.
vec2 rings(vec2 at, float t) {
  vec2 cell = floor(at);
  float phase = hash21(cell);
  vec2 centre = 0.36 + 0.28 * vec2(phase, hash21(cell + 17.0));
  vec2 off = fract(at) - centre;
  float r = length(off);
  float age = fract(t + phase * 9.0);
  float front = r - age * 0.44;
  float band = (1.0 - smoothstep(0.006, 0.066, abs(front))) * smoothstep(0.0, 0.045, r);
  return off / max(0.01, r) * band * sin(67.0 * front) * (1.0 - smoothstep(0.12, 0.7, age));
}
#endif

void main(){
  vec3 P = vPlace + uEye.xyz;
  vec3 dx = dFdx(vPlace), dy = dFdy(vPlace);
  vec4 slope = vec4(dx.xz, dy.xz);
  float px = max(0.001, max(length(dx.xz), length(dy.xz)));
  vec3 up = normalize(cross(dx, dy));
  if (up.y < 0.0) up = -up;
  Patch s = Patch(up, vec3(0.0), 0.0, 1.0, 0.0);
  if (vHole.z > 0.0) brokenAsphalt(s, vAt * ${BROKEN_EDGE.toFixed(2)}, px, slope);
  else puddle(s, P.xz, slope);
  vec3 flatRoad = up;
  float crest = 0.0;
#ifndef LEAN
  if (s.water > 0.0 && uRoadRain > 0.0) {
    vec2 flow = vec2(0.05, 0.09) * uEye.w;
    vec2 surface = textureGrad(uRipples, P.xz * 1.3 + flow, slope.xy * 1.3, slope.zw * 1.3).rg;
    flatRoad.xz += (surface - 0.5) * 0.09;
    float close = 1.0 - smoothstep(0.012, 0.05, px);
    if (close > 0.0) {
      vec2 hits = rings(P.xz * 3.6, uEye.w * 1.17);
      hits += rings(P.zx * 5.2 + 0.37, uEye.w * 1.67).yx * 0.62;
      flatRoad.xz += hits * 0.22 * close;
      crest = min(1.0, length(hits) * 1.55) * close;
    }
  }
#endif
  vec3 n = normalize(mix(s.normal, flatRoad, s.water));
  float rough = mix(0.85 - 0.19 * uHalo.w, 0.093, s.water);
  vec3 albedo = mix(s.albedo, vec3(0.057, 0.054, 0.048), s.water);
  vec3 f0 = vec3(mix(0.04, 0.043, s.water));
  s.shade = mix(s.shade, 1.0, s.water);
  Site site = siteAt(P, up);
  vec3 light = litSurface(albedo, rough, f0, vPlace, n, ambientLight(n), site, s.shade);
#ifndef LEAN
  if (s.water > 0.5 && uStreetAt.w > 0.5) {
    vec3 ray = normalize(vPlace);
    vec3 R = reflect(ray, n);
    vec3 sky = skyMirror(R, rough);
    vec3 share = mirrorShare(f0, rough, max(-dot(n, ray), 0.0));
    float reach = 1.0 - smoothstep(10.0, 30.0, length(P - uStreetAt.xyz));
    light += (streetMirror(R, P, sky, rough) - sky) * share * reach
      * mix(0.3, 1.0, site.open) * s.shade * smoothstep(0.5, 1.0, s.water);
  }
#endif
  // The steep leading edge of each ring scatters skylight.
  light += crest * s.water * ambientLight(up) * (0.025 + 0.075 * site.open);
  // Retain a little of the wet asphalt beneath the water.
  s.alpha *= 1.0 - 0.17 * s.water;
  float seen = 1.0 - smoothstep(25.0, 45.0, length(vPlace.xz));
  colour = vec4(display(throughAir(light, vPlace)), s.alpha * seen);
}
`;
