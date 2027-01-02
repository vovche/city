// What stands round the ice: the benches and the cabins of the teams, the penalty boxes, the low
// stands by the boards, the masts with their lamps and the snow swept over the boards.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { RINK } from '../../game/hockey';
import type { Box } from '../stadium-boxes';
import type { StadiumBuild } from '../stadium-build';
import { BENCH, CABIN, ICE_Y, PENALTY, rinkEdge, sideOf, TERRACE, terraceTop } from './rink-shape';

const STEEL = 0x233750;
const SNOW = 0xf1f6fa;
const KITS = [0x1f5fb8, 0xc92a35] as const;
const MAST = { x: 21, z: RINK.halfZ + 3.3, high: 11 } as const;

/** Where a team changes: walls round a dark inside, a doorway to the bench, snow on the roof. */
function cabin(box: Box, x: number, side: number, color: number): void {
  const { z, halfX, halfZ, high } = CABIN;
  const wall = 0.08;
  const y = ICE_Y + high / 2;
  box(x, ICE_Y - 0.1, z, 2 * halfX, 0.2, 2 * halfZ, 0x23272e);
  box(x + side * halfX, y, z, wall, high, 2 * halfZ, color);
  for (const j of [-1, 1]) {
    box(x, y, z + j * halfZ, 2 * halfX, high, wall, color);
    box(x, y, z + j * (halfZ - wall), 2 * halfX - wall, high, 0.02, 0x0d1116);
    box(x - side * halfX, y, z + j * (halfZ - 0.3), wall, high, 0.6, color);
  }
  box(x + side * (halfX - wall), y, z, 0.02, high, 2 * halfZ - wall, 0x0d1116);
  box(x - side * halfX, ICE_Y + high - 0.2, z, wall, 0.4, 2 * halfZ, 0xf2f5f7);
  box(x, ICE_Y + high, z, 2 * halfX + 0.3, 0.1, 2 * halfZ + 0.3, STEEL);
  box(x, ICE_Y + high + 0.13, z, 2 * halfX + 0.2, 0.18, 2 * halfZ + 0.2, SNOW);
}

export function benches(box: Box): void {
  const floor = (x: number, z: number, half: number, deep: number): void =>
    box(x, ICE_Y - 0.1, z, 2 * half, 0.2, deep, 0x39424c);
  for (const team of [0, 1]) {
    const x = sideOf(team) * BENCH.x;
    const color = KITS[team]!;
    floor(x, BENCH.z + 0.2, BENCH.half, 2.1);
    box(x, ICE_Y + 0.44, BENCH.z + 0.22, 2 * BENCH.half - 0.2, 0.08, 0.42, 0xc9a36a);
    box(x, ICE_Y + 0.2, BENCH.z + 0.22, 2 * BENCH.half - 0.5, 0.4, 0.08, STEEL);
    box(x, ICE_Y + 0.55, BENCH.z + 1.2, 2 * BENCH.half, 1.3, 0.08, color);
    // Open to the cabin of the team.
    box(x - sideOf(team) * BENCH.half, ICE_Y + 0.55, BENCH.z + 0.2, 0.08, 1.3, 2, color);
    cabin(box, sideOf(team) * CABIN.x, sideOf(team), color);
    const inside = sideOf(team) * PENALTY.x;
    floor(inside, PENALTY.z - 0.1, PENALTY.half, 1.9);
    box(inside, ICE_Y + 0.44, PENALTY.z - 0.22, 2 * PENALTY.half - 0.3, 0.08, 0.42, 0xc9a36a);
    box(inside, ICE_Y + 0.6, PENALTY.z - 1, 2 * PENALTY.half, 1.4, 0.06, color);
    for (const j of [-1, 1])
      box(inside + j * PENALTY.half, ICE_Y + 0.6, PENALTY.z - 0.1, 0.06, 1.4, 1.8, 0xd6dde2);
  }
  // The table of the scorers between the penalty boxes.
  floor(0, PENALTY.z - 0.1, PENALTY.x - PENALTY.half, 1.9);
  box(0, ICE_Y + 0.75, PENALTY.z + 0.3, 3.6, 0.06, 0.6, 0xc9a36a);
  box(0, ICE_Y + 0.38, PENALTY.z + 0.55, 3.6, 0.7, 0.05, STEEL);
}

