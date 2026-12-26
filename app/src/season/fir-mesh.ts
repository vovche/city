// The town's fir of the winter holidays: ragged tiers with snow on them, garlands, baubles and a
// star. A few merged meshes. Materials named «beacon» shine by themselves (babylon-light-kinds.ts).
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export const FIR_HEIGHT_M = 15;
/** Radius of the lowest boughs, m. */
export const FIR_RADIUS_M = 4.2;
const TIERS = 9;
const BOUGHS = 22;

interface Soup {
  positions: number[];
  indices: number[];
}
const soup = (): Soup => ({ positions: [], indices: [] });

/** A ring of ragged boughs rising to a point: rim radius and height, tip height. */
function tier(out: Soup, rim: number, low: number, tip: number, droop: number, turn: number): void {
  const base = out.positions.length / 3;
  out.positions.push(0, tip, 0);
  const points = BOUGHS * 2;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 + turn;
    const r = rim * (i % 2 ? 0.7 : 1 + 0.08 * Math.sin(i * 7.1 + turn * 13));
    out.positions.push(Math.cos(a) * r, low - (i % 2 ? 0 : droop), Math.sin(a) * r);
  }
  for (let i = 0; i < points; i++)
    out.indices.push(base, base + 1 + i, base + 1 + ((i + 1) % points));
}

/** An octahedron of radius r. */
function bead(out: Soup, x: number, y: number, z: number, r: number): void {
  const base = out.positions.length / 3;
  out.positions.push(x + r, y, z, x - r, y, z, x, y + r, z, x, y - r, z, x, y, z + r, x, y, z - r);
  for (const [a, b, c] of [
    [0, 4, 2],
    [4, 1, 2],
    [1, 5, 2],
    [5, 0, 2],
    [4, 0, 3],
    [1, 4, 3],
    [5, 1, 3],
    [0, 5, 3],
  ] as const)
    // prettier-ignore
    out.indices.push(base + a, base + b, base + c);
}

/** The radius of the boughs at a height, m. */
const radiusAt = (y: number): number =>
  Math.max(0.15, FIR_RADIUS_M * (1 - (y - 1.6) / (FIR_HEIGHT_M - 1.6)));

export function createFirMesh(scene: Scene): TransformNode {
  const root = new TransformNode('winter-fir', scene);
  const needles = soup();
  const snow = soup();
  const wood = soup();
  for (let i = 0; i < TIERS; i++) {
    const share = i / TIERS;
    const low = 1.5 + share * (FIR_HEIGHT_M - 3);
    const rim = FIR_RADIUS_M * (1 - share * 0.88);
    const tip = Math.min(low + 2.9 - share * 0.9, FIR_HEIGHT_M - 0.3);
    tier(needles, rim, low, tip, 0.35, i * 0.7);
    // Snow rests on the upper side of the boughs, a little short of their ends.
    tier(snow, rim * 0.66, low + (tip - low) * 0.36, tip + 0.06, 0.2, i * 0.7 + 0.14);
  }
  tier(wood, 0.34, 0, FIR_HEIGHT_M * 0.6, 0, 0);
  const garland = [soup(), soup()];
  const turns = 8;
  for (let i = 0; i < 420; i++) {
    const t = i / 420;
    const y = 1.6 + t * (FIR_HEIGHT_M - 2.2);
    const a = t * turns * Math.PI * 2;
    const r = radiusAt(y) * 0.93;
    bead(garland[Math.floor(i / 6) % 2]!, Math.cos(a) * r, y - 0.18 * Math.abs(Math.sin(i * 0.7)),
      Math.sin(a) * r, 0.1); // prettier-ignore
  }
  const baubles = [soup(), soup()];
  for (let i = 0; i < 90; i++) {
    const t = ((i * 0.618) % 1) * 0.9;
    const y = 1.7 + t * (FIR_HEIGHT_M - 2.8);
    const a = i * 2.399;
    const r = radiusAt(y) * 0.9;
    bead(baubles[i % 2]!, Math.cos(a) * r, y - 0.2, Math.sin(a) * r, 0.17);
  }
  const star = soup();
  for (let k = 0; k < 5; k++) {
    const at = (j: number, r: number): [number, number] => [
      Math.sin((j / 10) * Math.PI * 2) * r,
      FIR_HEIGHT_M + 0.55 + Math.cos((j / 10) * Math.PI * 2) * r,
    ];
    const base = star.positions.length / 3;
    const [ax, ay] = at(k * 2, 0.75);
    const [bx, by] = at(k * 2 - 1, 0.3);
    const [cx, cy] = at(k * 2 + 1, 0.3);
    star.positions.push(ax, ay, 0, bx, by, 0, cx, cy, 0, 0, FIR_HEIGHT_M + 0.55, 0);
    star.indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  const add = (name: string, data: Soup, colour: [number, number, number], lit: boolean): void => {
    const mesh = new Mesh(name, scene);
    const normals: number[] = [];
    VertexData.ComputeNormals(data.positions, data.indices, normals);
    Object.assign(new VertexData(), { ...data, normals }).applyToMesh(mesh);
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = new Color3(...colour);
    material.specularColor = Color3.Black();
    if (lit) material.emissiveColor = new Color3(...colour);
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
  };
  add('winter-fir-needles', needles, [0.09, 0.26, 0.17], false);
  add('winter-fir-snow', snow, [0.92, 0.95, 1], false);
  add('winter-fir-wood', wood, [0.3, 0.2, 0.12], false);
  add('winter-fir-beacon-gold', garland[0]!, [1, 0.8, 0.35], true);
  add('winter-fir-beacon-white', garland[1]!, [0.75, 0.88, 1], true);
  add('winter-fir-red', baubles[0]!, [0.8, 0.08, 0.08], false);
  add('winter-fir-blue', baubles[1]!, [0.1, 0.3, 0.75], false);
  add('winter-fir-beacon-star', star, [1, 0.72, 0.2], true);
  return root;
}
