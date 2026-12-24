// Skirts and backpacks cut to fit each body.
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import type { BodyPieces } from './body-pieces';
import { FAR_HAIR, type HairShape } from './hair-pieces';
import {
  add,
  clamp01,
  grid,
  join,
  mix,
  rigid,
  smooth,
  softBox,
  tube,
  type Piece,
  type Skin,
  type Vec3,
} from './mesh-kit';
import { createProbe, type Probe } from './shape-probe';

const DEG = Math.PI / 180;
const ARMS = new Set([BONE.upperarm_l, BONE.lowerarm_l, BONE.hand_l].flatMap(b => [b, b + 4]));

const clothProbe = ({ near }: BodyPieces): Probe =>
  createProbe([
    {
      vertices: near.vertices,
      // Arms stand off the body in the rest pose and would widen every measure.
      triangles: near.triangles.filter((_, i) => {
        const bone = near.vertices[near.triangles[i - (i % 3)]!]!.bones[0];
        return !ARMS.has(bone) && bone !== BONE.head && bone !== BONE.neck_01;
      }),
    },
  ]);

/** Flared skirt from the waist to the knee; its halves follow the thighs. */
export function buildSkirt(
  body: BodyPieces,
  region: number,
  flare: number,
  shape: HairShape,
): Piece {
  const probe = clothProbe(body);
  const { bones } = body;
  const pelvis = bones[BONE.pelvis]!;
  const top = mix(pelvis[1], bones[BONE.spine_02]![1], 0.55);
  const hem = mix(bones[BONE.calf_l]![1], pelvis[1], 0.12);
  const rows = shape === FAR_HAIR ? 4 : 7;
  const columns = shape.columns;
  const reachAt = (y: number, u: Vec3): number => probe.farthest([0, y, pelvis[2]], u, 0.5);
  let ring: number[] | null = null;
  const points: Vec3[][] = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const y = mix(top, hem, t);
    const next = Array.from({ length: columns }, (_, c): number => {
      const a = (c / columns) * Math.PI * 2;
      const fit = reachAt(y, [Math.sin(a), 0, Math.cos(a)]) + 0.012;
      const folds = 1 + 0.045 * t * Math.sin(a * 6);
      const wide = ring ? ring[c]! + ((top - hem) / rows) * flare * smooth(0, 0.35, t) : 0;
      return Math.max(fit, wide) * folds;
    });
    ring = next;
    points.push(
      next.map((d, c): Vec3 => {
        const a = (c / columns) * Math.PI * 2;
        return [Math.sin(a) * d, y, pelvis[2] + Math.cos(a) * d];
      }),
    );
  }
  const skin = ([x, y]: Vec3): Skin => {
    const down = 0.7 * smooth(top, hem, y);
    const left = clamp01(0.5 + x / 0.16);
    return {
      bones: [BONE.pelvis, BONE.thigh_l, BONE.thigh_r],
      weights: [1 - down, down * left, down * (1 - left)],
    };
  };
  const piece = grid(points, true, { skin, region });
  piece.vertices.forEach(v => {
    v.shade = mix(0.92, 1, smooth(top, hem, v.p[1]));
  });
  return piece;
}

export function buildBackpack(body: BodyPieces): Piece {
  const probe = clothProbe(body);
  const chest = body.bones[BONE.spine_03]!;
  const shoulder = body.bones[BONE.upperarm_l]!;
  const width = shoulder[0] * 1.55;
  const height = width * 1.35;
  const middle = shoulder[1] - height * 0.42;
  const back = chest[2] - probe.farthest([0, middle, chest[2]], [0, 0, -1], 0.4);
  const depth = width * 0.5;
  const skin = rigid(BONE.spine_03);
  const pack = softBox([0, middle, back - depth * 0.42], [width, height, depth], {
    skin,
    region: REGION.prop,
  });
  const pocket = softBox(
    [0, middle - height * 0.2, back - depth * 0.95],
    [width * 0.72, height * 0.4, depth * 0.4],
    { skin, region: REGION.propTrim },
  );
  const strap = (side: number): Piece => {
    const x = side * width * 0.36;
    const path = [150, 110, 80, 50, 20, -10, -40].map((deg): Vec3 => {
      const u: Vec3 = [0, Math.sin(deg * DEG), Math.cos(deg * DEG)];
      const from: Vec3 = [x, shoulder[1] - 0.1, chest[2] + 0.01];
      return add(from, u.map(k => k * (probe.farthest(from, u, 0.35) + 0.006)) as Vec3);
    });
    return tube(
      path,
      path.map(() => width * 0.055),
      4,
      { skin, region: REGION.propTrim },
    );
  };
  return join(pack, pocket, strap(1), strap(-1));
}
