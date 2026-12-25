// The doors that move: the staff door of the processing room and the barred door of each cell.
import type { Material } from '@babylonjs/core/Materials/material';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Region } from '../cathedral/atlas';
import { createPen, type Pen } from './draw';
import { BARS_V, CELL_DOOR, CELL_WIDTH_M, CELLS, MINE, type DoorId } from './plan';
import { bars, PAINT } from './shell';

const OPEN_RAD = 1.7;
const PER_S = 1.2;

export interface Doors {
  meshes: Mesh[];
  /** Opens or shuts over a moment; `cell` is the player's. */
  set(id: DoorId, open: boolean): void;
  step(dt: number): void;
  dispose(): void;
}

export function createDoors(
  scene: Scene,
  root: TransformNode,
  white: Region,
  material: Material,
): Doors {
  const meshes: Mesh[] = [];
  const hinges: TransformNode[] = [];
  const goals = { staff: 0, cell: 0 };
  const now = { staff: 0, cell: 0 };
  const leaf = (id: DoorId | 'shut', u: number, v: number, draw: (pen: Pen) => void): void => {
    const pen = createPen(white);
    draw(pen);
    const mesh = pen.builder.toMesh(`police-door-${meshes.length}`, scene);
    mesh.material = material;
    mesh.isPickable = false;
    const hinge = new TransformNode(`police-hinge-${id}`, scene);
    hinge.parent = root;
    hinge.position.set(u, 0, -v);
    mesh.parent = hinge;
    meshes.push(mesh);
    if (id !== 'shut') hinges.push(hinge);
  };
  const width = CELL_DOOR.to - CELL_DOOR.from;
  for (let i = 0; i < CELLS; i++)
    leaf(i === MINE ? 'cell' : 'shut', i * CELL_WIDTH_M + CELL_DOOR.from, BARS_V, pen => {
      bars(pen, 0, width, 0);
      pen.box(width - 0.18, width - 0.06, 1, 1.2, -0.04, 0.04, PAINT.dark);
    });
  leaf('staff', 14, 3.4, pen => {
    pen.box(-0.04, 0.04, 0, 2.2, 0, 1.2, PAINT.wood);
    pen.box(-0.06, 0.06, 1, 1.08, 0.95, 1.1, PAINT.steel);
  });
  return {
    meshes,
    set(id, open) {
      goals[id] = open ? 1 : 0;
    },
    step(dt) {
      for (const hinge of hinges) {
        const id = hinge.name.endsWith('cell') ? 'cell' : 'staff';
        const by = goals[id] - now[id];
        now[id] += Math.sign(by) * Math.min(Math.abs(by), dt * PER_S);
        hinge.rotation.y = -now[id] * OPEN_RAD;
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const hinge of hinges) hinge.dispose();
    },
  };
}
