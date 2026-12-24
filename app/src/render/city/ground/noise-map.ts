// Irregularity of the ground as one small picture that repeats: baked once, read at any scale. Its
// smaller levels turn grey by themselves, so nothing made from it flickers far away.
import { runFullscreen } from '../gl-program';

const SIZE = 512;
/** Cracked plates along one side of the picture, and how far a crack is felt, in pictures. */
const PLATES = 6;
export const CRACK_REACH = 0.02;

/**
 * r: soft clouds, 1/4 of the picture and finer. g: distance to the next crack, 1 = CRACK_REACH or
 * more. b: small clumps, 1/32 and finer. a: a number of its own for every plate between the cracks.
 */
const BAKE = `#version 300 es
precision highp float;
out vec4 value;
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float lattice(vec2 p, float period, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define CORNER(o) hash22(mod(i + o, period) + seed).x
  return mix(mix(CORNER(vec2(0, 0)), CORNER(vec2(1, 0)), f.x),
    mix(CORNER(vec2(0, 1)), CORNER(vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 q, float period, int octaves, float keep, float seed) {
  float sum = 0.0;
  float share = 1.0;
  float all = 0.0;
  for (int k = 0; k < octaves; k++) {
    sum += share * lattice(q * period, period, seed + float(k) * 17.0);
    all += share;
    share *= keep;
    period *= 2.0;
  }
  return sum / all;
}
void main() {
  vec2 q = gl_FragCoord.xy / ${SIZE}.0;
  float cloud = clouds(q, 4.0, 6, 0.6, 3.0);
  float clump = clouds(q, 32.0, 4, 0.7, 71.0);
  // Cracks: borders between the plates around scattered points, bent by a finer noise.
  vec2 bent = q + 0.035 * (vec2(clouds(q, 8.0, 4, 0.55, 131.0), clouds(q, 8.0, 4, 0.55, 211.0)) - 0.5);
  vec2 p = bent * ${PLATES}.0;
  vec2 cell = floor(p);
  vec2 nearest = vec2(0.0);
  vec2 owner = vec2(0.0);
  float best = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y);
    vec2 d = c + 0.1 + 0.8 * hash22(mod(c, ${PLATES}.0) + 401.0) - p;
    if (dot(d, d) < best) { best = dot(d, d); nearest = d; owner = c; }
  }
  float border = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = owner + vec2(x, y);
    vec2 d = c + 0.1 + 0.8 * hash22(mod(c, ${PLATES}.0) + 401.0) - p;
    vec2 between = d - nearest;
    if (dot(between, between) > 1e-5)
      border = min(border, dot(0.5 * (nearest + d), normalize(between)));
  }
  value = vec4(clamp((cloud - 0.5) * 1.9 + 0.5, 0.0, 1.0),
    clamp(border / ${(PLATES * CRACK_REACH).toFixed(4)}, 0.0, 1.0),
    clamp((clump - 0.5) * 1.9 + 0.5, 0.0, 1.0),
    hash22(mod(owner, ${PLATES}.0) + 877.0).y);
}`;

export function bakeNoiseMap(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(SIZE) + 1, gl.RGBA8, SIZE, SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  runFullscreen(gl, BAKE, { target: texture, width: SIZE, height: SIZE }, () => {});
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