export function terraces(box: Box, height: StadiumBuild['height']): void {
  const { from, half, rows, step } = TERRACE;
  for (const side of [-1, 1])
    for (let r = 0; r < rows; r++) {
      const z = side * (from + r * step);
      const top = terraceTop(r);
      box(0, top / 2 - 0.2, z, 2 * half, top + 0.4, step, r % 2 ? 0x8f9aa3 : 0x9aa5ad);
      box(0, top + 0.39, z + side * 0.1, 2 * half - 0.5, 0.07, 0.36, r % 2 ? 0x1f5fb8 : 0xf1b833);
      box(0, top + 0.18, z + side * 0.1, 2 * half - 0.6, 0.36, 0.06, STEEL);
      if (r < rows - 1) continue;
      for (let k = -5; k <= 5; k++)
        box((k * half) / 5, top + 0.55, z + side * step * 0.48, 0.06, 1.1, 0.06, STEEL);
      box(0, top + 1.08, z + side * step * 0.48, 2 * half, 0.06, 0.06, STEEL);
      box(0, top + 0.6, z + side * step * 0.48, 2 * half, 0.05, 0.05, STEEL);
    }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [x, z] = [sx * MAST.x, sz * MAST.z];
      const low = height(x, z) - 0.2;
      box(x, low + MAST.high / 2, z, 0.22, MAST.high, 0.22, STEEL);
      box(x, low + 0.35, z, 0.9, 0.7, 0.9, 0x8b959d);
      box(x, low + MAST.high, z, 3.2, 0.14, 0.2, STEEL);
      box(x, low + MAST.high + 0.75, z, 3.2, 0.14, 0.2, STEEL);
    }
}

/** What glows by itself in the dark: the lamps of the masts and the strings of bulbs over the ice. */
export function lamps(box: Box, height: StadiumBuild['height']): void {
  const top = (sx: number, sz: number): number => height(sx * MAST.x, sz * MAST.z) + MAST.high;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (const row of [0, 1])
        for (let k = -2; k <= 2; k++)
          box(sx * MAST.x + k * 0.62, top(sx, sz) - 0.02 + row * 0.75, sz * (MAST.z - 0.16), 0.5, 0.42, 0.14, 0xfff6dc); // prettier-ignore
  const bulbs = [0xffd27a, 0xff8c6b, 0x8fd0ff, 0xffe9a8];
  const string = (x0: number, z0: number, y0: number, x1: number, z1: number, y1: number): void => {
    const count = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.9);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const sag = 4 * t * (1 - t) * 2.1;
      const y = y0 + (y1 - y0) * t - sag - 0.6;
      box(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.11, 0.14, 0.11, bulbs[i % bulbs.length]!);
    }
  };
  for (const sx of [-1, 1])
    string(sx * MAST.x, -MAST.z, top(sx, -1), sx * MAST.x, MAST.z, top(sx, 1));
  for (const sz of [-1, 1])
    string(-MAST.x, sz * MAST.z, top(-1, sz), MAST.x, sz * MAST.z, top(1, sz));
}

/** Snow that was swept off the ice, thrown over the boards at both ends. */
export function createHeaps(scene: Scene, parent: Mesh, height: StadiumBuild['height']): Mesh {
  const edge = rinkEdge(0.25).filter(({ x }) => Math.abs(x) > RINK.halfX - RINK.corner - 2);
  const across = [0, 0.5, 1.1, 1.8, 2.6];
  const shape = [0.35, 0.8, 1, 0.55, 0];
  const positions: number[] = [];
  const indices: number[] = [];
  for (const side of [-1, 1]) {
    const points = edge.filter(({ x }) => x * side > 0);
    points.sort((a, b) => a.z - b.z);
    const base = positions.length / 3;
    points.forEach(({ x, z, nx, nz }, i) => {
      const tall = 0.5 + 0.28 * Math.sin(i * 1.7 + side) + 0.14 * Math.sin(i * 4.1);
      across.forEach((out, k) => {
        const [px, pz] = [x + nx * out, z + nz * out];
        const edgeOn = i === 0 || i === points.length - 1 ? 0 : 1;
        positions.push(px, height(px, pz) - 0.06 + shape[k]! * tall * edgeOn, pz);
      });
      if (!i) return;
      for (let k = 0; k + 1 < across.length; k++) {
        const a = base + (i - 1) * across.length + k;
        const b = a + across.length;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    });
  }
  const mesh = new Mesh('rink/snow', scene);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  for (let i = 1; i < normals.length; i += 3)
    if (normals[i]! < 0) for (const k of [-1, 0, 1]) normals[i + k]! *= -1;
  Object.assign(new VertexData(), { positions, indices, normals }).applyToMesh(mesh);
  const material = new StandardMaterial('rink/snow', scene);
  material.diffuseColor = Color3.FromInts((SNOW >> 16) & 255, (SNOW >> 8) & 255, SNOW & 255);
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.parent = parent;
  mesh.isPickable = false;
  return mesh;
}
