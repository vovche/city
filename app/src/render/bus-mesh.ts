// The city bus and the intercity one, seen from outside and from inside: walls with real window
// openings, seats, handrails, doors that open and wheels that turn. Forward is -z, y = 0 the road.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { DOOR_WIDTH_M, placesOf, SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { boardMesh } from './bus-board';
import { boxMesh, wheelMesh, type Box, type Colour } from './bus-parts';

const WHEEL_M = 0.48;
const WALL_M = 0.07;
const SILL_M = 0.85;
const HEAD_M = 2.05;

interface Livery {
  body: Colour;
  band: Colour;
  roof: Colour;
  seat: Colour;
  skirt: Colour;
  grille: boolean;
}
/** Yellow and blue of the town's buses; white with a red band between towns. */
const LIVERY: Record<BusKind, Livery> = {
  city: {
    body: [0.96, 0.76, 0.08],
    band: [0.07, 0.26, 0.62],
    roof: [0.92, 0.93, 0.94],
    seat: [0.1, 0.3, 0.6],
    skirt: [0.07, 0.26, 0.62],
    grille: false,
  },
  intercity: {
    body: [0.93, 0.94, 0.95],
    band: [0.72, 0.08, 0.1],
    roof: [0.82, 0.84, 0.86],
    seat: [0.45, 0.1, 0.14],
    skirt: [0.86, 0.87, 0.88],
    grille: true,
  },
};
const DARK: Colour = [0.09, 0.1, 0.12];
const FLOOR: Colour = [0.28, 0.27, 0.26];
const RAIL: Colour = [0.95, 0.78, 0.1];

export interface BusModel {
  readonly root: TransformNode;
  /** `doors` 0 shut … 1 open; `metres` rolled so far. */
  set(doors: number, metres: number): void;
  setShown(on: boolean): void;
  dispose(): void;
}

/** The stretches of the right wall between the doors, as [from, to] in z. */
function between(shape: BusShape): [number, number][] {
  const list: [number, number][] = [];
  let from = -shape.length / 2;
  for (const door of shape.doors) {
    list.push([from, door - DOOR_WIDTH_M / 2]);
    from = door + DOOR_WIDTH_M / 2;
  }
  list.push([from, shape.length / 2]);
  return list.filter(([a, b]) => b - a > 0.05);
}

/** One side wall from `from` to `to`: below the windows, above them and the pillars between. */
function wall(x: number, from: number, to: number, f: number, h: number, paint: Livery): Box[] {
  const length = to - from;
  const z = (from + to) / 2;
  const boxes: Box[] = [
    [paint.body, WALL_M, SILL_M, length, x, f + SILL_M / 2 - 0.05, z],
    [paint.band, WALL_M + 0.02, 0.24, length, x, f + 0.3, z],
    [paint.body, WALL_M, h - f - HEAD_M, length, x, (h + f + HEAD_M) / 2, z],
  ];
  const pillars = Math.max(1, Math.round(length / 1.5));
  for (let i = 0; i <= pillars; i++) {
    const at = from + 0.05 + ((length - 0.1) * i) / pillars;
    boxes.push([DARK, WALL_M + 0.01, HEAD_M - SILL_M, 0.1, x, f + (SILL_M + HEAD_M) / 2, at]);
  }
  return boxes;
}

