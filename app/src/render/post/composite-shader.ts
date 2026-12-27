// The last pass of the high preset: contact shade, river reflections, glow, colour grade.
import { GLASS_GLSL, GLASS_UNIFORMS } from './glass-rain';
import { DEPTH_GLSL } from './pass';

/** Steps of the reflection ray before the hit is refined. */
const SSR_STEPS = 14;
/** Longest reflection ray, m. */
const SSR_REACH_M = 90;

export const COMPOSITE_UNIFORMS = [
  'zpLens',
  'viewMat',
  'zpParams',
  'zpGlow',
  'zpAoTexel',
  ...GLASS_UNIFORMS,
];
export const COMPOSITE_SAMPLERS = ['depthSampler', 'waveSampler', 'aoSampler', 'bloomSampler'];

export const COMPOSITE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D waveSampler;
uniform sampler2D aoSampler;
uniform sampler2D bloomSampler;
${DEPTH_GLSL}
${GLASS_GLSL}
uniform mat4 viewMat;
// x: seconds for the ripples, y: reflections on, z: contact shade strength, w: pages
uniform vec4 zpParams;
// rgb: colour and strength of the glow
uniform vec4 zpGlow;
uniform vec2 zpAoTexel;

// Half-size shade brought up along the depth edges of the full picture.
float contactShade(float dist) {
  // On pages, raw AO samples full pixel 2i + 0.5. The compact box is
  // centred one full pixel earlier, at 2i - 0.5. Invert that mapping
  // using the actual depth dimensions, including on odd-sized screens.
  vec2 at = zpParams.w > 0.5
    ? vUV * vec2(textureSize(depthSampler, 0)) * 0.5 + 0.25
    : vUV / zpAoTexel - 0.5;
  vec2 f = fract(at);
  vec2 base = (floor(at) + 0.5) * zpAoTexel;
  float sum = 0.0;
  float weight = 1e-4;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec2 s = textureLod(aoSampler, base + o * zpAoTexel, 0.0).rg;
    vec2 b = mix(1.0 - f, f, o);
    float w = (b.x * b.y + 0.02) / (0.02 + abs(s.g - dist) / (0.2 + dist * 0.05));
    sum += s.r * w;
    weight += w;
  }
  return sum / weight;
}

// 1 when the ray point lies just behind what the picture shows there.
bool mirrorHit(vec3 p, vec3 ray, vec3 up, float reach, out vec2 uv, out vec3 seen) {
  vec3 q = p + ray * reach;
  if (q.z > -0.2) return false;
  uv = q.xy * zpLens.xy / -q.z * 0.5 + 0.5;
  if (uv.x < 0.001 || uv.x > 0.999 || uv.y < 0.001 || uv.y > 0.999) return false;
  float dist = zpDistance(uv);
  if (dist > 5000.0 || -q.z < dist || -q.z - dist > 8.0) return false;
  if (dot(zpViewPoint(uv, dist) - p, up) <= 0.01) return false;
  vec4 c = textureLod(textureSampler, uv, 0.0);
  seen = c.rgb;
  return c.a > 0.75;
}

vec3 waterMirror(vec3 p, vec3 color) {
  vec3 up = normalize(viewMat[1].xyz);
  vec2 w = vUV * vec2(3.0, 5.0);
  float t = zpParams.x;
  vec2 wind = (texture2D(waveSampler, w + vec2(t * 0.03, t * 0.02)).ba - 0.5)
            + (texture2D(waveSampler, w * 2.0 + vec2(-t * 0.02, t * 0.035)).ba - 0.5) * 0.5;
  vec3 ray = reflect(normalize(p), up);
  ray.xy += wind * 0.16;
  ray = normalize(ray);
  vec2 uv = vUV;
  vec3 seen = color;
  float lo = 0.0;
  float hi = -1.0;
  for (int i = 1; i <= ${SSR_STEPS}; i++) {
    float f = float(i) / ${SSR_STEPS.toFixed(1)};
    float reach = ${SSR_REACH_M.toFixed(1)} * f * f;
    if (mirrorHit(p, ray, up, reach, uv, seen)) { hi = reach; break; }
    lo = reach;
  }
  if (hi < 0.0) return color;
  vec2 bestUv = uv;
  vec3 best = seen;
  for (int i = 0; i < 4; i++) {
    float mid = (lo + hi) * 0.5;
    if (mirrorHit(p, ray, up, mid, uv, seen)) { hi = mid; bestUv = uv; best = seen; }
    else lo = mid;
  }
  float ndv = clamp(-dot(up, normalize(p)), 0.0, 1.0);
  float fresnel = 0.14 + 0.52 * pow(1.0 - ndv, 3.0);
  float edge = min(min(bestUv.x, 1.0 - bestUv.x), min(bestUv.y, 1.0 - bestUv.y));
  return mix(color, best, clamp(fresnel * smoothstep(0.0, 0.09, edge), 0.0, 0.85));
}

void main() {
  vec4 pixel = textureLod(textureSampler, vUV, 0.0);
  vec3 color = pixel.rgb;
  float dist = zpDistance(vUV);
  if (dist < 5000.0) {
    if (dist < 130.0 && zpParams.z > 0.0) color *= mix(1.0, contactShade(dist), zpParams.z);
    if (zpParams.y > 0.5 && pixel.a < 0.75 && pixel.a > 0.05)
      color = waterMirror(zpViewPoint(vUV, dist), color);
  }
  if (glassRain.y > 0.0) color = throughGlass(color,dist);
  vec3 glow = zpGlow.r > 0.0 ? textureLod(bloomSampler, vUV, 0.0).rgb * zpGlow.rgb : vec3(0.0);
  color = 1.0 - (1.0 - clamp(color, 0.0, 1.0)) * (1.0 - clamp(glow, 0.0, 1.0));
  // Grade: a little more colour, cool shadows against warm lights, a gentle vignette.
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  if (zpParams.w > 0.5) {
    // Deeper midtones under trees and eaves. Both ends of the curve and
    // the brightness of signs at night stay put.
    color = mix(vec3(luma),color,0.98);
    color += color * (1.0-color) * (luma-0.58) * 0.48 * smoothstep(0.06,0.28,luma);
  } else color = mix(vec3(luma), color, 1.07);
  color += mix(vec3(-0.008, 0.0, 0.016), vec3(0.014, 0.004, -0.012), smoothstep(0.1, 0.8, luma));
  vec2 q = vUV - 0.5;
  color *= 1.0 - 0.22 * smoothstep(0.12, 0.62, dot(q, q));
  float grain = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5;
  gl_FragColor = vec4(clamp(color + grain / 255.0, 0.0, 1.0), 1.0);
}`;
