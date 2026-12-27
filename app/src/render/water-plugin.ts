// One shader for every Okhtyrka water surface (realism gap 5): muted natural colours instead of
// the turquoise flat ribbon, world-space ripple normals from the shared noise tile (animated,
// zero extra assets), Fresnel sky reflection and a sun glint. Injected into the one shared
// StandardMaterial named `water` (classic-look.ts reuses it for every tile), so fog and the
// city tone mapping still apply after the colour is written.
import { fragmentUniforms } from './fragment-uniforms';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { CITY_FULL_SUN, getCitySkyState } from './city-sky';
import { skyNoiseTexture } from './sky-noise';
import { WATER_MASK_ALPHA } from './zp-postprocess';

/** Water material names in the city tiles and in the outer 15.6 km region tiles. */
const WATER_MATERIAL_NAMES = new Set(['water', 'region_water']);

/** True for every exported water surface; they all share the one water shader. */
export function isWaterMaterialName(name: string | undefined): boolean {
  return name !== undefined && WATER_MATERIAL_NAMES.has(name);
}

export const WATER_PLUGIN_NAME = 'BellWater';
export const WATER_DEFINE = 'BELL_WATER';
/** Grass-ripple normal strength: still water, readable flow from street and air. */
export const WATER_RIPPLE_STRENGTH = 1.05;
export const WATER_FRESNEL_FLOOR = 0.03;
/** Ripple detail is full up to this distance, m, and mostly gone by the far one. */
export const WATER_DETAIL_NEAR_M = 70;
export const WATER_DETAIL_FAR_M = 450;

export class WaterPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, WATER_PLUGIN_NAME, 230, { [WATER_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[WATER_DEFINE] = this._material.name === 'water';
  }

  override getClassName(): string {
    return 'WaterPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellWaterTex');
  }

  override getUniforms() {
    return fragmentUniforms([
      { name: 'bellWaterA', size: 4, type: 'vec4' },
      { name: 'bellWaterB', size: 4, type: 'vec4' },
      { name: 'bellWaterC', size: 4, type: 'vec4' },
      { name: 'bellWaterD', size: 4, type: 'vec4' },
      { name: 'bellWaterE', size: 4, type: 'vec4' },
      { name: 'bellWaterF', size: 4, type: 'vec4' },
    ]);
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    bindWaterUniforms(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    bindWaterUniforms(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef ${WATER_DEFINE}\nuniform sampler2D bellWaterTex;\n#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef ${WATER_DEFINE}\n${WATER_COLOR}\n#endif`,
    };
  }
}

const WATER_COLOR = /* glsl */ `
  {
    float wTime = bellWaterA.x;
    vec2 wp = vPositionW.xz;
    vec4 n1 = texture2D(bellWaterTex, wp * 0.036 + vec2(wTime * 0.009, wTime * 0.005));
    vec4 n2 = texture2D(bellWaterTex, wp * 0.093 + vec2(-wTime * 0.014, wTime * 0.011));
    // Ripples and glint fade out with distance: under a pixel they alias into white sparkle.
    float wDist = distance(vEyePosition.xyz, vPositionW);
    float wNear = 1.0 - smoothstep(${WATER_DETAIL_NEAR_M.toFixed(1)}, ${WATER_DETAIL_FAR_M.toFixed(1)}, wDist);
    float wFine = 1.0 - smoothstep(${(WATER_DETAIL_NEAR_M * 0.5).toFixed(1)}, ${(WATER_DETAIL_FAR_M * 0.5).toFixed(1)}, wDist);
    vec2 slope = ((n1.ba * 2.0 - 1.0) * 0.52 + (n2.ba * 2.0 - 1.0) * 0.48 * wFine) * mix(0.12, 1.0, wNear);
    vec3 N = normalize(vec3(slope.x * ${WATER_RIPPLE_STRENGTH}, 1.0, slope.y * ${WATER_RIPPLE_STRENGTH}));
    vec3 V = normalize(viewDirectionW);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = clamp(${WATER_FRESNEL_FLOOR} + ${(1 - WATER_FRESNEL_FLOOR).toFixed(3)} * pow(1.0 - ndv, 5.0), 0.0, 0.55);
    vec3 R = reflect(-V, N);
    float ry = clamp(R.y, 0.0, 1.0);
    vec3 sky = mix(bellWaterC.rgb, bellWaterD.rgb, pow(ry, 0.55)) * vec3(0.92, 0.96, 0.94);
    // Turbid green-brown shallows blending into grey-blue deeper water, broken by slow patches.
    vec3 deep = mix(bellWaterE.rgb, bellWaterF.rgb, smoothstep(0.32, 0.68, n1.r));
    deep *= 0.86 + 0.28 * n2.g;
    vec3 col = mix(deep, sky, fres);
    float spec = pow(max(dot(R, bellWaterB.xyz), 0.0), 110.0);
    col += vec3(1.0, 0.92, 0.78) * spec * bellWaterB.w * 0.9 * mix(0.25, 1.0, wNear);
    color.rgb = col;
    if (bellWaterA.y > 0.5) color.a = ${WATER_MASK_ALPHA.toFixed(2)};
  }
`;

