// Counts the changes inside standing meshes (a broken fence loses its triangles), which the list of
// sun casters cannot show: the cached shadow map is drawn again when the number moved.
import type { Scene } from '@babylonjs/core/scene';

const revisions = new WeakMap<Scene, number>();

export const casterRevision = (scene: Scene): number => revisions.get(scene) ?? 0;

export function raiseCasterRevision(scene: Scene): void {
  revisions.set(scene, casterRevision(scene) + 1);
}
