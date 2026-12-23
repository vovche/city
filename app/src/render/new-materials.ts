import type { Scene } from '@babylonjs/core/scene';

/**
 * Babylon visits the submeshes of the entire scene on every dirtying property assignment.
 * A material under construction has no users yet. Like the glTF loader in Babylon 9,
 * restore the old flag directly: the public setter would invalidate every live material.
 * Only for synchronous construction. Touch existing textures and scene settings outside.
 */
export function buildNewMaterials<T>(scene: Scene, create: () => T): T {
  const wasBlocked = scene.blockMaterialDirtyMechanism;
  scene.blockMaterialDirtyMechanism = true;
  try {
    return create();
  } finally {
    scene._forceBlockMaterialDirtyMechanism(wasBlocked);
  }
}
