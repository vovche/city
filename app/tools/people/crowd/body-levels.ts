// The coarse levels of a body: what is left out for the distance and how it is simplified.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import type { FaceMap } from './body-pieces';
import type { HeadMap } from './head-map';
import {
  compact,
  ellipsoid,
  grid,
  join,
  rigid,
  type Piece,
  type Vec3,
  type Vertex,
} from './mesh-kit';

export const MID_TRIANGLES = 1150;
const FAR_TRIANGLES = 260;
const FAR_HEAD_COLUMNS = 10;
/** Rings of the far head, degrees from the crown. */
const FAR_HEAD_DOWN = [1, 40, 75, 100, 125, 148];
/** How deep covered skin lies in the coarse levels. */
const SINK_M = 0.016;
const SIMPLIFY_ERROR = 0.08;
/** Bent for the simplifier only: a head is worth more triangles than a leg. */
const HEAD_DETAIL = 1.9;
const HAND_DETAIL = 0.5;
const HANDS = new Set<number>([BONE.hand_l, BONE.hand_r]);

const isFaceDetail = (region: number): boolean =>
  region === REGION.eyeWhite || region === REGION.dark;

/** Moves skin under cloth inwards. */
export const sink = (vertices: Vertex[], covered: ReadonlySet<number>, by: number): Vertex[] =>
  vertices.map((v, i) =>
    covered.has(i) ? { ...v, p: v.p.map((c, k) => c - v.n[k]! * by) as Vec3 } : v,
  );

/**
 * What the coarse levels are simplified from: no eyes and mouth, nothing under the clothes, and the
 * skin that goes into a sleeve lies deeper, or it would come through the simplified cloth.
 */
export function forDistance(near: Piece, covered: ReadonlySet<number>): Piece {
  const { vertices, triangles } = near;
  return compact({
    vertices: sink(vertices, covered, SINK_M),
    triangles: triangles.filter((_, i) => {
      const corners = triangles.slice(i - (i % 3), i - (i % 3) + 3);
      const { region } = vertices[corners[0]!]!;
      if (isFaceDetail(region) || region === REGION.hair) return false;
      return !corners.every(c => covered.has(c));
    }),
  });
}

/** A far head is round on purpose: simplified faces turn into crumpled paper. */
export function farBody(plain: Piece, bones: readonly Vec3[], head: HeadMap, face: FaceMap): Piece {
  const withoutHead = {
    vertices: plain.vertices,
    triangles: plain.triangles.filter((_, i) => {
      const corners = plain.triangles.slice(i - (i % 3), i - (i % 3) + 3);
      return !corners.every(c => plain.vertices[c]!.bones[0] === BONE.head);
    }),
  };
  const skin = rigid(BONE.head);
  const s = face.eyeSize;
  const rows = FAR_HEAD_DOWN.map(down =>
    Array.from({ length: FAR_HEAD_COLUMNS }, (_, c) =>
      head.at((c / FAR_HEAD_COLUMNS) * Math.PI * 2, (down * Math.PI) / 180, 0),
    ),
  );
  return join(
    simplify(compact(withoutHead), FAR_TRIANGLES, bones),
    grid(rows, true, { skin, region: REGION.skin }),
    ...face.eyes.map(eye =>
      ellipsoid(eye, [s * 0.75, s * 0.85, s], 4, 2, { skin, region: REGION.dark }),
    ),
  );
}

export function simplify(piece: Piece, target: number, bones: readonly Vec3[]): Piece {
  const pivot = (bone: number): Vec3 => bones[bone]!;
  const { vertices } = piece;
  const positions = new Float32Array(
    vertices.flatMap(v => {
      const bone = v.bones[0];
      const k = bone === BONE.head ? HEAD_DETAIL : HANDS.has(bone) ? HAND_DETAIL : 1;
      return v.p.map((c, i) => pivot(bone)[i]! + (c - pivot(bone)[i]!) * k);
    }),
  );
  const attributes = new Float32Array(vertices.flatMap(v => [...v.n, v.shade]));
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(piece.triangles),
    positions,
    3,
    attributes,
    4,
    [0.35, 0.35, 0.35, 0.2],
    null,
    target * 3,
    SIMPLIFY_ERROR,
    ['RegularizeLight'],
  );
  return compact({ vertices, triangles: [...indices] });
}
