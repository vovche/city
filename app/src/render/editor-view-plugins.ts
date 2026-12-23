// Attaches the editor-only view shaders (building mask, height slice, three city views) to the
// scene's StandardMaterials and the volumetric PBR trees: existing materials, materials created
// by outdoor batching, and future tiles. Uniform-gated; the default game look is untouched.
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import {
  BUILDING_MASK_PLUGIN_NAME,
  BuildingMaskPlugin,
  setHiddenBuildingMask,
} from './building-mask';
import { setCityViewMode } from './city-view';
import { CITY_VIEW_PLUGIN_NAME, CityViewPlugin } from './city-view-plugin';
import { VIEW_CLIP_PLUGIN_NAME, ViewClipPlugin, setViewSlice } from './view-clip';

export interface EditorViewPlugins {
  dispose(keepView?: boolean): void;
}

function attach(material: Material): void {
  if (material instanceof StandardMaterial) {
    if (!material.pluginManager?.getPlugin(BUILDING_MASK_PLUGIN_NAME)) {
      new BuildingMaskPlugin(material);
      material.markAsDirty(Material.AllDirtyFlag);
    }
    if (!material.pluginManager?.getPlugin(VIEW_CLIP_PLUGIN_NAME)) {
      new ViewClipPlugin(material);
      material.markAsDirty(Material.AllDirtyFlag);
    }
  }
  if (material instanceof StandardMaterial || material instanceof PBRMaterial) {
    if (!material.pluginManager?.getPlugin(CITY_VIEW_PLUGIN_NAME)) {
      new CityViewPlugin(material);
      material.markAsDirty(Material.AllDirtyFlag);
    }
  }
}

export function attachEditorViewPlugins(scene: Scene): EditorViewPlugins {
  for (const material of scene.materials) attach(material);
  // Outdoor batches and volumetric trees create fresh materials: attach before first compile.
  const observer = scene.onNewMaterialAddedObservable.add(attach);
  return {
    dispose(keepView = false) {
      scene.onNewMaterialAddedObservable.remove(observer);
      if (keepView) return;
      setCityViewMode(scene, 'reality');
      setHiddenBuildingMask(scene, []);
      setViewSlice(scene, null);
    },
  };
}
