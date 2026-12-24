// GLSL that reads the sun shadow map, and its uniforms; injected by the heightfield plugin.
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import { sunMapState } from './sun-map';

export const SUN_MAP_DEFINE = 'BELL_SUN_MAP';

export const SUN_MAP_UNIFORMS = ['bellSunU', 'bellSunV', 'bellSunD', 'bellSunP'].map(name => ({
  name,
  size: 4,
  type: 'vec4',
}));

/** Part of the map's half-width where it starts and finishes handing over to the height map. */
const FADE_START = 0.84;
const FADE_END = 0.97;
/** Reading point lifted off the surface, texels: keeps a lit surface from shading itself. */
const NORMAL_OFFSET_TEXELS = 1.6;
/** Half-width of the soft shadow edge, texels. */
const SOFT_TEXELS = 1.35;

export const SUN_MAP_GLSL = /* glsl */ `
#ifdef ${SUN_MAP_DEFINE}
uniform highp sampler2DShadow bellSunTex;
vec3 bellSunAt(vec3 P) {
  vec4 p = vec4(P, 1.0);
  return vec3(dot(bellSunU, p), dot(bellSunV, p), dot(bellSunD, p));
}
// 1 where the map knows the answer, falling to 0 at its rim.
float bellSunReach(vec3 P) {
  vec2 q = abs(bellSunAt(P).xy);
  return (1.0 - smoothstep(${FADE_START}, ${FADE_END}, max(q.x, q.y))) * bellSunP.x;
}
float bellSunLit(vec3 P, vec3 N) {
  vec3 q = bellSunAt(P + N * bellSunP.y) * 0.5 + 0.5;
  vec2 s = vec2(bellSunP.z, bellSunP.w);
  float lit = textureLod(bellSunTex, vec3(q.xy + s * vec2(0.4, 1.0), q.z), 0.0);
  lit += textureLod(bellSunTex, vec3(q.xy + s * vec2(-1.0, 0.4), q.z), 0.0);
  lit += textureLod(bellSunTex, vec3(q.xy + s * vec2(-0.4, -1.0), q.z), 0.0);
  lit += textureLod(bellSunTex, vec3(q.xy + s * vec2(1.0, -0.4), q.z), 0.0);
  return lit * 0.25;
}
#endif`;

/** Binds the current map; harmless for shaders compiled without `SUN_MAP_DEFINE`. */
export function bindSunMap(ubo: UniformBuffer, scene: Scene): void {
  const state = sunMapState(scene);
  if (!state) return;
  const { view, texture, mapSize } = state;
  const m = view.matrix;
  ubo.setTexture('bellSunTex', texture);
  ubo.updateFloat4('bellSunU', m[0]!, m[4]!, m[8]!, m[12]!);
  ubo.updateFloat4('bellSunV', m[1]!, m[5]!, m[9]!, m[13]!);
  ubo.updateFloat4('bellSunD', m[2]!, m[6]!, m[10]!, m[14]!);
  const soft = SOFT_TEXELS / mapSize;
  // Equal penumbra on both axes of the ground although the map is finer along v.
  ubo.updateFloat4(
    'bellSunP',
    state.radiusM > 0 ? 1 : 0,
    view.texelM * NORMAL_OFFSET_TEXELS,
    soft,
    (soft * view.halfU) / view.halfV,
  );
}
