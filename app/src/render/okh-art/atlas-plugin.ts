import { CITY_SURFACE_PLUGIN } from './names';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { atlasZoneGlsl, cityAtlas, DETAIL_ZONE, type AtlasFamily } from './atlas-surfaces';
import type { CityArt } from './textures';

/** Detail fades from full strength to nothing between these eye distances (m). */
export const DETAIL_NEAR_M = 12;
export const DETAIL_FAR_M = 30;

type Grain = 'mineral' | 'wood' | 'paint';
const GRAINS: Record<Grain, { key: string; sampler: string; strength: number }> = {
  mineral: { key: 'mat-fence-cast-stone', sampler: 'bellAtlasMineral', strength: 0.9 },
  wood: { key: 'mat-silvered-pine', sampler: 'bellAtlasWood', strength: 0.8 },
  paint: { key: 'mat-gate-repaint', sampler: 'bellAtlasPaint', strength: 0.8 },
};
const ORDER = ['mineral', 'wood', 'paint'] as const;
const USES: Record<AtlasFamily, readonly Grain[]> = {
  fence: ORDER,
  kit: ORDER,
  house: ['mineral', 'wood'],
  wall: ['mineral'],
};

/** Grain over an authored atlas. False when this material keeps its plain atlas. */
export function bindCityAtlas(material: StandardMaterial, name: string, art: CityArt): boolean {
  const family = cityAtlas(name);
  // textureGrad needs GLSL ES 3.00. Alpha test cut-outs are fine: only rgb changes.
  const engine = material.getScene().getEngine() as { webGLVersion?: number };
  if (!family || material.alpha < 1 || !material.diffuseTexture || engine.webGLVersion === 1)
    return false;
  const grains = USES[family].filter(g => art.catalog.textures[GRAINS[g].key]?.metres);
  if (!grains.length) return false;
  const plugin = new AtlasPlugin(material, family, grains);
  for (const grain of grains) {
    const { key } = GRAINS[grain];
    const metres = art.catalog.textures[key]!.metres!;
    const release = art.watch(key, texture => (plugin.loaded[grain] = { texture, metres }));
    material.onDisposeObservable.addOnce(release);
  }
  return true;
}

function grainGlsl(grain: Grain, component: 'x' | 'y' | 'z') {
  const { sampler, strength } = GRAINS[grain];
  const define = 'BELL_ATLAS_' + grain.toUpperCase();
  return `
#ifdef ${define}
    if (zone == ${DETAIL_ZONE[grain].toFixed(1)} && bellAtlasInfo.${component} > 0.0) {
      float k = 1.0 / bellAtlasInfo.${component};
      vec3 lum = vec3(0.299,0.587,0.114);
      float grain = dot(textureGrad(${sampler},m*k,mx*k,my*k).rgb,lum);
      float mean = dot(textureLod(${sampler},vec2(0.5),16.0).rgb,lum);
      ratio = 1.0 + (clamp(grain/max(mean,0.04),0.7,1.3)-1.0)*${strength.toFixed(2)};
    }
#endif`;
}

class AtlasPlugin extends MaterialPluginBase {
  readonly loaded: Partial<Record<Grain, { texture: Texture; metres: number }>> = {};
  constructor(
    material: StandardMaterial,
    private family: AtlasFamily,
    private grains: readonly Grain[],
  ) {
    // After the window plugin (210) has keyed the raw texel, before facade weathering (215).
    super(material, CITY_SURFACE_PLUGIN, 213, {
      BELL_CITY_ATLAS: false,
      BELL_ATLAS_FENCE: false,
      BELL_ATLAS_KIT: false,
      BELL_ATLAS_HOUSE: false,
      BELL_ATLAS_WALL: false,
      BELL_ATLAS_MINERAL: false,
      BELL_ATLAS_WOOD: false,
      BELL_ATLAS_PAINT: false,
    });
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }
  override getClassName() {
    return 'BellCityAtlasPlugin';
  }
  override prepareDefines(defines: Record<string, unknown>) {
    defines.BELL_CITY_ATLAS = true;
    defines['BELL_ATLAS_' + this.family.toUpperCase()] = true;
    for (const grain of this.grains) defines['BELL_ATLAS_' + grain.toUpperCase()] = true;
  }
  override getSamplers(samplers: string[]) {
    samplers.push(...this.grains.map(g => GRAINS[g].sampler));
  }
  override getUniforms() {
    return {
      ubo: [{ name: 'bellAtlasInfo', size: 4, type: 'vec4' }],
      fragment: 'uniform vec4 bellAtlasInfo;',
    };
  }
  override hardBindForSubMesh(ubo: UniformBuffer) {
    for (const g of this.grains) ubo.setTexture(GRAINS[g].sampler, this.loaded[g]?.texture ?? null);
    const [x, y, z] = ORDER.map(g => this.loaded[g]?.metres ?? 0);
    ubo.updateFloat4('bellAtlasInfo', x!, y!, z!, 0);
  }
  // Identical text for every family: Babylon keys effects on the defines, not on the code.
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef BELL_CITY_ATLAS
#ifdef BELL_ATLAS_MINERAL
uniform sampler2D bellAtlasMineral;
#endif
#ifdef BELL_ATLAS_WOOD
uniform sampler2D bellAtlasWood;
#endif
#ifdef BELL_ATLAS_PAINT
uniform sampler2D bellAtlasPaint;
#endif
${atlasZoneGlsl()}
#endif`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#if defined(BELL_CITY_ATLAS) && defined(DIFFUSE) && defined(NORMAL)
{
  // Metres along the wall and up it; flat tops use the ground plane.
  vec3 n = normalize(vNormalW);
  vec2 m = vPositionW.xz;
  if (abs(n.y) < 0.5) m = vec2(dot(vPositionW,normalize(vec3(n.z,0.0,-n.x))), vPositionW.y);
  vec2 mx = dFdx(m), my = dFdy(m);
  float fade = 1.0 - smoothstep(${DETAIL_NEAR_M.toFixed(1)},${DETAIL_FAR_M.toFixed(1)},distance(vEyePosition.xyz,vPositionW));
  if (fade > 0.0) {
    float zone = bellAtlasZone(vDiffuseUV);
    float ratio = 1.0;${grainGlsl('mineral', 'x')}${grainGlsl('wood', 'y')}${grainGlsl('paint', 'z')}
#ifdef BELL_WINDOW_LOOK
    ratio = mix(ratio, 1.0, clamp(bellWinM,0.0,1.0));
#endif
    // Luminance only: hue, painted courses and cut-out alpha stay as exported.
    baseColor.rgb *= mix(1.0, ratio, fade);
  }
}
#endif`,
    };
  }
}
