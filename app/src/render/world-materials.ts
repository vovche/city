import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { TileBudget } from './tile-budget';

const TEXTURE_SLOTS = [
  'diffuseTexture',
  'ambientTexture',
  'opacityTexture',
  'emissiveTexture',
  'bumpTexture',
  'lightmapTexture',
  'specularTexture',
  'reflectionTexture',
  'refractionTexture',
  // PBR originals stay in the scene after classic-look replaced them on the meshes
  'albedoTexture',
  'metallicTexture',
  'reflectivityTexture',
] as const;

function texturesOf(material: Material): BaseTexture[] {
  const bag = material as unknown as Record<string, unknown>;
  const found: BaseTexture[] = [];
  for (const slot of TEXTURE_SLOTS) {
    const value = bag[slot];
    if (value && typeof (value as BaseTexture).dispose === 'function')
      found.push(value as BaseTexture);
  }
  return found;
}

export function createWorldMaterials(scene: Scene) {
  const materials = new Set<Material>();
  const removedMaterials = new WeakSet<Material>();
  scene.onMaterialRemovedObservable.add(material => {
    removedMaterials.add(material);
    materials.delete(material);
    if (pendingFreezes.delete(material) && !pendingFreezes.size) stopDraining();
  });
  const waiting = new WeakSet<Material>();
  const pendingFreezes = new Map<Material, { budget: TileBudget; run: () => void }>();
  let drainObserver: ReturnType<typeof scene.onAfterRenderObservable.add> | undefined;
  const stopDraining = () => {
    drainObserver?.remove(true);
    drainObserver = undefined;
  };
  const drain = () => {
    for (const [material, { budget, run }] of pendingFreezes) {
      if (!budget.hasTime()) break;
      pendingFreezes.delete(material);
      budget.charge(material, run);
    }
    if (!pendingFreezes.size) stopDraining();
  };
  let lightingRevision = 0;
  const isMoving = (mesh: AbstractMesh) =>
    mesh.skeleton || mesh.morphTargetManager || mesh.animations?.length;

  // A bind proves the shader is ready, even if a tile spent many frames hidden.
  // Wait until rendering finishes before invalidating Babylon's draw wrappers.
  const freezeWhenDrawn = (material: Material, budget?: TileBudget): void => {
    if (material.isFrozen || waiting.has(material)) return;
    waiting.add(material);
    material.onBindObservable.addOnce(mesh => {
      const revision = lightingRevision;
      const run = () => {
        waiting.delete(material);
        if (scene.isDisposed || !materials.has(material) || material.isFrozen) return;
        if (revision !== lightingRevision || mesh.isDisposed() || mesh.material !== material) {
          freezeWhenDrawn(material, budget);
          return;
        }
        if (!material.animations?.length && !material.getBindedMeshes().some(isMoving))
          material.freeze();
      };
      if (!budget) scene.onAfterRenderObservable.addOnce(run);
      else {
        pendingFreezes.set(material, { budget, run });
        drainObserver ??= scene.onAfterRenderObservable.add(drain);
      }
    });
  };

  const adopt = (material: Material, budget?: TileBudget): void => {
    if (removedMaterials.has(material) || materials.has(material) || material.animations?.length)
      return;
    const users = material.getBindedMeshes();
    if (!users.length || users.some(isMoving)) return;
    materials.add(material);
    freezeWhenDrawn(material, budget);
  };

  const reconfigure = (change: () => void, options?: { keepFrozen?: boolean }): void => {
    if (!options?.keepFrozen) {
      lightingRevision++;
      for (const m of materials) if (m.isFrozen) m.unfreeze();
    }
    // Full setup, heroes and editor revisions can create materials outside tile ownership.
    const before = new Set(scene.materials);
    change();
    for (const m of scene.materials) if (!before.has(m)) adopt(m);
    if (!options?.keepFrozen) for (const m of materials) freezeWhenDrawn(m);
  };

  /** Materials still referenced by no live mesh are released with their textures; shared ones stay. */
  const forgetMaterials = (candidates: ReadonlySet<Material>): void => {
    if (candidates.size === 0) return;
    const textures = new Set<BaseTexture>();
    const retained = new Set<BaseTexture>();
    for (const material of candidates) {
      if (material.getBindedMeshes().length) {
        for (const texture of texturesOf(material)) retained.add(texture);
      } else if (!removedMaterials.has(material)) {
        for (const texture of texturesOf(material)) textures.add(texture);
        material.dispose(false, false);
      }
    }
    // Most originals handed their textures straight to their twins. Only check
    // other scene users when a texture could actually lose its last reference.
    for (const texture of retained) textures.delete(texture);
    if (scene.environmentTexture) textures.delete(scene.environmentTexture);
    for (const material of scene.materials) {
      if (!textures.size) break;
      for (const texture of texturesOf(material)) textures.delete(texture);
    }
    for (const texture of textures) texture.dispose();
  };

  return { adopt, reconfigure, forgetMaterials };
}
