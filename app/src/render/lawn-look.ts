// The colour of summer grass at a place. The ground shader and the grass blades around the player
// (okh-art/meadow-plugin.ts) read the same field, so blades fade into the lawn they stand on.

/** Value noise shared by the ground shaders; a tile is one unit. */
export const GROUND_NOISE_GLSL = /* glsl */ `
float bellGroundHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float bellGroundNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bellGroundHash(i);
  float b = bellGroundHash(i + vec2(1.0, 0.0));
  float c = bellGroundHash(i + vec2(0.0, 1.0));
  float d = bellGroundHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

/** Multiplier of the lawn tone: deep green hollows, sun-dried spots and darker clover patches. */
export const LAWN_TINT_GLSL = /* glsl */ `
vec3 bellLawnTint(vec2 p) {
  float broad = bellGroundNoise(p * 0.031 + 4.3) * 0.62 + bellGroundNoise(p * 0.12 + 1.7) * 0.38;
  float clover = smoothstep(0.60, 0.78, bellGroundNoise(p * 0.33 + 9.1));
  vec3 tint = mix(vec3(0.80, 0.90, 0.78), vec3(1.10, 1.06, 1.02), smoothstep(0.24, 0.58, broad));
  tint = mix(tint, vec3(1.42, 1.17, 1.30), smoothstep(0.62, 0.80, broad));
  return tint * mix(vec3(1.0), vec3(0.78, 0.90, 0.92), clover);
}
`;

const fract = (v: number) => v - Math.floor(v);

/** The GLSL hash and noise above, for work done once per place on the CPU. */
function groundHash(x: number, y: number): number {
  let a = fract(x * 0.1031),
    b = fract(y * 0.1031),
    c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
export function groundNoise(x: number, y: number): number {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  const a = groundHash(ix, iy),
    b = groundHash(ix + 1, iy);
  const c = groundHash(ix, iy + 1),
    d = groundHash(ix + 1, iy + 1);
  const near = a + (b - a) * fx;
  return near + (c + (d - c) * fx - near) * fy;
}
const smoothstep = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `bellLawnTint` on the CPU: writes r, g, b into `out` and returns how much of it is clover. */
export function lawnTint(x: number, z: number, out: number[]): number {
  const broad =
    groundNoise(x * 0.031 + 4.3, z * 0.031 + 4.3) * 0.62 +
    groundNoise(x * 0.12 + 1.7, z * 0.12 + 1.7) * 0.38;
  const clover = smoothstep(0.6, 0.78, groundNoise(x * 0.33 + 9.1, z * 0.33 + 9.1));
  const sunny = smoothstep(0.24, 0.58, broad),
    dry = smoothstep(0.62, 0.8, broad);
  out[0] = mix(mix(0.8, 1.1, sunny), 1.42, dry) * mix(1, 0.78, clover);
  out[1] = mix(mix(0.9, 1.06, sunny), 1.17, dry) * mix(1, 0.9, clover);
  out[2] = mix(mix(0.78, 1.02, sunny), 1.3, dry) * mix(1, 0.92, clover);
  return clover;
}
