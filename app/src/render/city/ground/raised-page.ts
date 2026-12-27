import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Bump } from '../../../drive/speed-bumps';
import type { CrossingGrid } from '../../crossing-grid';
import { packPage } from '../page-pack';
import type { PageLook } from '../page-format';
import { ROAD_UV_M, WIDTH_STEPS } from './ribbons';

const LOOK: PageLook = {
  name: 'road_marking_raised',
  colour: [1, 1, 1, 1],
  rough: 0.85,
  metal: 0,
  glow: [0, 0, 0],
  image: null,
};

/** A small ground page. The road pass and the rear views already know how to
 * light it, including headlights, shadows, rain and winter cover. */
export function crossingPage(id: string, b: Bump, grid: CrossingGrid) {
  // A separate lip on each side keeps the top normals smooth and closes the
  // exposed face at the pavement. The vertical faces do not enter tyre contact.
  const row = grid.profile.length;
  const count = grid.positions.length / 3;
  const positions = new Float32Array((count + 4 * row) * 3);
  const local = new Float32Array((count + 4 * row) * 2);
  const indices = new Uint16Array(grid.indices.length + 12 * (row - 1));
  positions.set(grid.positions);
  local.set(grid.local);
  indices.set(grid.indices);
  let next = grid.indices.length;
  for (let side = 0; side < 2; side++)
    for (let i = 0; i < row; i++) {
      const from = side * grid.cells * row + (side ? row - 1 - i : i);
      const v = count + 2 * (side * row + i);
      for (let j = v; j <= v + 1; j++) {
        positions.set(grid.positions.subarray(3 * from, 3 * from + 3), 3 * j);
        local.set(grid.local.subarray(2 * from, 2 * from + 2), 2 * j);
      }
      positions[3 * v + 4] = positions[3 * v + 1]! - 0.23;
      if (i === row - 1) continue;
      indices.set([v, v + 2, v + 3, v, v + 3, v + 1], next);
      next += 6;
    }
  const normals = new Float32Array(positions.length);
  VertexData.ComputeNormals(positions, indices, normals);
  const uv = Float32Array.from(local, (v, i) => (i % 2 ? 1 - v / ROAD_UV_M : v / ROAD_UV_M));
  const ribbon = new Uint8Array(positions.length / 3).fill(Math.round(b.half * WIDTH_STEPS));
  const part = {
    material: 'road_marking',
    look: 0,
    node: id,
    positions,
    indices,
    normals,
    uv,
    ribbon,
    ambient: null,
  };
  const r = b.half + b.reach;
  return packPage(
    { parts: [part], looks: [LOOK] },
    { things: [], owners: [0] },
    { id, variant: 'near', bounds: [b.x - r, b.z - r, b.x + r, b.z + r] },
    () => NaN,
  );
}
