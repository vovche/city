// The fire ladders of the multi-storey buildings: two rails, rungs and the brackets that hold them
// off the wall. Drawn here, not in the map tiles, one small mesh each with a draw distance.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Ladder } from '../drive/climb';
import { ladderGeometry } from './fire-ladder-geometry';

const DRAW_DISTANCE_M = 250;

export function createFireLadders(
  scene: Scene,
  ladders: readonly Ladder[],
  groundAt: (x: number, z: number) => number,
): { dispose(): void } {
  const paint = new StandardMaterial('fire-ladder', scene);
  paint.diffuseColor = new Color3(0.45, 0.09, 0.05);
  paint.emissiveColor = new Color3(0.08, 0.015, 0.01);
  paint.specularColor = new Color3(0.2, 0.2, 0.2);
  paint.backFaceCulling = false;
  const meshes = ladders.map((ladder, i) => {
    const { positions, indices } = ladderGeometry(ladder, groundAt(ladder.x, ladder.z));
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    const mesh = new Mesh(`fire-ladder-${i}`, scene);
    data.applyToMesh(mesh);
    mesh.material = paint;
    mesh.isPickable = false;
    mesh.addLODLevel(DRAW_DISTANCE_M, null);
    mesh.freezeWorldMatrix();
    return mesh;
  });
  return {
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      paint.dispose();
    },
  };
}
