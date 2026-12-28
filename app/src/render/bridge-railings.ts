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
// Prepare before reaching the LOD threshold. This also covers the overhang of the bars.
const PRELOAD_M = 16;
const APPROACH_M = DRAW_DISTANCE_M + PRELOAD_M;

function runBounds(run: number[], id: number) {
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i + 2 < run.length; i += 3) {
    minX = Math.min(minX, run[i]!);
    minZ = Math.min(minZ, run[i + 2]!);
    maxX = Math.max(maxX, run[i]!);
    maxZ = Math.max(maxZ, run[i + 2]!);
  }
  return { id, minX, minZ, maxX, maxZ };
}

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

function remainingGeometry(run: number[], cuts: ReadonlySet<number>) {
  if (!cuts.size) return railingGeometry(run);
  const out = { positions: [] as number[], indices: [] as number[] };
  const last = Math.floor(run.length / 3) - 1;
  let start = 0;
  for (let point = 0; point <= last; point++) {
    if (point !== last && !cuts.has(point)) continue;
    if (point > start) railingGeometry(run.slice(start * 3, point * 3 + 3), out);
    start = point + 1;
  }
  return out;
}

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
    const { positions, indices } = remainingGeometry(runs[i]!, gone[i]!);
    const mesh = new Mesh(`bridge-railing-${i}`, scene);
    if (!positions.length) return mesh;
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals = new Array<number>(positions.length);
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = iron;
    mesh.isPickable = false;
    mesh.addLODLevel(DRAW_DISTANCE_M, null);
    mesh.freezeWorldMatrix();
    return mesh;
  };

  // Build once, just before a camera can see the railing. The centre of any
  // remaining pieces after a cut is still inside the padded run bounds.
  const meshes = new Array<Mesh | undefined>(runs.length);
  const pending = runs.map(runBounds);
  const before = scene.onBeforeActiveMeshesEvaluationObservable;
  const observer = before.add(() => {
    const camera = scene.activeCamera;
    if (!camera) return;
    const eye = camera.globalPosition;
    // Babylon uses minZ instead of distance to the eye in orthographic mode.
    const all = camera.mode === Constants.ORTHOGRAPHIC_CAMERA || !!scene.customLODSelector;
    let keep = 0;
    for (const run of pending) {
      const dx = Math.max(run.minX - eye.x, 0, eye.x - run.maxX);
      const dz = Math.max(run.minZ - eye.z, 0, eye.z - run.maxZ);
      if (all || dx * dx + dz * dz <= APPROACH_M * APPROACH_M) meshes[run.id] = build(run.id);
      else pending[keep++] = run;
    }
    pending.length = keep;
    if (!keep) before.remove(observer);
  });

  const rebuild = (i: number): void => {
    const old = meshes[i];
    if (!old) return; // A pending run will read the current breaks at its first build.
    old.dispose();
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
      before.remove(observer);
      for (const mesh of meshes) mesh?.dispose();
      iron.dispose();
    },
  };
}
