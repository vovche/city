// ZP ground detail: tiles the Poly Haven diffuse layers and the procedural PBR layer
// (height/normal/roughness) over classic StandardMaterial ground surfaces in world space, faded
// out with distance so the overview keeps its baked terrain colours.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import type { GroundPbrLayer, GroundPbrTextures } from './city-ground-pbr';
import { materialGroundFamily } from './ground-plugin';

export const ZP_GROUND_PLUGIN_NAME = 'BellZpGround';
export const ZP_GROUND_DEFINE = 'BELL_ZP_GROUND';

/** World-space tile size per PBR ground layer, m. */
export const ZP_GROUND_TILE_M: Record<GroundPbrLayer, number> = {
  asphalt: 4.5,
  paving: 2.4,
  dirt: 3.0,
  grass: 2.0,
  sand: 3.0,
};

/** Detail is full on the street, fades out before it aliases in the overview. */
const ZP_GROUND_NEAR_M = 55;
const ZP_GROUND_FAR_M = 130;
/** LOD bias that lands on the 1×1 mip of a ≤4K detail texture (its mean colour). */
const ZP_GROUND_MEAN_MIP_BIAS = 12;
/** Clamp of the detail modulation so dark cracks/bright stones stay plausible. */
const ZP_GROUND_MOD_MIN = 0.6;
const ZP_GROUND_MOD_MAX = 1.45;
/** How much per-texel hue variation each layer keeps (0 = luminance only; asphalt stays grey). */
export const ZP_GROUND_CHROMA: Record<GroundPbrLayer, number> = {
  asphalt: 0,
  paving: 0.15,
  dirt: 0.35,
  grass: 0.35,
  sand: 0.3,
};

interface GroundState {
  textures: GroundPbrTextures | null;
  strength: number;
}

const groundStates = new WeakMap<Scene, GroundState>();
const fallbackTextures = new WeakMap<Scene, { diffuse: RawTexture; layer: RawTexture }>();

export function setZpGroundState(
  scene: Scene,
  textures: GroundPbrTextures | null,
  strength: number,
): void {
  let state = groundStates.get(scene);
  if (!state) {
    state = { textures: null, strength: 0 };
    groundStates.set(scene, state);
  }
  state.textures = textures;
  state.strength = Math.max(0, strength);
}

export function getZpGroundStrength(scene: Scene): number {
  return groundStates.get(scene)?.strength ?? 0;
}

function fallbackFor(scene: Scene): { diffuse: RawTexture; layer: RawTexture } {
  const known = fallbackTextures.get(scene);
  if (known) return known;
  const pixels = new Uint8Array([255, 255, 255, 255]);
  const make = (name: string): RawTexture => {
    const texture = new RawTexture(
      pixels,
      1,
      1,
      Constants.TEXTUREFORMAT_RGBA,
      scene,
      false,
      false,
      Constants.TEXTURE_NEAREST_SAMPLINGMODE,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
    );
    texture.name = name;
    texture.gammaSpace = false;
    return texture;
  };
  const handle = {
    diffuse: make('zp-ground-fallback-diffuse'),
    layer: make('zp-ground-fallback-layer'),
  };
  fallbackTextures.set(scene, handle);
  scene.onDisposeObservable.addOnce(() => {
    if (fallbackTextures.get(scene) === handle) fallbackTextures.delete(scene);
  });
  return handle;
}

/** Which PBR ground layer (if any) a live standard material should sample. */
export function zpGroundLayer(material: Material): GroundPbrLayer | null {
  const family = materialGroundFamily(material);
  const name = `${material.name ?? ''}`.toLowerCase();
  if (family === 'asphalt-road' || family === 'asphalt-plain') return 'asphalt';
  if (family === 'paving') return 'paving';
  if (family === 'dirt') return 'dirt';
  if (family === 'zone') {
    if (/sand|beach|bank|shore|quay/.test(name)) return 'sand';
    if (/dirt|soil|shoulder|field/.test(name)) return 'dirt';
    return 'grass';
  }
  return null;
}

export class ZpGroundPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, ZP_GROUND_PLUGIN_NAME, 214, { [ZP_GROUND_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[ZP_GROUND_DEFINE] = zpGroundLayer(this._material) !== null;
  }

  override getClassName(): string {
    return 'ZpGroundPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellZpDiff', 'bellZpLayer');
  }

  override getUniforms() {
    return {
      ubo: [{ name: 'bellZpGroundA', size: 4, type: 'vec4' }],
      fragment: 'uniform vec4 bellZpGroundA;',
    };
  }

  private bindGround(ubo: UniformBuffer, scene: Scene): void {
    const layer = zpGroundLayer(this._material);
    if (!layer) return;
    const state = groundStates.get(scene);
    const fallback = fallbackFor(scene);
    const textures = state?.textures ?? null;
    const diff = textures?.detailDiffuse[layer] ?? null;
    const procLayer = textures?.layers[layer] ?? fallback.layer;
    ubo.setTexture('bellZpDiff', diff ?? fallback.diffuse);
    ubo.setTexture('bellZpLayer', procLayer);
    ubo.updateFloat4(
      'bellZpGroundA',
      textures ? state!.strength : 0,
      ZP_GROUND_TILE_M[layer],
      diff ? 1 : 0,
      ZP_GROUND_CHROMA[layer],
    );
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    this.bindGround(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    this.bindGround(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef ${ZP_GROUND_DEFINE}
uniform sampler2D bellZpDiff;
uniform sampler2D bellZpLayer;
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `#ifdef ${ZP_GROUND_DEFINE}
#ifdef BELL_CITY_SURFACE
if (bellSurfaceInfo.x <= 0.0)
#endif
if (bellZpGroundA.x > 0.001) {
  vec2 zpUv = vPositionW.xz / bellZpGroundA.y;
  vec3 zpDiff = texture2D(bellZpDiff, zpUv).rgb;
  // The coarsest mip is the texture's mean colour: modulate relative to it, so the source's own
  // tint and exposure (brownish asphalt, yellow grass) never shift the baked surface colour.
  vec3 zpMean = max(texture2D(bellZpDiff, zpUv, ${ZP_GROUND_MEAN_MIP_BIAS.toFixed(1)}).rgb, vec3(0.02));
  const vec3 zpLumW = vec3(0.299, 0.587, 0.114);
  float zpRel = dot(zpDiff, zpLumW) / max(dot(zpMean, zpLumW), 0.02);
  vec3 zpTint = zpDiff / zpMean;
  vec3 zpDetail = clamp(mix(vec3(zpRel), zpTint, bellZpGroundA.w), ${ZP_GROUND_MOD_MIN.toFixed(2)}, ${ZP_GROUND_MOD_MAX.toFixed(2)});
  vec3 zpProc = zpDetail;
  if (bellZpGroundA.z < 0.5) zpProc = vec3(0.72 + 0.56 * texture2D(bellZpLayer, zpUv).a);
  vec3 zpMod = mix(zpProc, zpDetail, bellZpGroundA.z);
  float zpFade = 1.0 - smoothstep(${ZP_GROUND_NEAR_M.toFixed(1)}, ${ZP_GROUND_FAR_M.toFixed(1)}, distance(vEyePosition.xyz, vPositionW));
  baseColor.rgb *= mix(vec3(1.0), zpMod, clamp(bellZpGroundA.x * zpFade, 0.0, 1.0));
}
#endif`,
    };
  }
}

/** Registers the ground plugin for every StandardMaterial created from now on (idempotent). */
export function registerZpGroundPlugin(): void {
  RegisterMaterialPlugin(ZP_GROUND_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new ZpGroundPlugin(material) : null,
  );
}
