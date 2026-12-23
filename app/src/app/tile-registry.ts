// Remembers which tiles the ground, the water and the parked cars already know, so getting into a
// car does not index every loaded tile again in one frame.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

/** The live services a tile was registered in; another object means another, empty service. */
export interface TileServices {
  ground: object;
  water: object | null;
  mask: object | null;
}

/**
 * Keyed by the mesh list the world holds for the tile. The world makes a new list whenever the
 * meshes of a tile change, and a list that is gone takes its record along.
 */
const known = new WeakMap<readonly AbstractMesh[], TileServices>();

export function rememberTile(meshes: readonly AbstractMesh[], services: TileServices): void {
  const { ground, water, mask } = services;
  known.set(meshes, { ground, water, mask });
}

export function isTileRegistered(
  meshes: readonly AbstractMesh[],
  { ground, water, mask }: TileServices,
): boolean {
  const last = known.get(meshes);
  return last?.ground === ground && last.water === water && last.mask === mask;
}

/** For a tile whose registration was undone or may be incomplete. */
export function forgetTile(meshes: readonly AbstractMesh[]): void {
  known.delete(meshes);
}
