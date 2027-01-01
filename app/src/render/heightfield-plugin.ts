// "Poor man's Lumen" for the Okhtyrka city (W3-HF): sun shadows from buildings, street-canyon AO and
// sky visibility, all read from one city height map (city-heightfield.ts). One multiplier on the
// lit colour: no new meshes, no new materials, no extra draw calls. Injected into StandardMaterial
// like the facade plugin, so it survives freeze and the outdoor merge (fresh merged materials get
// the global registration too; the map and the sun are bound on every draw, not baked in).
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { attachHeightfield, getHeightfieldState, loadCityHeightfield } from './city-heightfield';
import type { CityHeightfield } from './city-heightfield';
import { getCitySkyState } from './city-sky';
import {
  bindLamps,
  LAMP_DEFINE,
  LAMP_GLSL,
  LAMP_UNIFORM,
  lampsLit,
  LIT_LAMPS,
} from './lamps/lamp-light';
import { SUN_HAZE_GLSL } from './sky-shader';
import { compiledWith } from './fast-draws';
import { sunMapState } from './sun/sun-map';
import { bindSunMap, SUN_MAP_DEFINE, SUN_MAP_GLSL, SUN_MAP_UNIFORMS } from './sun/sun-shader';

export const HEIGHTFIELD_PLUGIN_NAME = 'BellHeightfield';
export const HEIGHTFIELD_DEFINE = 'BELL_HEIGHTFIELD';
export const HEIGHTFIELD_GROUND_DEFINE = 'BELL_HF_GROUND';

/** Shadow march: first sample (m along the sun ray), growth per step and number of steps (~4..100 m). */
export const HF_SHADOW_START_M = 4;
export const HF_SHADOW_GROWTH = 1.28;
export const HF_SHADOW_STEPS = 14;
/** A blocker must rise this far above the ray (m): terrain quantisation and the 4.5 m pixel. */
export const HF_BIAS_M = 1;
/** Penumbra width (m of blocker height over the ray). */
export const HF_SOFT_M = 2.5;
/** Light kept inside a shadow: the sky's share, so shade is cooler than the sunny side. */
export const HF_SHADOW_FLOOR = [0.55, 0.6, 0.69] as const;
/** Ground materials read the baked shade channels: sky visibility from A, wetness from B. */
export const HF_GROUND_AO_STRENGTH = 0.5;
/** Floor so dense tree cover never turns the ground black (a multiplier, not sky visibility). */
export const HF_GROUND_AO_FLOOR = 0.5;
export const HF_WET_STRENGTH = 0.4;
/** Wet bank tint (linear multiplier): darker, slightly warmer soil/grass along the water. */
export const HF_WET_TINT = [0.6, 0.56, 0.48] as const;
/**
 * Walls start their shadow ray this far out from the wall (m, ~1.5 map pixels): the bilinear
 * 4.5 m pixel smears a house's own height past its walls, which shadowed sunlit walls from every side.
 */
export const HF_WALL_PUSH_M = 7;
/** Sun below this height (sine of elevation) casts no shadows. */
export const HF_MIN_SUN_Y = 0.08;
/** Sun intensity at which shadows are at full strength (the Okhtyrka day value). */
export const HF_FULL_SUN_INTENSITY = 0.9;

/** Not city surfaces: sky, water, glass and other see-through or self-lit things. */
const SKIPPED = /sky|cloud|water|glass|horizon|star|moon/i;
/** Flat ground materials that take the baked wet band and ground sky visibility (B/A channels). */
const GROUND = /^(ground_|green_|road_|sidewalk$|sidewalk_pavers$|path$|terrain)/i;

const vec3 = (rgb: readonly number[]): string =>
  `vec3(${rgb.map(channel => channel.toFixed(2)).join(', ')})`;

interface SunSource {
  direction: DirectionalLight['direction'];
  intensity: number;
}
const sunByScene = new WeakMap<Scene, SunSource>();

/** Strength 0..1 of the map's sun shadows and of the ground occlusion; the layers module (CB-L1) sets them. */
export interface HeightfieldLayers {
  shadow: number;
  occlusion: number;
}
const layersByScene = new WeakMap<Scene, HeightfieldLayers>();

export function setHeightfieldLayers(scene: Scene, layers: HeightfieldLayers): void {
  layersByScene.set(scene, layers);
}

