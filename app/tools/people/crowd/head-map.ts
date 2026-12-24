// The shape of one head as distances from its centre, which hair and hats are built on.
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import type { FaceMap } from './body-pieces';
import { createProbe } from './shape-probe';
import { mix, type Piece, type Vec3 } from './mesh-kit';

const AROUND = 32;
const DOWN = 16;
/** The map ends below the jaw, rad from straight up. */
const LOWEST_RAD = (150 * Math.PI) / 180;
const REACH_M = 0.3;
/** Passes that remove the ears, so that hair lies over them. */
const SMOOTHING = 3;

export interface HeadMap {
  centre: Vec3;
  /** Skin radius; `around` from the face (+z) towards +x, `down` from the crown, rad. */
  radius(around: number, down: number): number;
  /** Point `lift` metres off the skin. */
  at(around: number, down: number, lift: number): Vec3;
  /** Distance from the centre to the crown, the unit of hair measures. */
  size: number;
}

export const direction = (around: number, down: number): Vec3 => [
  Math.sin(around) * Math.sin(down),
  Math.cos(down),
  Math.cos(around) * Math.sin(down),
];

export function measureHead(near: Piece, face: FaceMap): HeadMap {
  const head: Piece = {
    vertices: near.vertices,
    triangles: near.triangles.filter((_, i) => {
      const v = near.vertices[near.triangles[i - (i % 3)]!]!;
      return v.region === REGION.skin && (v.bones[0] === BONE.head || v.bones[0] === BONE.neck_01);
    }),
  };
  const probe = createProbe([head]);
  const y = face.eyes[0][1] + (face.headTop - face.eyes[0][1]) * 0.12;
  const front = probe.farthest([0, y, 0], [0, 0, 1], REACH_M);
  const back = probe.farthest([0, y, front - 0.02], [0, 0, -1], REACH_M);
  const centre: Vec3 = [0, y, front - 0.02 - back + (back + 0.02) / 2];

  let rows = Array.from({ length: DOWN + 1 }, (_, d) =>
    Array.from({ length: AROUND }, (_, a) =>
      probe.farthest(
        centre,
        direction((a / AROUND) * Math.PI * 2, Math.max(0.01, (d / DOWN) * LOWEST_RAD)),
        REACH_M,
      ),
    ),
  );
  for (let pass = 0; pass < SMOOTHING; pass++)
    rows = rows.map((row, d) =>
      row.map((r, a) => {
        const sides = (row[(a + 1) % AROUND]! + row[(a + AROUND - 1) % AROUND]!) / 2;
        const ends = (rows[Math.max(0, d - 1)]![a]! + rows[Math.min(DOWN, d + 1)]![a]!) / 2;
        // Only spikes are cut: a plain average would shrink the whole head.
        return Math.min(r, mix(r, (sides + ends) / 2, 0.7) + 0.001);
      }),
    );

  const radius = (around: number, down: number): number => {
    const a = (((around / (Math.PI * 2)) % 1) + 1) * AROUND;
    const d = Math.min(DOWN - 1e-6, Math.max(0, (down / LOWEST_RAD) * DOWN));
    const [a0, d0] = [Math.floor(a), Math.floor(d)];
    const pick = (row: number): number =>
      mix(rows[row]![a0 % AROUND]!, rows[row]![(a0 + 1) % AROUND]!, a - a0);
    return mix(pick(d0), pick(d0 + 1), d - d0);
  };
  return {
    centre,
    radius,
    at(around, down, lift) {
      const r = radius(around, down) + lift;
      const u = direction(around, down);
      return [centre[0] + u[0] * r, centre[1] + u[1] * r, centre[2] + u[2] * r];
    },
    size: face.headTop - y,
  };
}