function shell(shape: BusShape, paint: Livery): { solid: Box[]; glass: Box[] } {
  const { length, width, height: h, floor: f } = shape;
  const side = width / 2 - WALL_M / 2;
  const end = length / 2 - WALL_M / 2;
  const solid: Box[] = [
    [FLOOR, width - 0.1, 0.12, length - 0.1, 0, f - 0.06, 0],
    [paint.roof, width, 0.1, length, 0, h, 0],
    [paint.roof, width * 0.6, 0.16, length * 0.5, 0, h + 0.12, 0.6],
    ...wall(-side, -length / 2, length / 2, f, h, paint),
  ];
  const glass: Box[] = [
    [[0.55, 0.7, 0.8], 0.02, HEAD_M - SILL_M, length - 0.2, -side, f + 1.45, 0],
  ];
  for (const [from, to] of between(shape)) {
    solid.push(...wall(side, from, to, f, h, paint));
    const z = (from + to) / 2;
    glass.push([[0.55, 0.7, 0.8], 0.02, HEAD_M - SILL_M, to - from, side, f + 1.45, z]);
  }
  for (const door of shape.doors)
    solid.push([
      paint.body,
      WALL_M,
      h - f - HEAD_M,
      DOOR_WIDTH_M,
      side,
      (h + f + HEAD_M) / 2,
      door,
    ]);
  for (const z of [-end, end]) {
    const front = z < 0;
    const sill = front ? 0.75 : SILL_M + 0.25;
    solid.push(
      [paint.body, width, sill, WALL_M, 0, f + sill / 2 - 0.1, z],
      [paint.body, width, h - f - HEAD_M, WALL_M, 0, (h + f + HEAD_M) / 2, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, -side, f + 1.35, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, side, f + 1.35, z],
      [DARK, width, 0.18, 0.14, 0, f - 0.12, z * 1.005],
    );
    glass.push([[0.55, 0.7, 0.8], width - 0.2, HEAD_M - sill, 0.02, 0, f + (HEAD_M + sill) / 2, z]);
    for (const x of [-0.85, 0.85]) {
      const light: Colour = front ? [1, 0.97, 0.82] : [0.85, 0.07, 0.05];
      solid.push([light, 0.34, 0.16, 0.05, x, f + 0.12, z + (front ? -0.05 : 0.05)]);
    }
  }
  // The skirt under the floor in the colour of the stripe (the town bus), mirrors on stalks, and
  // the grille of the suburban one.
  for (const x of [-side - 0.01, side + 0.01]) {
    const spans: [number, number][] = x > 0 ? between(shape) : [[-length / 2, length / 2]];
    for (const [from, to] of spans)
      solid.push([paint.skirt, WALL_M + 0.02, 0.34, to - from, x, f - 0.1, (from + to) / 2]);
  }
  for (const way of [-1, 1]) {
    const x = way * (width / 2 + 0.22);
    solid.push(
      [DARK, 0.3, 0.05, 0.05, way * (width / 2 + 0.08), f + 1.95, -end - 0.05],
      [DARK, 0.1, 0.42, 0.18, x, f + 1.72, -end - 0.08],
    );
  }
  if (paint.grille) solid.push([DARK, 0.9, 0.24, 0.05, 0, f + 0.12, -end - 0.05]);
  return { solid, glass };
}

/** Seats, handrails, the driver with the wheel. */
function inside(kind: BusKind, shape: BusShape, paint: Livery): Box[] {
  const { length, floor: f, height: h } = shape;
  const boxes: Box[] = [];
  for (const { x, z, seated } of placesOf(kind)) {
    if (!seated) continue;
    boxes.push(
      [paint.seat, 0.42, 0.1, 0.42, x, f + 0.45, z],
      [paint.seat, 0.42, 0.42, 0.08, x, f + 0.7, z + 0.24],
      [DARK, 0.08, 0.4, 0.08, x, f + 0.2, z],
    );
  }
  for (const z of [-2, 0, 2]) boxes.push([RAIL, 0.045, h - f, 0.045, 0.02, (h + f) / 2, z]);
  for (const x of [-0.42, 0.42])
    boxes.push([RAIL, 0.04, 0.04, length - 2.4, x, f + HEAD_M - 0.05, 0.4]);
  const front = -length / 2;
  boxes.push(
    [DARK, 2.3, 0.4, 0.3, 0, f + 0.6, front + 0.3],
    [DARK, 0.4, 0.05, 0.4, -0.7, f + 0.9, front + 0.62],
    [paint.seat, 0.5, 0.12, 0.45, -0.7, f + 0.5, front + 1.15],
    [paint.seat, 0.5, 0.65, 0.1, -0.7, f + 0.85, front + 1.4],
    // The driver: coat, head and cap.
    [[0.2, 0.25, 0.3], 0.46, 0.55, 0.28, -0.7, f + 0.85, front + 1.18],
    [[0.8, 0.6, 0.47], 0.22, 0.25, 0.22, -0.7, f + 1.27, front + 1.16],
    [DARK, 0.25, 0.08, 0.27, -0.7, f + 1.43, front + 1.14],
  );
  return boxes;
}

