// Pools of warm light under the street lamps nearest to the viewer, computed in the surface
// shader (heightfield plugin). No Babylon lights: each of those would compile into every material
// and cost every pixel of the city.
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import type { LampSite } from './lamp-sites';

export const LAMP_DEFINE = 'BELL_LAMPS';
/** Lamps that light the ground at once. */
export const LIT_LAMPS = 8;
/** Reach of one lamp, m. */
const REACH_M = 27;
/** Light added to a surface right under a lamp, as a multiple of what it shows without. */
const COLOR = [2.7, 1.7, 0.7] as const;
/** The farthest of the chosen lamps fade in over this share of their distance, not pop. */
const FADE_SHARE = 0.25;

export const LAMP_UNIFORM = {
  name: 'bellLamps',
  size: 4,
  type: 'vec4',
  arraySize: LIT_LAMPS,
};

export const LAMP_GLSL = /* glsl */ `
#ifdef ${LAMP_DEFINE}
vec3 bellLampLight(vec3 P, vec3 N) {
  float sum = 0.0;
  for (int i = 0; i < ${LIT_LAMPS}; i++) {
    vec3 to = bellLamps[i].xyz - P;
    float dd = dot(to, to);
    float reach = max(1.0 - dd * ${(1 / REACH_M ** 2).toFixed(6)}, 0.0);
    if (reach <= 0.0) continue;
    float inv = inversesqrt(max(dd, 1.0));
    // The shade over the bulb keeps the light below the head.
    float below = smoothstep(-0.05, 0.35, to.y * inv);
    sum += reach * reach * below * (0.25 + 0.75 * max(dot(N, to) * inv, 0.0)) * bellLamps[i].w;
  }
  return vec3(${COLOR.join(', ')}) * sum;
}
#endif
`;

/** xyz and strength 0..1 of the lit lamps, four numbers each. */
const lampsByScene = new WeakMap<Scene, Float32Array>();

export const lampsLit = (scene: Scene): boolean => lampsByScene.has(scene);

/** Fills `out` with the lamps nearest to the point, `level` strong; unused places stay dark. */
export function chooseLamps(
  sites: readonly LampSite[],
  x: number,
  z: number,
  out: Float32Array,
  level = 1,
): Float32Array {
  const near = sites
    .map(site => ({ site, distance: Math.hypot(site.x - x, site.z - z) }))
    .sort((a, b) => a.distance - b.distance);
  // The first lamp left out is the distance at which a lamp must be dark.
  const edge = near[LIT_LAMPS]?.distance ?? Infinity;
  out.fill(0);
  for (let i = 0; i < Math.min(LIT_LAMPS, near.length); i++) {
    const { site, distance } = near[i]!;
    const strength = edge === Infinity ? 1 : Math.min((edge - distance) / (edge * FADE_SHARE), 1);
    out.set([site.x, site.y, site.z, strength * level], i * 4);
  }
  return out;
}

/** Turns lamp light on (surfaces compile with it) or off with null. */
export function setLitLamps(scene: Scene, lamps: Float32Array | null): void {
  if (lamps) lampsByScene.set(scene, lamps);
  else lampsByScene.delete(scene);
}

/** Call only for shaders compiled with `LAMP_DEFINE`. */
export function bindLamps(ubo: UniformBuffer, scene: Scene): void {
  const lamps = lampsByScene.get(scene);
  if (lamps) ubo.updateFloatArray(LAMP_UNIFORM.name, lamps);
}
