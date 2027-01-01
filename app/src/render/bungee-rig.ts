// The platform of the bungee jump: steps over the railing of the bridge, a floor outside it, an arm
// with a winch, a sign and the cord. Stands on its own; the model of the bridge knows nothing of it.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { cordLine, FLOOR_M, PLATFORM, rigAt, STAIRS, TIP, type Spot } from '../drive/bungee';
import { addBar, type Point } from './bridge-railing-geometry';

const WOOD = new Color3(0.55, 0.38, 0.2);
const STEEL = new Color3(0.93, 0.42, 0.06);
const CORD = new Color3(0.95, 0.85, 0.1);
const STEPS = 4;
const PLANK_M = 0.3;
const RAIL_M = 1;
const SIGN = { text: 'БАНДЖІ', from: 2.15, to: 2.85 } as const;
const CORD_POINTS = 29;
const CORD_RADIUS_M = 0.045;
const CORD_SIDES = 5;

export interface BungeeRig {
  /** Draws the cord from the arm to `end`. */
  cord(end: Spot, rest: number): void;
  dispose(): void;
}

interface Geometry {
  positions: number[];
  indices: number[];
}

export function createBungeeRig(scene: Scene, pavementY: number): BungeeRig {
  const made: { dispose(): void }[] = [];
  const at = (a: number, o: number, u: number): Point => {
    const { x, y, z } = rigAt(a, o, u, pavementY);
    return [x, y, z];
  };

  const mesh = (name: string, colour: Color3, { positions, indices }: Geometry): Mesh => {
    const material = new StandardMaterial(`bungee-${name}`, scene);
    material.diffuseColor = colour;
    material.emissiveColor = colour.scale(0.18);
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    const part = new Mesh(`bungee-${name}`, scene);
    data.applyToMesh(part, name === 'cord');
    part.material = material;
    part.isPickable = false;
    made.push(part, material);
    return part;
  };

  const wood: Geometry = { positions: [], indices: [] };
  const slab = (
    a0: number, a1: number, o0: number, o1: number, u0: number, u1: number,
  ): void => {
    const corner = (i: number): Point => at(i & 1 ? a1 : a0, i & 2 ? o1 : o0, i & 4 ? u1 : u0);
    for (const face of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) {
      const base = wood.positions.length / 3;
      for (const i of face) wood.positions.push(...corner(i));
      wood.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }; // prettier-ignore
  const tread = (STAIRS.top - STAIRS.from) / STEPS;
  for (let i = 0; i < STEPS; i++) {
    const a = STAIRS.from + i * tread;
    const top = (FLOOR_M * (i + 1)) / (STEPS + 1);
    slab(a, a + tread, STAIRS.inner, STAIRS.outer, top - 0.06, top);
  }
  for (let a = STAIRS.top; a < STAIRS.end - 0.01; a += PLANK_M)
    slab(
      a,
      Math.min(STAIRS.end, a + PLANK_M - 0.02),
      STAIRS.inner,
      STAIRS.outer,
      FLOOR_M - 0.06,
      FLOOR_M,
    );
  for (let a: number = PLATFORM.from; a < PLATFORM.to - 0.01; a += PLANK_M)
    slab(
      a,
      Math.min(PLATFORM.to, a + PLANK_M - 0.02),
      PLATFORM.inner,
      PLATFORM.outer,
      FLOOR_M - 0.06,
      FLOOR_M,
    );
  mesh('wood', WOOD, wood);

  const steel: Geometry = { positions: [], indices: [] };
  const bar = (a: Point, b: Point, size = 0.06): void =>
    addBar(steel.positions, steel.indices, at(...a), at(...b), size);
  const { from, to, inner, outer } = PLATFORM;
  // Frame under the floor, and braces down to the side of the deck.
  for (const a of [from + 0.05, to - 0.05]) {
    bar([a, STAIRS.outer, FLOOR_M - 0.12], [a, outer, FLOOR_M - 0.12], 0.12);
    bar([a, 9.82, -0.45], [a, outer - 0.3, FLOOR_M - 0.14], 0.1);
    bar([a, 9.82, -0.45], [a, 9.82, FLOOR_M - 0.12], 0.1);
  }
  bar([from, outer - 0.06, FLOOR_M - 0.12], [to, outer - 0.06, FLOOR_M - 0.12], 0.12);
  // Strings and legs of the steps.
  for (const o of [STAIRS.inner + 0.03, STAIRS.outer - 0.03]) {
    bar([STAIRS.from, o, 0], [STAIRS.top, o, FLOOR_M - 0.1]);
    for (const a of [STAIRS.top + 0.05, STAIRS.end - 0.05]) bar([a, o, 0], [a, o, FLOOR_M - 0.06]);
  }
  // Handrails: everywhere but the steps and the gap to jump from.
  const rail = (a0: number, o0: number, a1: number, o1: number): void => {
    for (const up of [RAIL_M, RAIL_M / 2])
      bar([a0, o0, FLOOR_M + up], [a1, o1, FLOOR_M + up], 0.05);
    for (const [a, o] of [[a0, o0], [a1, o1]] as const)
      bar([a, o, FLOOR_M - 0.05], [a, o, FLOOR_M + RAIL_M], 0.05);
  }; // prettier-ignore
  rail(from, inner + 0.1, from, outer);
  rail(to, inner + 0.1, to, outer);
  rail(0.5, outer, to, outer);
  rail(STAIRS.end, inner + 0.1, to, inner + 0.1);
  rail(STAIRS.top, STAIRS.inner, STAIRS.end, STAIRS.inner);
  rail(STAIRS.end, STAIRS.inner, STAIRS.end, STAIRS.outer);
  // The arm: a mast at the corner, a beam over the gap and a stay.
  const mast: Point = [1.55, 11.9, TIP[2] - 0.1];
  const tip: Point = [TIP[0], TIP[1], TIP[2]];
  bar([mast[0], mast[1], FLOOR_M], mast, 0.14);
  bar(mast, tip, 0.12);
  bar([mast[0], mast[1], FLOOR_M + 1.6], [0.95, 12.95, TIP[2] - 0.06], 0.08);
  bar([1.2, 11.9, FLOOR_M + 0.25], [1.9, 11.9, FLOOR_M + 0.25], 0.4);
  // Posts of the sign.
  for (const a of [from, to]) bar([a, inner + 0.1, FLOOR_M], [a, inner + 0.1, FLOOR_M + SIGN.to]);
  mesh('steel', STEEL, steel);

  const board = new DynamicTexture('bungee-sign', { width: 512, height: 128 }, scene, true);
  const pen = board.getContext() as CanvasRenderingContext2D;
  pen.fillStyle = '#f4c20d';
  pen.fillRect(0, 0, 512, 128);
  pen.fillStyle = '#1b1b1b';
  pen.font = 'bold 96px Arial, sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(SIGN.text, 256, 68, 480);
  board.update();
  const paint = new StandardMaterial('bungee-sign', scene);
  paint.diffuseTexture = board;
  paint.emissiveColor = new Color3(0.25, 0.25, 0.25);
  paint.specularColor = Color3.Black();
  paint.backFaceCulling = false;
  const face = new VertexData();
  face.positions = [];
  face.normals = [];
  face.uvs = [];
  face.indices = [];
  for (const side of [-1, 1]) {
    const o = inner + 0.1 + side * 0.05;
    const base = face.positions.length / 3;
    const n = at(0, side, 0);
    const zero = at(0, 0, 0);
    for (const [right, up] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      // Read from the road the line runs along the bridge, from outside the other way.
      const a = (side < 0) === (right === 0) ? to : from;
      (face.positions as number[]).push(...at(a, o, FLOOR_M + (up ? SIGN.to : SIGN.from)));
      (face.normals as number[]).push(n[0] - zero[0], 0, n[2] - zero[2]);
      (face.uvs as number[]).push(right, up);
    }
    (face.indices as number[]).push(base, base + 1, base + 2, base, base + 2, base + 3);
  } // prettier-ignore
  const sign = new Mesh('bungee-sign', scene);
  face.applyToMesh(sign);
  sign.material = paint;
  sign.isPickable = false;
  made.push(sign, paint, board);

  const positions = new Float32Array(CORD_POINTS * CORD_SIDES * 3);
  const normals = new Float32Array(positions.length);
  const indices: number[] = [];
  for (let i = 0; i + 1 < CORD_POINTS; i++)
    for (let k = 0; k < CORD_SIDES; k++) {
      const a = i * CORD_SIDES + k;
      const b = i * CORD_SIDES + ((k + 1) % CORD_SIDES);
      indices.push(a, b, b + CORD_SIDES, a, b + CORD_SIDES, a + CORD_SIDES);
    }
  const cord = mesh('cord', CORD, { positions: [...positions], indices });
  cord.alwaysSelectAsActiveMesh = true;
  const top = rigAt(...TIP, pavementY);

  return {
    cord(end, rest) {
      const line = cordLine(top, end, rest, CORD_POINTS);
      for (let i = 0; i < CORD_POINTS; i++) {
        const a = line[Math.max(0, i - 1)]!;
        const b = line[Math.min(CORD_POINTS - 1, i + 1)]!;
        let [tx, ty, tz] = [b.x - a.x, b.y - a.y, b.z - a.z];
        const t = Math.hypot(tx, ty, tz) || 1;
        [tx, ty, tz] = [tx / t, ty / t, tz / t];
        // Two ways across the cord; it never runs along the bridge for long, so `w` is safe.
        const w = at(1, 0, 0);
        const o = at(0, 0, 0);
        const [wx, wz] = [w[0] - o[0], w[2] - o[2]];
        let [px, py, pz] = [ty * wz, tz * wx - tx * wz, -ty * wx];
        const p = Math.hypot(px, py, pz) || 1;
        [px, py, pz] = [px / p, py / p, pz / p];
        const [qx, qy, qz] = [ty * pz - tz * py, tz * px - tx * pz, tx * py - ty * px];
        for (let k = 0; k < CORD_SIDES; k++) {
          const c = Math.cos((k / CORD_SIDES) * Math.PI * 2);
          const s = Math.sin((k / CORD_SIDES) * Math.PI * 2);
          const at3 = (i * CORD_SIDES + k) * 3;
          const n = [px * c + qx * s, py * c + qy * s, pz * c + qz * s] as const;
          const { x, y, z } = line[i]!;
          [x, y, z].forEach((v, axis) => {
            normals[at3 + axis] = n[axis]!;
            positions[at3 + axis] = v + n[axis]! * CORD_RADIUS_M;
          });
        }
      }
      cord.updateVerticesData('position', positions);
      cord.updateVerticesData('normal', normals);
    },
    dispose() {
      for (const part of made) part.dispose();
    },
  };
}