export function createBusModel(
  scene: Scene,
  kind: BusKind,
  number: string,
  towards: string,
): BusModel {
  const shape = SHAPES[kind];
  const { length, width, floor: f, height: h } = shape;
  const paint = LIVERY[kind];
  const root = new TransformNode(`bus/${kind}-${number}`, scene);
  const own: Mesh[] = [];
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    own.push(mesh);
    return mesh;
  };
  const { solid, glass } = shell(shape, paint);
  add(boxMesh(scene, 'bus/body', [...solid, ...inside(kind, shape, paint)]));
  add(boxMesh(scene, 'bus/glass', glass, true));

  const leaves: { mesh: Mesh; z: number; way: 1 | -1 }[] = [];
  const x = width / 2 - 0.04;
  for (const door of shape.doors) {
    for (const way of [-1, 1] as const) {
      const leaf = DOOR_WIDTH_M / 2;
      const mesh = add(
        boxMesh(scene, 'bus/door', [
          [paint.band, 0.05, 0.6, leaf, 0, f + 0.3, 0],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, -leaf / 2 + 0.035],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, leaf / 2 - 0.035],
          [DARK, 0.06, 0.1, leaf, 0, f + HEAD_M - 0.05, 0],
          [DARK, 0.06, 0.08, leaf, 0, f + 1, 0],
        ]),
      );
      const z = door + (way * leaf) / 2;
      mesh.position.set(x, 0, z);
      leaves.push({ mesh, z, way });
    }
  }

  const wheels: Mesh[] = [];
  for (const z of [-length / 2 + 2, length / 2 - 2.4]) {
    for (const wx of [-width / 2 + 0.14, width / 2 - 0.14]) {
      const wheel = add(wheelMesh(scene, 'bus/wheel', WHEEL_M));
      wheel.position.set(wx, WHEEL_M, z);
      wheels.push(wheel);
    }
  }

  const sign = { lines: [`${number} ${towards}`], paper: '#101010', ink: '#ffb020' };
  const front = add(boardMesh(scene, 'bus/front', 1.9, 0.3, sign));
  front.position.set(0, h - 0.24, -length / 2 - 0.01);
  const flank = add(boardMesh(scene, 'bus/side', 1.6, 0.3, sign));
  flank.position.set(width / 2 + 0.01, h - 0.24, -1.8);
  flank.rotation.y = -Math.PI / 2;
  const back = add(boardMesh(scene, 'bus/back', 0.6, 0.3, { ...sign, lines: [number] }));
  back.position.set(0.6, h - 0.24, length / 2 + 0.01);
  back.rotation.y = Math.PI;

  return {
    root,
    set(doors, metres) {
      // A leaf steps out of the wall, then slides along it.
      for (const { mesh, z, way } of leaves) {
        mesh.position.x = x + Math.min(1, doors * 3) * 0.1;
        mesh.position.z = z + way * doors * (DOOR_WIDTH_M / 2 - 0.04);
      }
      for (const wheel of wheels) wheel.rotation.x = -metres / WHEEL_M;
    },
    setShown: on => root.setEnabled(on),
    dispose() {
      for (const mesh of own) mesh.dispose();
      root.dispose();
    },
  };
}
