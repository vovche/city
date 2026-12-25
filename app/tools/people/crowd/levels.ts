// How many triangles each part keeps at each level, and the simplifier that gets it there.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { BONE } from '../../../src/render/avatars/people-bones';
import { compact, type Piece, type Vec3 } from './mesh-kit';

type Kind = 'head' | 'top' | 'bottom' | 'shoes' | 'hair' | 'hat' | 'glasses' | 'back';

/** Triangles near, across the street, down the road. A person wears five of these. */
export const CROWD_LEVELS: Record<Kind, readonly number[]> = {
  head: [1900, 620, 170],
  top: [900, 300, 120],
  bottom: [600, 200, 84],
  shoes: [440, 130, 56],
  hair: [800, 260, 80],
  hat: [300, 150, 44],
  glasses: [240, 70, 0],
  back: [460, 170, 48],
};
/** The own body is seen from three metres all the time: some 10 000 triangles with everything on. */
export const PLAYER_LEVELS: Record<Kind, readonly number[]> = {
  head: [4000],
  top: [2000],
  bottom: [1200],
  shoes: [900],
  hair: [2400],
  hat: [900],
  glasses: [700],
  back: [1200],
};

const KIND_OF: Record<string, Kind> = {
  head: 'head',
  glasses: 'glasses',
  'glasses-round': 'glasses',
  'glasses-square': 'glasses',
  'glasses-aviator': 'glasses',
  neckscarf: 'hat',
};
const LISTS: [Kind, string][] = [
  ['top', 'tee shirt longsleeve hoodie oversize jacket'],
  ['bottom', 'jeans skirt leggings baggy cargo shorts sweatpants'],
  ['shoes', 'sneakers flats loafers boots'],
  ['hat', 'sunhat cap bucket beanie catears headphones crown beret'],
  ['back', 'backpack catpack cape wings'],
];
for (const [kind, names] of LISTS) for (const name of names.split(' ')) KIND_OF[name] = kind;
export const kindOf = (part: string): Kind => KIND_OF[part] ?? 'hair';

/** Bent for the simplifier only: a head is worth more triangles than a hand. */
const HEAD_DETAIL = 1.9;
const HAND_DETAIL = 0.6;
const HANDS = new Set<number>([BONE.hand_l, BONE.hand_r]);
const SIMPLIFY_ERROR = 0.2;
const ATTRIBUTES = 5;
const ATTRIBUTE_WEIGHTS = [0.25, 0.25, 0.25, 0.2, 0.6];
/** Far away the outline matters, not the light on it. */
const COARSE = 0.25;
const COARSE_BELOW = 400;

export function simplify(piece: Piece, target: number, bones: readonly Vec3[]): Piece {
  if (target === 0) return { vertices: [], triangles: [] };
  if (piece.triangles.length / 3 <= target) return piece;
  const { vertices } = piece;
  const positions = new Float32Array(
    vertices.flatMap(v => {
      const bone = v.bones[0];
      const pivot = bones[bone]!;
      const k = bone === BONE.head ? HEAD_DETAIL : HANDS.has(bone) ? HAND_DETAIL : 1;
      return v.p.map((c, i) => pivot[i]! + (c - pivot[i]!) * k);
    }),
  );
  const attributes = new Float32Array(vertices.flatMap(v => [...v.n, v.shade, v.mix ?? 0]));
  const run = (flags: ('RegularizeLight' | 'Permissive')[]) =>
    MeshoptSimplifier.simplifyWithAttributes(
      new Uint32Array(piece.triangles),
      positions,
      3,
      attributes,
      ATTRIBUTES,
      ATTRIBUTE_WEIGHTS.map(w => (target < COARSE_BELOW ? w * COARSE : w)),
      null,
      target * 3,
      SIMPLIFY_ERROR,
      flags,
    )[0];
  let indices = run(['RegularizeLight']);
  // Borders between colours can stop it early.
  if (indices.length > target * 3 * 1.25) indices = run(['Permissive']);
  return compact({ vertices, triangles: [...indices] });
}
