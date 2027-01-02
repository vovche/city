// The arena itself: the ring with its ropes, the stands round it and the frame with the lights. The
// near ropes and legs are meshes of their own, so that the eye of a bout can look past them.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  ARENA_AT,
  CANVAS_HALF_M,
  FLOOR_M,
  LEG_M,
  ROPES_HALF_M,
  sideAt,
  STANDS,
} from '../../fight/place';
import { createArenaSigns } from './arena-signs';
import { createBoxBatch, type BoxBatch } from './box-batch';

const COLORS = {
  steel: 0x2a3646, pale: 0x8b98a8, deck: 0x27303d, edge: 0xf2b632, skirt: 0x14233f,
  red: 0xc4232b, blue: 0x1f58b8, white: 0xf3f1ea, yellow: 0xf7c531, wood: 0x9a6a3c, lamp: 0xfff3cf,
} as const; // prettier-ignore
/** The ring goes this far into the ground, so that no gap shows on uneven grass, m. */
const ROOT_M = 0.5;
const ROPE = { heights: [0.42, 0.78, 1.14], thickM: 0.042, colors: [COLORS.blue, COLORS.white, COLORS.yellow] }; // prettier-ignore
const POST = { heightM: 1.3, wideM: 0.16, padM: 0.24 };
const FRAME = { topM: 6.3, wideM: 0.34, barM: 0.055, lamps: 4 };
/** Own light of everything here, so that the ring reads at night too. */
const GLOW = 0.26;

/** A square lattice beam between two points that differ along one axis. */
function lattice(batch: BoxBatch, a: readonly number[], b: readonly number[]): void {
  const axis = [0, 1, 2].findIndex(k => Math.abs(b[k]! - a[k]!) > 0.01);
  const [u, v] = [0, 1, 2].filter(k => k !== axis) as [number, number];
  const long = Math.abs(b[axis]! - a[axis]!);
  const half = FRAME.wideM / 2;
  const corner = (share: number, i: number, j: number): number[] => {
    const at = [0, 1, 2].map(k => a[k]! + (b[k]! - a[k]!) * share);
    at[u]! += i * half;
    at[v]! += j * half;
    return at;
  };
  for (const i of [-1, 1])
    for (const j of [-1, 1]) batch.bar(corner(0, i, j), corner(1, i, j), FRAME.barM, COLORS.steel);
  const steps = Math.round(long / 0.6);
  for (let n = 0; n < steps; n++)
    for (const j of [-1, 1]) {
      const [from, to] = [n / steps, (n + 1) / steps];
      const way = n % 2 ? 1 : -1;
      batch.bar(corner(from, way, j), corner(to, -way, j), FRAME.barM * 0.6, COLORS.pale);
      batch.bar(corner(from, j, way), corner(to, j, -way), FRAME.barM * 0.6, COLORS.pale);
    }
}

export interface ArenaBuild {
  readonly root: TransformNode;
  /** Shows everything, or hides the ropes and legs between the eye (in the ring) and the middle. */
  lookFrom(x: number | null, z?: number): void;
  dispose(): void;
}

