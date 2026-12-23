import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

/** Babylon publishes objects before external images resolve. Only this loader's callbacks
 * establish ownership. Babylon 9 assigns increasing IDs, so exclude older, borrowed objects
 * without copying every resident mesh and texture on each successful tile load. */
export function partialCityImport(scene: Scene, before: ReadonlySet<Material>) {
  const start = scene.getUniqueId();
  const meshes: AbstractMesh[] = [];
  const materials: Material[] = [];
  const textures = new Set<BaseTexture>();
  return {
    onMeshLoaded(mesh: AbstractMesh) {
      if (mesh.uniqueId > start) meshes.push(mesh);
    },
    onMaterialLoaded(material: Material) {
      if (!before.has(material)) materials.push(material);
    },
    onTextureLoaded(texture: BaseTexture) {
      if (texture.uniqueId > start) textures.add(texture);
    },
    discard() {
      if (scene.isDisposed) return;
      // The glTF root also owns intermediate transform nodes. Keep detached primitives covered.
      for (const mesh of meshes) if (!mesh.isDisposed()) mesh.dispose(false, false);
      for (const material of materials) {
        if (!material.getBindedMeshes().length) material.dispose(false, false);
      }
      // Dispose loader-created wrappers only, never all slots of a failed material.
      for (const texture of textures) {
        if (
          texture === scene.environmentTexture ||
          scene.materials.some(m => m.hasTexture(texture))
        )
          continue;
        texture.dispose();
      }
    },
  };
}
