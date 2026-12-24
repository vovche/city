// The breakable things of the classic path: triangles of the merged tile meshes.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createDebrisMeshes } from './debris';
import { createPieceSwitch } from './piece-switch';
import { createPropIndex, type TileProvider } from './prop-index';
import type { PropObject } from './prop-objects';
import { shardSource } from './prop-sources';
import type { PropStage, PropTown } from './prop-stage';
import { readShard } from './shards';

/** The generator draws every lamp head as a small box of this material. */
const LAMP_HEAD = 'lamp_head';

export function createMeshStage(scene: Scene): PropStage<PropObject<Mesh>> {
  const pieces = createPieceSwitch(scene);
  const meshes = createDebrisMeshes(scene);
  return {
    read: ({ parts }) =>
      parts.map(({ source, piece }) => ({
        of: source.mesh,
        vertices: readShard(shardSource(source), piece.triangles),
      })),
    takeOut(thing) {
      for (const part of [...thing.parts, ...thing.wires]) pieces.hide(part);
    },
    putBack(thing) {
      for (const part of [...thing.parts, ...thing.wires]) pieces.show(part);
    },
    flush: pieces.flush,
    lampHeads: ({ parts }) =>
      parts
        .filter(({ source }) => source.material === LAMP_HEAD)
        .map(({ piece }) => ({
          x: (piece.minX + piece.maxX) / 2,
          y: (piece.minY + piece.maxY) / 2,
          z: (piece.minZ + piece.maxZ) / 2,
        })),
    wired: ({ wires }) => wires.length > 0,
    draw: meshes.draw,
    dispose: meshes.dispose,
  };
}

export const createMeshTown = (
  scene: Scene,
  world: () => TileProvider | null,
): PropTown<PropObject<Mesh>> => ({
  stage: createMeshStage(scene),
  openIndex: options => createPropIndex({ ...options, world }),
});
