// The rowing boat: a plank hull, two thwarts and two oars that follow the hands of the `row` clip
// (humans repository, build/boat.py: ROW). Local bow at −z, y = 0 at the floor boards.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

/** Hands of one oar: moment s, half spread, towards the stern, height, m. */
const HANDS: readonly (readonly [number, number, number, number])[] = [
  [0, 0.24, 0.56, 0.74],
  [0.25, 0.23, 0.52, 0.8],
  [0.85, 0.18, 0.2, 0.82],
  [1.05, 0.19, 0.2, 0.66],
  [1.6, 0.23, 0.46, 0.64],
  [2, 0.24, 0.56, 0.74],
];
const LOCK = new Vector3(0.72, 0.62, 0.36);
const OAR_M = 2.3;

type Rgb = readonly [number, number, number];
const PLANK: Rgb = [0.42, 0.27, 0.14];
const INSIDE: Rgb = [0.55, 0.39, 0.22];
const RIM: Rgb = [0.16, 0.36, 0.55];
const SEAT: Rgb = [0.66, 0.5, 0.3];
const METAL: Rgb = [0.3, 0.3, 0.32];

/** Stations from the stern to the bow: z, half width at the rim, rim height, keel height. */
const HULL: readonly (readonly [number, number, number, number])[] = [
  [1.65, 0.46, 0.44, -0.1],
  [0.9, 0.68, 0.42, -0.2],
  [0, 0.74, 0.42, -0.22],
  [-0.9, 0.62, 0.45, -0.18],
  [-1.55, 0.3, 0.52, -0.05],
  [-1.95, 0.01, 0.6, 0.18],
];

interface Arrays {
  positions: number[];
  colors: number[];
  indices: number[];
}

function quad(to: Arrays, colour: Rgb, ...corners: Vector3[]): void {
  const base = to.positions.length / 3;
  for (const corner of corners) {
    to.positions.push(corner.x, corner.y, corner.z);
    to.colors.push(...colour, 1);
  }
  to.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** A box from a to b with the given half thickness, for oars, seats and rails. */
function beam(to: Arrays, colour: Rgb, a: Vector3, b: Vector3, half: number, flat = half): void {
  const along = b.subtract(a).normalize();
  const side = Vector3.Cross(Math.abs(along.y) > 0.9 ? Vector3.Right() : Vector3.Up(), along)
    .normalize()
    .scale(half);
  const up = Vector3.Cross(along, side).normalize().scale(flat);
  const ring = (at: Vector3): Vector3[] => [
    at.add(side).add(up),
    at.subtract(side).add(up),
    at.subtract(side).subtract(up),
    at.add(side).subtract(up),
  ];
  const [p, q] = [ring(a), ring(b)];
  for (let i = 0; i < 4; i++) quad(to, colour, p[i]!, p[(i + 1) % 4]!, q[(i + 1) % 4]!, q[i]!);
  quad(to, colour, p[3]!, p[2]!, p[1]!, p[0]!);
  quad(to, colour, q[0]!, q[1]!, q[2]!, q[3]!);
}

function hull(to: Arrays): void {
  const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
  for (let i = 1; i < HULL.length; i++) {
    const [za, wa, ra, ka] = HULL[i - 1]!;
    const [zb, wb, rb, kb] = HULL[i]!;
    for (const s of [-1, 1]) {
      const rim = [v(s * wa, ra, za), v(s * wb, rb, zb)] as const;
      const turn = [v(s * wa * 0.75, ka * 0.4, za), v(s * wb * 0.75, kb * 0.4, zb)] as const;
      quad(to, PLANK, rim[0], rim[1], turn[1], turn[0]);
      quad(to, PLANK, turn[0], turn[1], v(0, kb, zb), v(0, ka, za));
      beam(to, RIM, rim[0], rim[1], 0.045);
    }
    // Floor boards above the waterline, so that no water shows inside.
    const [fa, fb] = [wa * 0.8, wb * 0.8];
    quad(to, INSIDE, v(-fa, 0.02, za), v(-fb, 0.02, zb), v(fb, 0.02, zb), v(fa, 0.02, za));
  }
  const [z, w, rim, keel] = HULL[0]!;
  quad(to, PLANK, v(-w, rim, z), v(w, rim, z), v(w * 0.75, keel, z), v(-w * 0.75, keel, z));
  for (const [seat, half] of [
    [-0.04, 0.68],
    [1.25, 0.52],
  ] as const)
    beam(to, SEAT, v(-half, 0.27, seat), v(half, 0.27, seat), 0.13, 0.035);
  for (const s of [-1, 1])
    beam(to, METAL, v(s * LOCK.x, 0.4, LOCK.z), v(s * LOCK.x, LOCK.y, LOCK.z), 0.025);
}

function meshOf(scene: Scene, name: string, build: (to: Arrays) => void): Mesh {
  const to: Arrays = { positions: [], colors: [], indices: [] };
  build(to);
  const data = new VertexData();
  data.positions = to.positions;
  data.colors = to.colors;
  data.indices = to.indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(to.positions, to.indices, normals);
  data.normals = normals;
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}

/** The hands of the right oar at a moment of the stroke. */
export function handsAt(stroke: number): Vector3 {
  let i = 1;
  while (i < HANDS.length - 1 && stroke > HANDS[i]![0]) i++;
  const [ta, xa, za, ya] = HANDS[i - 1]!;
  const [tb, xb, zb, yb] = HANDS[i]!;
  const k = Math.min(1, Math.max(0, (stroke - ta) / (tb - ta)));
  return new Vector3(xa + (xb - xa) * k, ya + (yb - ya) * k, za + (zb - za) * k);
}

export interface BoatMesh {
  readonly root: TransformNode;
  /** Puts the oars where the hands are; `rest` lays them along the thwarts. */
  oars(stroke: number, rest: boolean): void;
  dispose(): void;
}

export function createBoatMesh(scene: Scene): BoatMesh {
  const material = new StandardMaterial('boat/wood', scene);
  material.specularColor = new Color3(0.08, 0.08, 0.08);
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  const root = new TransformNode('boat/root', scene);
  const body = meshOf(scene, 'boat/hull', hull);
  const oars = [-1, 1].map(side => {
    // Along +z from the grip: a shaft and a blade.
    const oar = meshOf(scene, 'boat/oar', to => {
      beam(to, SEAT, Vector3.Zero(), new Vector3(0, 0, OAR_M - 0.5), 0.024);
      const [from, end] = [new Vector3(0, 0, OAR_M - 0.5), new Vector3(0, 0, OAR_M)];
      beam(to, RIM, from, end, 0.012, 0.085);
    });
    return { oar, side };
  });
  for (const mesh of [body, ...oars.map(o => o.oar)]) {
    mesh.material = material;
    mesh.parent = root;
  }
  return {
    root,
    oars(stroke, rest) {
      for (const { oar, side } of oars) {
        const hands = handsAt(stroke);
        const grip = rest
          ? new Vector3(side * 0.3, 0.5, 1.2)
          : new Vector3(side * hands.x, hands.y, hands.z);
        const lock = new Vector3(side * LOCK.x, LOCK.y, LOCK.z);
        oar.position.copyFrom(grip);
        const to = lock.subtract(grip).normalize();
        oar.rotation.set(-Math.asin(to.y), Math.atan2(to.x, to.z), 0);
      }
    },
    dispose() {
      root.dispose();
      for (const mesh of [body, ...oars.map(o => o.oar)]) mesh.dispose();
      material.dispose();
    },
  };
}
