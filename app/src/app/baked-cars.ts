// Drops the parked cars that the generator baked into a tile. The licensed models stand in the same
// places and the baked boxes are never shown, so merging and uploading them is wasted work and
// memory: about 12% of the vertices around the player.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { parkedPart } from '../render/batch-family';
import type { BatchableWorld } from '../render/outdoor-batches';

/** By mesh name only: a material name alone can belong to a mesh that is on screen. */
function isDroppable(mesh: AbstractMesh): boolean {
  if (parkedPart(mesh.name ?? '') === null) return false;
  // Disposing such a mesh would take other meshes along; it stays and is hidden like before.
  return !mesh.getChildren().length && !(mesh instanceof Mesh && mesh.hasInstances);
}

/**
 * Takes the baked cars out of the tile's lists and returns them for disposal. Call after the
 * classic look, which must see every user of a material, and before batching. The materials stay
 * with the tile owner, which releases the ones without users.
 */
export function takeBakedCars(
  tile: BatchableWorld,
  intended?: Map<AbstractMesh, boolean>,
): AbstractMesh[] {
  const cars = new Set(tile.outdoorMeshes.filter(isDroppable));
  const rest = tile.staticMeshes.filter(mesh => !cars.has(mesh));
  // A tile must keep at least one mesh: the world treats an empty one as a failed import.
  if (cars.size === 0 || rest.length === 0) return [];
  tile.staticMeshes = rest;
  tile.outdoorMeshes = tile.outdoorMeshes.filter(mesh => !cars.has(mesh));
  tile.outdoorRevision++;
  for (const car of cars) intended?.delete(car);
  return [...cars];
}

/** Materials and textures can be shared with live tiles: they are not touched here. */
export function disposeBakedCar(mesh: AbstractMesh): void {
  mesh.dispose(false, false);
}
