// Forged iron railings of the bridges, drawn from drive.json `railings` instead of the map tiles:
// thousands of thin bars would not fit the tile budget. Colliders are in drive.json `buildings`.
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { railingGeometry } from './bridge-railing-geometry';

const DRAW_DISTANCE_M = 350;

export function createBridgeRailings(scene: Scene, runs: number[][]): { dispose(): void } {
  const iron = new StandardMaterial('bridge-railing', scene);
  iron.diffuseColor = new Color3(0.07, 0.08, 0.09);
  iron.specularColor = new Color3(0.25, 0.25, 0.27);
  iron.specularPower = 48;
  iron.backFaceCulling = false;
  iron.sideOrientation = Constants.MATERIAL_CounterClockWiseSideOrientation;
  const meshes = runs.map((run, i) => {
    const { positions, indices } = railingGeometry(run);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    const mesh = new Mesh(`bridge-railing-${i}`, scene);
    data.applyToMesh(mesh);
    mesh.material = iron;
    mesh.isPickable = false;
    mesh.addLODLevel(DRAW_DISTANCE_M, null);
    mesh.freezeWorldMatrix();
    return mesh;
  });
  return {
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      iron.dispose();
    },
  };
}
