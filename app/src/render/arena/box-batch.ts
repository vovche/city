// Boxes of many colours in one mesh: one draw call for a whole thing.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

/** Corners of the six faces, each with its own normal. */
const FACES = [
  [[0, 1, 0], [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[0, -1, 0], [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[0, 0, 1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[0, 0, -1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  [[1, 0, 0], [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, 0, 0], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
] as const; // prettier-ignore

export interface BoxBatch {
  /** A box by its middle and its sizes, m; `yaw` turns it about y, `roll` about its own z. */
  add(
    at: readonly [number, number, number],
    size: readonly [number, number, number],
    color: number,
    yaw?: number,
    roll?: number,
  ): void;
  /** A bar between two points. */
  bar(a: readonly number[], b: readonly number[], thickM: number, color: number): void;
  build(name: string, scene: Scene): Mesh;
}

export function createBoxBatch(): BoxBatch {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const batch: BoxBatch = {
    add([x, y, z], [w, h, d], color, yaw = 0, roll = 0) {
      const [sy, cy, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(roll), Math.cos(roll)];
      const turned = (px: number, py: number, pz: number): [number, number, number] => {
        const rx = px * cr - py * sr;
        return [rx * cy + pz * sy, px * sr + py * cr, -rx * sy + pz * cy];
      };
      for (const [normal, ...corners] of FACES) {
        const first = positions.length / 3;
        const face = turned(normal[0], normal[1], normal[2]);
        for (const [cx, cyy, cz] of corners) {
          const at = turned((cx * w) / 2, (cyy * h) / 2, (cz * d) / 2);
          positions.push(x + at[0], y + at[1], z + at[2]);

          normals.push(...face);
          colors.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, 1);
        }
        indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
      }
    },
    bar(a, b, thickM, color) {
      const [dx, dy, dz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
      const flat = Math.hypot(dx, dz);
      batch.add(
        [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2],
        [Math.hypot(flat, dy), thickM, thickM],
        color,
        flat > 1e-6 ? Math.atan2(-dz, dx) : 0,
        Math.atan2(dy, flat),
      );
    },
    build(name, scene) {
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      Object.assign(data, { positions, normals, colors, indices });
      data.applyToMesh(mesh);
      mesh.isPickable = false;
      return mesh;
    },
  };
  return batch;
}
