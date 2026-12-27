// Material plugin for the three editor views: injects the palette shader (city-view-shader.ts) into
// StandardMaterial (gamma-space base colour) and PBRMaterial (linear albedo), uniform-gated per
// scene view. Priorities: after every StandardMaterial plugin (250), and for PBR after the foliage
// SSS (235) but before the tree fog (240), so blueprint trees still fade into the paper.
import { fragmentUniforms } from './fragment-uniforms';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { cityViewLookFor, cityViewMode, type CityViewLook, type CityViewMode } from './city-view';
import {
  CITY_VIEW_DEFINE,
  PBR_BEFORE_FOG,
  PBR_BEFORE_LIGHTS,
  STANDARD_BEFORE_FOG,
  STANDARD_BEFORE_LIGHTS,
  VIEW_DEFINITIONS,
} from './city-view-shader';

export { CITY_VIEW_DEFINE } from './city-view-shader';
export const CITY_VIEW_PLUGIN_NAME = 'BellCityView';

const STANDARD_PRIORITY = 250;
const PBR_PRIORITY = 238;
const MODE_CODE: Readonly<Record<CityViewMode, number>> = { reality: 0, urban: 1, blueprint: 2 };

function isViewMaterial(material: Material): boolean {
  return (
    (material instanceof StandardMaterial || material instanceof PBRMaterial) &&
    !/^edit\//.test(material.name ?? '')
  );
}

export class CityViewPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(
      material,
      CITY_VIEW_PLUGIN_NAME,
      material instanceof PBRMaterial ? PBR_PRIORITY : STANDARD_PRIORITY,
      { [CITY_VIEW_DEFINE]: false },
    );
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[CITY_VIEW_DEFINE] = isViewMaterial(this._material);
  }

  override getClassName(): string {
    return 'CityViewPlugin';
  }

  /** Palette class this material renders with (diagnostics: smoke checks, console). */
  get look(): CityViewLook {
    return cityViewLookFor(this._material);
  }

  override getUniforms() {
    return fragmentUniforms([{ name: 'bellViewInfo', size: 4, type: 'vec4' }]);
  }

  /** x: view mode, y: palette category, z: colour family, w: name seed (cached per material). */
  private bindView(ubo: UniformBuffer, scene: Scene): void {
    const look = cityViewLookFor(this._material);
    ubo.updateFloat4(
      'bellViewInfo',
      MODE_CODE[cityViewMode(scene)],
      look.category,
      look.family,
      look.seed,
    );
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    this.bindView(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    this.bindView(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    if (this._material instanceof PBRMaterial) {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: VIEW_DEFINITIONS,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: PBR_BEFORE_LIGHTS,
        CUSTOM_FRAGMENT_BEFORE_FOG: PBR_BEFORE_FOG,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: VIEW_DEFINITIONS,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: STANDARD_BEFORE_LIGHTS,
      CUSTOM_FRAGMENT_BEFORE_FOG: STANDARD_BEFORE_FOG,
    };
  }
}
