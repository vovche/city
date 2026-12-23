import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Scene } from '@babylonjs/core/scene';

/** Muted ochre enamel (#C49A2E), linear. */
export const GAS_ENAMEL = new Color3(0.552, 0.323, 0.027);
const WALL_Z_M = 4;
// Front facade boxes [x0, x1, y0, y1, depth], placed as on the original atlas: a run above all
// openings between the corner pilasters, a feed left of the door and its meter.
const BOXES = [
  [-4.46, 4.46, 2.935, 2.985, 0.055],
  [-3.395, -3.345, 1.63, 2.935, 0.055],
  [-3.56, -3.18, 1.25, 1.63, 0.13],
] as const;

/** Lightmap UV at the centre of the largest front wall triangle, so the pipe follows the bake. */
function wallBake(wall: Mesh) {
  const p = wall.getVerticesData('position')!;
  const uv = wall.getVerticesData('uv2')!;
  const indices = wall.getIndices()!;
  let best: [number, number] | null = null;
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    if ([a, b, c].some(v => Math.abs(p[v * 3 + 2]! - WALL_Z_M) > 0.001)) continue;
    const size = Math.abs(
      (p[b * 3]! - p[a * 3]!) * (p[c * 3 + 1]! - p[a * 3 + 1]!) -
        (p[c * 3]! - p[a * 3]!) * (p[b * 3 + 1]! - p[a * 3 + 1]!),
    );
    if (size <= area) continue;
    area = size;
    best = [(uv[a * 2]! + uv[b * 2]! + uv[c * 2]!) / 3, 0];
    best[1] = (uv[a * 2 + 1]! + uv[b * 2 + 1]! + uv[c * 2 + 1]!) / 3;
  }
  return best;
}

/** Null when the wall has no front face at the expected plane. */
export function gasPipe(scene: Scene, name: string, wall: Mesh) {
  const bake = wallBake(wall);
  if (!bake) return null;
  const [first, ...rest] = BOXES.map(([x0, x1, y0, y1, depth]) => {
    const data = CreateBoxVertexData({ width: x1 - x0, height: y1 - y0, depth });
    data.transform(Matrix.Translation((x0 + x1) / 2, (y0 + y1) / 2, WALL_Z_M + depth / 2));
    data.uvs2 = Array.from({ length: data.uvs!.length }, (_, i) => bake[i % 2]!);
    return data;
  });
  const mesh = new Mesh(name, scene);
  first!.merge(rest).applyToMesh(mesh);
  return mesh;
}