function bindWaterUniforms(ubo: UniformBuffer, scene: Scene): void {
  const state = getCitySkyState(scene);
  if (!state) return;
  ubo.setTexture('bellWaterTex', skyNoiseTexture(scene));
  ubo.updateFloat4(
    'bellWaterA',
    state.time,
    ssrMaskScenes.has(scene) ? 1 : 0,
    state.graded ? 1 : 0,
    state.night ? 1 : 0,
  );
  const sun = scene.lights.find(light => light.name === 'sun') as DirectionalLight | undefined;
  if (sun) {
    const d = sun.direction;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    ubo.updateFloat4(
      'bellWaterB',
      -d.x / len,
      -d.y / len,
      -d.z / len,
      Math.min(Math.max(sun.intensity / CITY_FULL_SUN, 0), 1),
    );
  } else {
    ubo.updateFloat4('bellWaterB', 0.45, 0.56, 0.36, 0.4);
  }
  ubo.updateFloat4(
    'bellWaterC',
    state.waterHorizon[0],
    state.waterHorizon[1],
    state.waterHorizon[2],
    1,
  );
  ubo.updateFloat4(
    'bellWaterD',
    state.waterZenith[0],
    state.waterZenith[1],
    state.waterZenith[2],
    1,
  );
  ubo.updateFloat4(
    'bellWaterE',
    state.waterDeepGreen[0],
    state.waterDeepGreen[1],
    state.waterDeepGreen[2],
    1,
  );
  ubo.updateFloat4(
    'bellWaterF',
    state.waterDeepBlue[0],
    state.waterDeepBlue[1],
    state.waterDeepBlue[2],
    1,
  );
}

const waterMaterials = new WeakMap<Scene, StandardMaterial>();
const ssrMaskScenes = new WeakSet<Scene>();

/** Tags water pixels with WATER_MASK_ALPHA so the ZP post-process can add screen-space reflections. */
export function setWaterSsrMaskEnabled(scene: Scene, enabled: boolean): void {
  if (ssrMaskScenes.has(scene) === enabled) return;
  if (enabled) ssrMaskScenes.add(scene);
  else ssrMaskScenes.delete(scene);
  for (const material of scene.materials) {
    if (material.pluginManager?.getPlugin(WATER_PLUGIN_NAME)) {
      material.markAsDirty(Material.MiscDirtyFlag);
    }
  }
}

/**
 * The scene's single shared water material: every tile's `water` mesh points at it, so one
 * material, one shader program and one uniform buffer cover the whole river and all lakes.
 */
export function waterMaterialFor(scene: Scene): StandardMaterial {
  const known = waterMaterials.get(scene);
  if (known && scene.materials.includes(known)) return known;
  const material = new StandardMaterial('water', scene);
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.emissiveColor = Color3.Black();
  material.ambientColor = Color3.Black();
  material.backFaceCulling = true;
  material.transparencyMode = Material.MATERIAL_OPAQUE;
  new WaterPlugin(material);
  material.onDisposeObservable.addOnce(() => {
    if (waterMaterials.get(scene) === material) waterMaterials.delete(scene);
  });
  waterMaterials.set(scene, material);
  return material;
}
