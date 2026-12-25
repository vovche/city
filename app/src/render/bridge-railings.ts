// Forged iron railings of the bridges, drawn from drive.json `railings` instead of the map tiles:
// thousands of thin bars would not fit the tile budget. Colliders are in drive.json `buildings`.
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { railingGeometry, type Point } from './bridge-railing-geometry';

const DRAW_DISTANCE_M = 350;

export interface BridgeRailings {
  /** Takes out the piece of iron whose middle is nearest (x, z); its ends, or null. */
  cut(x: number, z: number): { from: Point; to: Point } | null;
  mend(x: number, z: number): void;
  /** For debris. */
  readonly iron: StandardMaterial;
  dispose(): void;
}

/** A collider of the railing is this near to the middle of its piece of iron, m. */
const PIECE_M = 0.6;

export function createBridgeRailings(scene: Scene, runs: number[][]): BridgeRailings {
  const iron = new StandardMaterial('bridge-railing', scene);
  iron.diffuseColor = new Color3(0.07, 0.08, 0.09);
  iron.specularColor = new Color3(0.25, 0.25, 0.27);
  iron.specularPower = 48;
  iron.backFaceCulling = false;
  iron.sideOrientation = Constants.MATERIAL_CounterClockWiseSideOrientation;
  /** Numbers of the pieces (from one point of a run to the next) that are broken out. */
  const gone = runs.map(() => new Set<number>());

  const build = (i: number): Mesh => {
    const run = runs[i]!;
    const positions: number[] = [];
    const indices: number[] = [];
    let start = 0;
    for (let piece = 0; piece * 3 < run.length - 3; piece++) {
      const last = piece * 3 + 6 >= run.length;
      if (!gone[i]!.has(piece) && !last) continue;
      const end = gone[i]!.has(piece) ? piece : piece + 1;
      if (end > start) {
        const part = railingGeometry(run.slice(start * 3, end * 3 + 3));
        const base = positions.length / 3;
        for (const value of part.positions) positions.push(value);
        for (const index of part.indices) indices.push(base + index);
      }
      start = piece + 1;
    }
    const mesh = new Mesh(`bridge-railing-${i}`, scene);
    if (!positions.length) return mesh;
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = iron;
    mesh.isPickable = false;
    mesh.addLODLevel(DRAW_DISTANCE_M, null);
    mesh.freezeWorldMatrix();
    return mesh;
  };
  const meshes = runs.map((_, i) => build(i));

  const rebuild = (i: number): void => {
    meshes[i]!.dispose();
    meshes[i] = build(i);
  };
  const pieceAt = (x: number, z: number): { run: number; piece: number } | null => {
    for (let run = 0; run < runs.length; run++) {
      const row = runs[run]!;
      for (let k = 0; k + 5 < row.length; k += 3) {
        const far = Math.hypot(
          (row[k]! + row[k + 3]!) / 2 - x,
          (row[k + 2]! + row[k + 5]!) / 2 - z,
        );
        if (far < PIECE_M) return { run, piece: k / 3 };
      }
    }
    return null;
  };

  return {
    iron,
    cut(x, z) {
      const at = pieceAt(x, z);
      if (!at || gone[at.run]!.has(at.piece)) return null;
      gone[at.run]!.add(at.piece);
      rebuild(at.run);
      const row = runs[at.run]!;
      const k = at.piece * 3;
      return {
        from: [row[k]!, row[k + 1]!, row[k + 2]!],
        to: [row[k + 3]!, row[k + 4]!, row[k + 5]!],
      };
    },
    mend(x, z) {
      const at = pieceAt(x, z);
      if (at && gone[at.run]!.delete(at.piece)) rebuild(at.run);
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      iron.dispose();
    },
  };
}
