// The frame of the ice: the boards, the glass over them, the doors and the nets.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { RINK } from '../../game/hockey';
import { boxBatch, type Box } from '../stadium-boxes';
import {
  BENCH,
  betweenDoors,
  BOARD_HALF,
  BOARD_M,
  DOOR,
  ICE_Y,
  rinkEdge,
  type EdgePoint,
} from './rink-shape';

const WHITE = 0xf2f5f7;
/** Down to the lowest place of the pitch, m. */
const SKIRT_M = 0.45;
const GLASS = { side: 0.95, end: 1.75 } as const;

/** Calls for every stretch of the edge: its middle, its length and how it lies. Doors are left out. */
function along(
  points: readonly EdgePoint[],
  each: (x: number, z: number, long: number, angle: number, end: boolean) => void,
): void {
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const z = (a.z + b.z) / 2;
    const angle = Math.atan2(b.z - a.z, b.x - a.x);
    if (a.nx === 0 || Math.abs(b.z - a.z) < 1e-6) {
      const [from, to] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
      for (const [x0, x1] of betweenDoors(z, from, to))
        each((x0 + x1) / 2, z, x1 - x0, angle, false);
      return;
    }
    const x = (a.x + b.x) / 2;
    each(x, z, Math.hypot(b.x - a.x, b.z - a.z), angle, Math.abs(x) > RINK.halfX - RINK.corner + 1);
  });
}

export function boards(box: Box): void {
  along(rinkEdge(BOARD_HALF), (x, z, long, angle) => {
    const wall = (from: number, to: number, thick: number, color: number): void =>
      box(x, ICE_Y + (from + to) / 2, z, long + 0.02, to - from, thick, color, angle);
    wall(-SKIRT_M, 0.2, 0.15, 0xf0c02c);
    wall(0.2, BOARD_M - 0.06, 0.11, WHITE);
    wall(BOARD_M - 0.06, BOARD_M, 0.17, 0x1f54b4);
  });
  // Posts that hold the glass.
  rinkEdge(BOARD_HALF).forEach(({ x, z }, i) => {
    const end = Math.abs(x) > RINK.halfX - RINK.corner + 1;
    if (i % 2 && end) return;
    const high = end ? GLASS.end : GLASS.side;
    if (!end && z > 0 && Math.abs(x) < BENCH.x + BENCH.half + 0.3) return;
    box(x, ICE_Y + BOARD_M + high / 2, z, 0.05, high, 0.05, 0xb9c3cb);
  });
}

/** The glass has no thickness: one clear sheet, lower along the sides and open before the benches. */
export function createGlass(scene: Scene, parent: Mesh): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  along(rinkEdge(BOARD_HALF), (x, z, long, angle, end) => {
    if (!end && z > 0 && Math.abs(x) < BENCH.x + BENCH.half) return;
    const [dx, dz] = [(Math.cos(angle) * long) / 2, (Math.sin(angle) * long) / 2];
    const low = ICE_Y + BOARD_M;
    const high = low + (end ? GLASS.end : GLASS.side);
    const at = positions.length / 3;
    positions.push(x - dx, low, z - dz, x + dx, low, z + dz, x + dx, high, z + dz, x - dx, high, z - dz); // prettier-ignore
    indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  });
  const mesh = new Mesh('rink/glass', scene);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  Object.assign(new VertexData(), { positions, indices, normals }).applyToMesh(mesh);
  const material = new StandardMaterial('rink/glass', scene);
  material.diffuseColor = new Color3(0.75, 0.88, 0.95);
  material.specularColor = new Color3(0.5, 0.5, 0.5);
  material.alpha = 0.13;
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.parent = parent;
  mesh.isPickable = false;
  return mesh;
}

/** Four doors that slide aside along the boards; `open` of each is 0 … 1. */
export function createDoors(scene: Scene, parent: Mesh) {
  const doors = [1, -1].flatMap(side =>
    [-1, 1].map(end => {
      const { box, finish } = boxBatch();
      const wide = 2 * DOOR.half;
      box(0, 0.1 - SKIRT_M / 2, 0, wide, 0.2 + SKIRT_M, 0.15, 0xf0c02c);
      box(0, 0.2 + (BOARD_M - 0.26) / 2, 0, wide, BOARD_M - 0.26, 0.1, WHITE);
      box(0, BOARD_M - 0.03, 0, wide, 0.06, 0.17, 0x1f54b4);
      const mesh = finish('rink/door', scene, true);
      mesh.parent = parent;
      const x = end * (side > 0 ? DOOR.bench : DOOR.penalty);
      const z = side * (RINK.halfZ + BOARD_HALF);
      return { mesh, x, z, side, end, open: 0 };
    }),
  );
  return {
    /** `near`: whether somebody is at the door in this place. */
    step(dt: number, near: (x: number, z: number) => boolean): void {
      for (const door of doors) {
        const wanted = near(door.x, door.z) ? 1 : 0;
        door.open += (wanted - door.open) * (1 - Math.exp(-dt / 0.12));
        // First outwards past the boards, then along them.
        const out = Math.min(1, door.open * 4) * 0.16;
        door.mesh.position.set(
          door.x - door.end * door.open * 2 * DOOR.half,
          ICE_Y,
          door.z + door.side * out,
        );
      }
    },
    material: (): StandardMaterial[] => doors.map(({ mesh }) => mesh.material as StandardMaterial),
    dispose: () => doors.forEach(({ mesh }) => mesh.dispose(false, true)),
  };
}

export function nets(box: Box): void {
  const { goalX, mouth, crossbar, deep } = RINK;
  const red = 0xd3202f;
  const cord = 0xe9eef2;
  for (const side of [-1, 1]) {
    const x = side * goalX;
    const back = x + side * deep;
    for (const j of [-1, 1]) {
      box(x, ICE_Y + crossbar / 2, j * mouth, 0.06, crossbar, 0.06, red);
      box((x + back) / 2, ICE_Y + 0.04, j * mouth, deep, 0.05, 0.05, red);
      for (let k = 0; k <= 7; k++) {
        const high = (crossbar * k) / 7;
        // The roof is shorter than the foot, as the net leans in.
        const long = deep * (1 - 0.45 * (k / 7) ** 2);
        box(x + (side * long) / 2, ICE_Y + high, j * mouth, long, 0.012, 0.012, cord);
      }
      for (let k = 1; k <= 5; k++) {
        const high = crossbar * (k > 3 ? 0.72 : 1);
        box(x + (side * deep * k) / 6, ICE_Y + high / 2, j * mouth, 0.012, high, 0.012, cord);
      }
    }
    box(x, ICE_Y + crossbar, 0, 0.06, 0.06, 2 * mouth + 0.06, red);
    box(back, ICE_Y + 0.04, 0, 0.05, 0.05, 2 * mouth, red);
    for (let k = 0; k <= 7; k++) {
      const high = (crossbar * k) / 7;
      const long = deep * (1 - 0.45 * (k / 7) ** 2);
      box(x + side * long, ICE_Y + high, 0, 0.012, 0.012, 2 * mouth, cord);
    }
    for (let k = -8; k <= 8; k++) {
      const z = (mouth * k) / 8;
      box(back - side * 0.06, ICE_Y + crossbar * 0.36, z, 0.012, crossbar * 0.72, 0.012, cord);
      box(x + side * 0.28, ICE_Y + crossbar, z, 0.56, 0.012, 0.012, cord);
      box(back - side * 0.24, ICE_Y + crossbar * 0.86, z, 0.34, 0.012, 0.012, cord);
    }
  }
}
