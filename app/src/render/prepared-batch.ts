import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { rememberBatchParts } from './batch-parts';
import type { PreparedBatch } from './tile-batches';
import { TileFlag, type TilePart } from './tile-binary';

const staged = new WeakMap<
  AbstractMesh,
  { mesh: Mesh; tile: string; material: StandardMaterial; defaultLights: number }
>();

export function preparedGroup(mesh: AbstractMesh) {
  return staged.get(mesh);
}

// Only validated plain, opaque city tints reach here. Like buildBatch, geometry
// is already in world space and has no transform parent. Record owners before binding.
export function bindPreparedBatch(
  scene: Scene,
  batch: PreparedBatch,
  part: TilePart,
  meshes: Mesh[],
  materials: StandardMaterial[],
  sources: readonly TilePart[] = [],
) {
  const mesh = new Mesh(`outdoor/batch/${batch.tile}/pending`, scene);
  meshes.push(mesh);
  const data = new VertexData();
  data.positions = batch.positions;
  data.normals = batch.normals;
  data.colors = batch.colors;
  data.indices = batch.indices;
  data.applyToMesh(mesh, false);
  mesh.metadata = { layer: 'okhtyrka', cityLayer: batch.layer };
  rememberBatchParts(
    mesh,
    batch.rows
      .flatMap(row => sources[row] ?? [])
      .map(source => ({
        material: source.material,
        indices: source.indices.length,
      })),
  );
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  const material = new StandardMaterial(`outdoor-batch/${part.material}/${batch.key}`, scene);
  materials.push(material);
  material.atomicMaterialsUpdate(() => {
    material.diffuseColor = Color3.White();
    material.specularColor = Color3.Black();
    material.emissiveColor = Color3.Black();
    material.ambientColor = Color3.Black();
    material.transparencyMode = Material.MATERIAL_OPAQUE;
    material.alphaCutOff = 0.4;
    material.backFaceCulling = !(part.flags & TileFlag.twoSided);
    material.twoSidedLighting = !material.backFaceCulling;
  });
  mesh.material = material;
  mesh.refreshBoundingInfo();
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
  staged.set(mesh, {
    mesh,
    tile: batch.tile,
    material,
    defaultLights: material.maxSimultaneousLights,
  });
}