export class HeightfieldPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    // Babylon writes into the shader only the defines named here.
    super(material, HEIGHTFIELD_PLUGIN_NAME, 220, {
      [HEIGHTFIELD_DEFINE]: false,
      [HEIGHTFIELD_GROUND_DEFINE]: false,
      [SUN_MAP_DEFINE]: false,
      [LAMP_DEFINE]: false,
    });
    this.registerForExtraEvents = true; // hardBindForSubMesh
    this._enable(true);
  }

  private get scene(): Scene {
    return this._material.getScene();
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    const material = this._material;
    const name = material.name ?? '';
    const on =
      getHeightfieldState(this.scene) !== undefined && material.alpha >= 1 && !SKIPPED.test(name);
    defines[HEIGHTFIELD_DEFINE] = on;
    defines[HEIGHTFIELD_GROUND_DEFINE] = on && GROUND.test(name);
    defines[SUN_MAP_DEFINE] = on && sunMapState(this.scene)?.retired === false;
    defines[LAMP_DEFINE] = on && lampsLit(this.scene);
  }

  override isReadyForSubMesh(): boolean {
    const state = getHeightfieldState(this.scene);
    return state === undefined || state.texture.isReady();
  }

  override getClassName(): string {
    return 'HeightfieldPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellHfTex', 'bellSunTex');
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'bellHfA', size: 4, type: 'vec4' },
        { name: 'bellHfB', size: 4, type: 'vec4' },
        { name: 'bellHfSun', size: 4, type: 'vec4' },
        { name: 'bellHfLayer', size: 4, type: 'vec4' },
        { name: 'bellHfHaze', size: 4, type: 'vec4' },
        ...SUN_MAP_UNIFORMS,
        LAMP_UNIFORM,
      ],
      fragment: ['bellHfA', 'bellHfB', 'bellHfSun', 'bellHfLayer', 'bellHfHaze']
        .concat(SUN_MAP_UNIFORMS.map(({ name }) => name))
        .map(name => `uniform vec4 ${name};`)
        .concat(`uniform vec4 ${LAMP_UNIFORM.name}[${LIT_LAMPS}];`)
        .join('\n'),
    };
  }

  /** Frozen materials are shared by many meshes and skip the normal bind: map and sun go here. */
  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    if (!compiledWith(subMesh, HEIGHTFIELD_DEFINE)) return;
    const state = getHeightfieldState(scene);
    if (!state) return;
    const { meta } = state;
    ubo.setTexture('bellHfTex', state.texture as BaseTexture);
    ubo.updateFloat4('bellHfA', meta.x0, meta.z0, 1 / meta.width, 1 / meta.depth);
    ubo.updateFloat4('bellHfB', meta.heightScale * 255, meta.groundMin, meta.groundRange, 0);
    const layers = layersByScene.get(scene);
    ubo.updateFloat4('bellHfLayer', layers?.shadow ?? 1, layers?.occlusion ?? 1, 0, 0);
    // Not asked by the defines: they change at once, the shader in use only when the next is ready.
    if (sunMapState(scene)) {
      bindSunMap(ubo, scene);
      const haze = getCitySkyState(scene)?.sunHaze;
      ubo.updateFloat4('bellHfHaze', haze?.[0] ?? 0, haze?.[1] ?? 0, haze?.[2] ?? 0, 0);
    }
    if (compiledWith(subMesh, LAMP_DEFINE)) bindLamps(ubo, scene);
    const sun = sunByScene.get(scene);
    if (!sun) {
      ubo.updateFloat4('bellHfSun', 0, 1, 0, 0);
      return;
    }
    const d = sun.direction;
    const length = Math.hypot(d.x, d.y, d.z) || 1;
    const toSunY = -d.y / length;
    const strength = toSunY < HF_MIN_SUN_Y ? 0 : Math.min(sun.intensity / HF_FULL_SUN_INTENSITY, 1);
    ubo.updateFloat4('bellHfSun', -d.x / length, toSunY, -d.z / length, strength);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef ${HEIGHTFIELD_DEFINE}
