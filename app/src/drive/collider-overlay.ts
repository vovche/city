// `?debug=colliders`: draw every drive.json building box as a wireframe so a missing, extra or
// misplaced collider is visible against the rendered walls. Debug only; disposed with the scene.
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { parseBuildingParts } from './drive-parts';

/** [x0,z0, x1,z1, x2,z2, x3,z3, baseY, topY] in world metres. */
type BuildingRow = readonly number[];

interface DriveFile {
  buildings?: BuildingRow[];
  buildingParts?: number[][];
}

const COLOUR = new Color3(1, 0.28, 0.12);
const ALPHA = 0.85;

/** Bottom/top polygon edges plus verticals for one convex prism. */
function prismLines(corners: readonly number[], base: number, top: number): Vector3[][] {
  const lines: Vector3[][] = [];
  const count = corners.length / 2;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const x0 = corners[2 * i]!;
    const z0 = corners[2 * i + 1]!;
    const x1 = corners[2 * j]!;
    const z1 = corners[2 * j + 1]!;
    lines.push([new Vector3(x0, base, z0), new Vector3(x1, base, z1)]);
    lines.push([new Vector3(x0, top, z0), new Vector3(x1, top, z1)]);
    lines.push([new Vector3(x0, base, z0), new Vector3(x0, top, z0)]);
  }
  return lines;
}

/** Bottom/top rectangle edges plus four verticals for one oriented box. */
function boxLines(row: BuildingRow): Vector3[][] {
  const corners = [row[0]!, row[1]!, row[2]!, row[3]!, row[4]!, row[5]!, row[6]!, row[7]!];
  return prismLines(corners, row[8]!, row[9]!);
}

export function isBuildingRow(row: unknown): row is BuildingRow {
  if (!Array.isArray(row) || row.length < 10) return false;
  return row.every(value => typeof value === 'number' && Number.isFinite(value));
}

/** Fetches drive.json and adds one lines mesh for all building boxes; resolves to a disposer. */
export async function createColliderOverlay(
  scene: Scene,
  url: string,
): Promise<{ dispose(): void; boxes: number }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const file = (await response.json()) as DriveFile;
  const rows = file.buildings ?? [];
  const parts = parseBuildingParts(file.buildingParts);
  const lines: Vector3[][] = [];
  let boxes = 0;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!isBuildingRow(row)) continue;
    const buildingParts = parts.get(index);
    if (buildingParts && buildingParts.length > 0) {
      for (const quad of buildingParts) {
        for (const segment of prismLines(quad.corners, row[8]!, row[9]!)) lines.push(segment);
      }
    } else {
      for (const segment of boxLines(row)) lines.push(segment);
    }
    boxes++;
  }
  const mesh = MeshBuilder.CreateLineSystem('debug/colliders', { lines }, scene) as LinesMesh;
  mesh.isPickable = false;
  mesh.color = COLOUR;
  mesh.alpha = ALPHA;
  mesh.renderingGroupId = 1;
  const dispose = (): void => mesh.dispose(false, true);
  scene.onDisposeObservable.addOnce(dispose);
  return { dispose, boxes };
}
