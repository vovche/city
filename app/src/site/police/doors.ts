// The doors that move: the staff door of the processing room and the barred door of each cell, with
// a lamp and a bolt that tell whether it is locked.
import type { Material } from '@babylonjs/core/Materials/material';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Region } from '../cathedral/atlas';
import { approach, DOOR_PER_S, isLocked, lockedDoor, stepCellDoor } from './door-state';
import { createPen, type Pen } from './draw';
import { BARS_V, CELL_DOOR, CELL_WIDTH_M, CELLS, MINE, type DoorId } from './plan';
import { BAR_TOP_M, bars, PAINT } from './shell';

const OPEN_RAD = 1.7;
/** How far the bolt is drawn back into the door, m. */
const BOLT_TRAVEL_M = 0.14;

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
  const nodes: TransformNode[] = [];
  const goals = { staff: false, cell: false };
  let staff = 0;
  let cell = lockedDoor();
  const part = (u: number, v: number, draw: (pen: Pen) => void, parent = root): TransformNode => {
    const pen = createPen(white);
    draw(pen);
    const mesh = pen.builder.toMesh(`police-door-${meshes.length}`, scene);
    mesh.material = material;
    mesh.isPickable = false;
    const node = new TransformNode(`police-hinge-${meshes.length}`, scene);
    node.parent = parent;
    node.position.set(u, 0, -v);
    mesh.parent = node;
    meshes.push(mesh);
    nodes.push(node);
    return node;
  };
  const width = CELL_DOOR.to - CELL_DOOR.from;
  /** A barred leaf in a yellow frame, so that the door stands out from the fixed bars. */
  const barred = (pen: Pen): void => {
    bars(pen, 0, width, 0);
    for (const u of [0, width - 0.08])
      pen.box(u, u + 0.08, 0, BAR_TOP_M, -0.05, 0.05, PAINT.doorFrame);
    for (const y of [0, BAR_TOP_M - 0.09])
      pen.box(0, width, y, y + 0.09, -0.05, 0.05, PAINT.doorFrame);
    pen.box(width - 0.26, width - 0.04, 0.95, 1.25, -0.07, 0.07, PAINT.dark);
  };
  let leaf: TransformNode | null = null;
  for (let i = 0; i < CELLS; i++) {
    const made = part(i * CELL_WIDTH_M + CELL_DOOR.from, BARS_V, barred);
    if (i === MINE) leaf = made;
  }
  const hinge = leaf!;
  const bolt = part(
    0,
    0,
    pen => pen.box(width - 0.12, width + 0.1, 1.06, 1.14, -0.09, 0.09, PAINT.steel),
    hinge,
  );
  // Red over every locked door; the player's own turns green.
  let lamps: TransformNode[] = [];
  for (let i = 0; i < CELLS; i++) {
    const middle = i * CELL_WIDTH_M + CELL_DOOR.from + width / 2;
    const lamp = (paint: typeof PAINT.lockRed | typeof PAINT.lockGreen): TransformNode =>
      part(middle, BARS_V, pen => pen.box(-0.18, 0.18, 2.36, 2.54, -0.11, 0.11, paint));
    const red = lamp(PAINT.lockRed);
    if (i === MINE) lamps = [red, lamp(PAINT.lockGreen)];
  }
  const [red, green] = lamps as [TransformNode, TransformNode];
  green.setEnabled(false);
  const staffHinge = part(14, 3.4, pen => {
    pen.box(-0.04, 0.04, 0, 2.2, 0, 1.2, PAINT.wood);
    pen.box(-0.06, 0.06, 1, 1.08, 0.95, 1.1, PAINT.steel);
  });
  return {
    meshes,
    set(id, open) {
      goals[id] = open;
    },
    step(dt) {
      staff = approach(staff, goals.staff ? 1 : 0, dt * DOOR_PER_S);
      cell = stepCellDoor(cell, goals.cell, dt);
      staffHinge.rotation.y = -staff * OPEN_RAD;
      hinge.rotation.y = -cell.swing * OPEN_RAD;
      bolt.position.x = -(1 - cell.bolt) * BOLT_TRAVEL_M;
      red.setEnabled(isLocked(cell));
      green.setEnabled(!isLocked(cell));
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const node of nodes) node.dispose();
    },
  };
}