export function createArenaBuild(scene: Scene, groundY: number): ArenaBuild {
  const root = new TransformNode('arena', scene);
  root.position.set(ARENA_AT.x, groundY, ARENA_AT.z);
  root.rotation.y = ARENA_AT.yaw;
  const paint = new StandardMaterial('arena/paint', scene);
  paint.specularColor = Color3.Black();
  paint.emissiveColor = new Color3(GLOW, GLOW, GLOW);
  const add = (batch: BoxBatch, name: string): Mesh => {
    const mesh = batch.build(`arena/${name}`, scene);
    mesh.parent = root;
    mesh.material = paint;
    return mesh;
  };

  const base = createBoxBatch();
  const wide = CANVAS_HALF_M * 2;
  base.add(
    [0, (FLOOR_M - ROOT_M) / 2 - 0.01, 0],
    [wide, FLOOR_M + ROOT_M - 0.02, wide],
    COLORS.skirt,
  );
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const rim = sideAt(side, CANVAS_HALF_M);
    base.add([rim.x, FLOOR_M - 0.05, rim.z], [wide + 0.1, 0.1, 0.1], COLORS.edge, yaw);
    for (let row = 0; row < STANDS.rows; row++) {
      const at = sideAt(side, STANDS.fromM + row * STANDS.rowM);
      const top = STANDS.firstM + row * STANDS.riseM;
      base.add(
        [at.x, (top - ROOT_M) / 2, at.z],
        [STANDS.halfM * 2, top + ROOT_M, STANDS.rowM],
        COLORS.deck,
        yaw,
      );
      const lip = sideAt(side, STANDS.fromM + (row - 0.5) * STANDS.rowM);
      base.add(
        [lip.x, top - 0.02, lip.z],
        [STANDS.halfM * 2, 0.045, 0.05],
        row ? COLORS.pale : COLORS.edge,
        yaw,
      );
    }
    const back = STANDS.fromM + (STANDS.rows - 0.5) * STANDS.rowM;
    const railM = STANDS.firstM + (STANDS.rows - 1) * STANDS.riseM + 1;
    const [l, r] = [-1, 1].map(k => sideAt(side, back, k * STANDS.halfM)) as [{ x: number; z: number }, { x: number; z: number }]; // prettier-ignore
    for (const h of [railM, railM - 0.45])
      base.bar([l.x, h, l.z], [r.x, h, r.z], 0.05, COLORS.pale);
    for (let k = -2; k <= 2; k++) {
      const post = sideAt(side, back, (k / 2) * STANDS.halfM);
      base.bar([post.x, 0, post.z], [post.x, railM, post.z], 0.05, COLORS.pale);
    }
  }
  // Steps at the two corners the fighters come from.
  for (const k of [-1, 1])
    for (let step = 0; step < 3; step++) {
      const away = CANVAS_HALF_M + 0.85 - step * 0.28;
      const top = ((step + 1) * FLOOR_M) / 3.4;
      base.add([k * 2.9, top / 2 - 0.1, k * away], [1, top + 0.2, 0.3], COLORS.wood);
    }
  // The square over the ring that carries the lamps.
  const top = FRAME.topM;
  for (const k of [-1, 1]) {
    lattice(base, [-LEG_M, top, k * LEG_M], [LEG_M, top, k * LEG_M]);
    lattice(base, [k * LEG_M, top, -LEG_M], [k * LEG_M, top, LEG_M]);
  }
  add(base, 'base');

  const sides = [0, 1, 2, 3].map(side => {
    const ropes = createBoxBatch();
    const [a, b] = [-1, 1].map(k => sideAt(side, ROPES_HALF_M, k * ROPES_HALF_M)) as [{ x: number; z: number }, { x: number; z: number }]; // prettier-ignore
    ROPE.heights.forEach((h, i) =>
      ropes.bar([a.x, FLOOR_M + h, a.z], [b.x, FLOOR_M + h, b.z], ROPE.thickM, ROPE.colors[i]!),
    );
    for (const k of [-0.36, 0.36]) {
      const tie = sideAt(side, ROPES_HALF_M, k * ROPES_HALF_M);
      ropes.bar([tie.x, FLOOR_M + ROPE.heights[0]!, tie.z], [tie.x, FLOOR_M + ROPE.heights[2]!, tie.z], 0.025, COLORS.white); // prettier-ignore
    }
    return add(ropes, `ropes-${side}`);
  });

  const corners = [-1, 1].flatMap(x =>
    [-1, 1].map(z => {
      const corner = createBoxBatch();
      const pad = x === z ? (x < 0 ? COLORS.red : COLORS.blue) : COLORS.white;
      const at = ROPES_HALF_M;
      corner.add(
        [x * at, FLOOR_M + POST.heightM / 2, z * at],
        [POST.wideM, POST.heightM, POST.wideM],
        COLORS.steel,
      );
      corner.add(
        [x * (at - 0.1), FLOOR_M + 0.8, z * (at - 0.1)],
        [POST.padM, 0.95, POST.padM],
        pad,
        Math.PI / 4,
      );
      lattice(corner, [x * LEG_M, -ROOT_M, z * LEG_M], [x * LEG_M, top, z * LEG_M]);
      corner.add([x * LEG_M, 0.05, z * LEG_M], [0.8, 0.12, 0.8], COLORS.steel);
      return { mesh: add(corner, `corner-${x}${z}`), x: x * LEG_M, z: z * LEG_M };
    }),
  );

  // The lamps shine by themselves.
  const bulbs = createBoxBatch();
  const cans = createBoxBatch();
  for (let side = 0; side < 4; side++)
    for (let n = 0; n < FRAME.lamps; n++) {
      const along = ((n + 0.5) / FRAME.lamps - 0.5) * LEG_M * 1.7;
      const at = sideAt(side, LEG_M - 0.12, along);
      const yaw = (side * Math.PI) / 2;
      cans.add([at.x, top - 0.36, at.z], [0.34, 0.34, 0.3], COLORS.steel, yaw);
      const face = sideAt(side, LEG_M - 0.2, along);
      bulbs.add([face.x, top - 0.52, face.z], [0.26, 0.1, 0.24], COLORS.lamp, yaw);
    }
  add(cans, 'lamps');
  const light = new StandardMaterial('arena/marker-light', scene);
  light.disableLighting = true;
  light.emissiveColor = Color3.White();
  const shine = bulbs.build('arena/light', scene);
  shine.parent = root;
  shine.material = light;
  const signs = createArenaSigns(scene, root, top);

  return {
    root,
    lookFrom(x, z = 0) {
      sides.forEach((mesh, side) => {
        const out = sideAt(side, 1);
        mesh.setEnabled(x === null || out.x * x + out.z * z < ROPES_HALF_M - 0.3);
      });
      const far = x === null ? 1 : Math.hypot(x, z) || 1;
      for (const { mesh, x: cx, z: cz } of corners)
        mesh.setEnabled(x === null || (cx * x + cz * z) / far < LEG_M * 0.72);
    },
    dispose() {
      signs.dispose();
      root.dispose(false, true);
      paint.dispose();
      light.dispose();
    },
  };
}