uniform sampler2D bellHfTex;
// Absolute top of whatever stands at xz (terrain or roof), metres; far below outside the map.
float bellHfTop(vec2 xz) {
  vec2 uv = (xz - bellHfA.xy) * bellHfA.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -1.0e4;
#ifdef ${SUN_MAP_DEFINE}
  // An explicit level: a fetch with derivatives makes D3D run both sides of the branches below.
  vec4 s = textureLod(bellHfTex, uv, 0.0);
#else
  vec4 s = texture2D(bellHfTex, uv);
#endif
  return bellHfB.y + s.g * bellHfB.z + s.r * bellHfB.x;
}
// Sun visibility 0..1: march towards the sun, blocked where a roof rises above the ray.
float bellHfShadow(vec3 P, vec3 L, vec3 N) {
  float lit = 1.0;
  vec2 nh = N.xz / max(length(N.xz), 1e-3);
  P.xz += nh * ${HF_WALL_PUSH_M.toFixed(1)} * (1.0 - step(0.7, abs(N.y)));
  float t = ${HF_SHADOW_START_M.toFixed(1)};
  for (int i = 0; i < ${HF_SHADOW_STEPS}; i++) {
    vec3 q = P + L * t;
    float over = bellHfTop(q.xz) - q.y - ${HF_BIAS_M.toFixed(1)};
    lit = min(lit, 1.0 - smoothstep(0.0, ${HF_SOFT_M.toFixed(1)}, over));
    t *= ${HF_SHADOW_GROWTH.toFixed(2)};
  }
  return lit;
}
${SUN_MAP_GLSL}
${SUN_HAZE_GLSL}
${LAMP_GLSL}
// Ground shade channels: A = baked sky visibility around buildings/trees, B = wet bank band.
float bellHfWet(vec4 shade) { return smoothstep(0.05, 0.72, shade.b); }
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: /* glsl */ `
#ifdef ${HEIGHTFIELD_DEFINE}
  {
    // Keep the geometric normal for the heightfield offset on relief-mapped walls.
#ifdef NORMAL
    vec3 hfN = normalize(vNormalW);
#else
    vec3 hfN = normalize(normalW);
#endif
    vec3 hfP = vPositionW + hfN * 0.05;
    float hfFacing = clamp(dot(hfN, bellHfSun.xyz) * 4.0, 0.0, 1.0) * bellHfSun.w;
    float hfLit = 1.0;
    if (hfFacing > 0.0) {
#ifdef ${SUN_MAP_DEFINE}
      // Near the player the drawn map is exact; the height map serves what lies beyond it.
      float hfNear = bellSunReach(hfP);
      if (hfNear < 1.0) hfLit = bellHfShadow(hfP, bellHfSun.xyz, hfN);
      if (hfNear > 0.0) hfLit = mix(hfLit, bellSunLit(hfP, hfN), hfNear);
#else
      hfLit = bellHfShadow(hfP, bellHfSun.xyz, hfN);
#endif
    }
    color.rgb *= mix(vec3(1.0), mix(${vec3(HF_SHADOW_FLOOR)}, vec3(1.0), hfLit), hfFacing * bellHfLayer.x);
#ifdef ${HEIGHTFIELD_GROUND_DEFINE}
#ifdef ${SUN_MAP_DEFINE}
    {
      vec2 hfGuv = (hfP.xz - bellHfA.xy) * bellHfA.zw;
      if (hfGuv.x > 0.0 && hfGuv.y > 0.0 && hfGuv.x < 1.0 && hfGuv.y < 1.0) {
        vec4 hfShade = texture2D(bellHfTex, hfGuv);
        color.rgb *= mix(1.0, max(hfShade.a, ${HF_GROUND_AO_FLOOR.toFixed(2)}), ${HF_GROUND_AO_STRENGTH.toFixed(2)} * bellHfLayer.y);
        color.rgb *= mix(vec3(1.0), vec3(${HF_WET_TINT.join(', ')}),
                         bellHfWet(hfShade) * ${HF_WET_STRENGTH.toFixed(2)});
      }
    }
#endif
#endif
#ifdef ${LAMP_DEFINE}
    color.rgb *= 1.0 + bellLampLight(vPositionW, hfN);
#endif
  }
#endif
`,
      // After tone mapping, in display colours like the sky: what the fog swallows takes the glow of
      // the horizon behind it.
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: /* glsl */ `
#if defined(${SUN_MAP_DEFINE}) && defined(FOG)
  if (fog < 0.985)
    color.rgb += bellHfHaze.rgb * (1.0 - fog)
               * bellSunHaze(normalize(vPositionW - vEyePosition.xyz), bellHfSun.xyz);
#endif
`,
    };
  }
}

/** The sun shadow map appeared or went away: every surface that reads shadows compiles again. */
export function refreshHeightfieldSurfaces(scene: Scene): void {
  for (const material of scene.materials)
    if (material.pluginManager?.getPlugin(HEIGHTFIELD_PLUGIN_NAME))
      material.markAsDirty(Material.MiscDirtyFlag);
}

/**
 * Turns the look on for a scene: uploads the map, registers the plugin for every StandardMaterial
 * created from now on (also the merged outdoor batches) and tells it which light is the sun.
 * Call before the city materials exist; the engine drops global plugins on disposal.
 */
export function enableHeightfield(scene: Scene, map: CityHeightfield, sun: SunSource): void {
  attachHeightfield(scene, map);
  sunByScene.set(scene, sun);
  RegisterMaterialPlugin(HEIGHTFIELD_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new HeightfieldPlugin(material) : null,
  );
}

/** Loads the package map and enables the look; without a map nothing is registered. */
export async function setupCityHeightfield(
  scene: Scene,
  sun: SunSource,
  jsonUrl: string,
): Promise<boolean> {
  const map = await loadCityHeightfield(jsonUrl);
  if (!map || scene.isDisposed) return false;
  enableHeightfield(scene, map, sun);
  return true;
}
