// Everybody on the ice as pieces of the crowd geometry: a skater, a goalkeeper, an official, each in
// two levels of detail, and the sticks. Pure: appended to the crowd data before it is drawn.
import { rigOf, type CrowdData } from '../avatars/crowd-data';
import { levelOf, VERTEX_WORDS, type PieceRange } from '../avatars/crowd-format';
import type { Point } from '../avatars/crowd-vertex';
import { BONE } from '../avatars/people-bones';
import { createGear } from './gear-kit';
import { helmet, mask, visor } from './head-gear';
import { keeperHands, keeperStick, legPads, stick } from './keeper-gear';
import { breezers, glove, jersey, SIDES, skates, socks } from './skater-gear';

/** The body under the gear: broad shoulders, short hair. */
export const BODY = 'manFull';
const HAIR = 'crop-hat';
/** Faces around a limb: near and far bodies. */
const ROUNDS = [16, 8] as const;
const SKATER = { chest: 1, legs: 1 };
const KEEPER = { chest: 1.13, legs: 1.12 };

export type Role = 'skater' | 'keeper' | 'official';
/** What a role is drawn with; `left` holds the stick, or the mitt, on the other side. */
export interface RolePieces {
  body: PieceRange;
  left: PieceRange;
  right: PieceRange;
  head: PieceRange;
  hair: PieceRange;
}
export type HockeyPieces = Record<Role, RolePieces>;

const HANDS = new Set<number>([BONE.hand_l, BONE.hand_r, BONE.lowerarm_l, BONE.lowerarm_r]);

/** The triangles of a head piece without the bare hands that come with it. */
function faceOnly(data: CrowdData, from: PieceRange, to: PieceRange): number {
  const { vertices, indices } = data;
  const hand = (i: number): boolean => HANDS.has(vertices[i * VERTEX_WORDS + 2]! & 31);
  let count = 0;
  for (let i = from.first; i < from.first + from.count; i += 3) {
    if (hand(indices[i]!)) continue;
    for (let k = 0; k < 3; k++) indices[to.first + count++] = indices[i + k]!;
  }
  return count;
}

export function createHockeyGear(data: CrowdData) {
  const index = data.manifest.shapes.findIndex(shape => shape.key === BODY);
  const shape = data.manifest.shapes[index]!;
  const rest = rigOf(data, index);
  const joint = (bone: number): Point => [
    rest[bone * 3]!,
    rest[bone * 3 + 1]!,
    rest[bone * 3 + 2]!,
  ];
  const gear = createGear(data);
  const [left, right] = [SIDES[0].arm, SIDES[1].arm];

  const levels = ROUNDS.map(round => {
    const kit = gear.kit(round);
    jersey(kit, joint, SKATER);
    breezers(kit, joint, SKATER);
    socks(kit, joint);
    skates(kit, joint);
    for (const arm of [left, right]) glove(kit, joint, arm);
    helmet(kit, joint);
    visor(kit, joint);
    const skater = kit.piece();
    stick(kit, -1);
    const stickLeft = kit.piece();
    stick(kit, 1);
    const stickRight = kit.piece();

    jersey(kit, joint, KEEPER);
    breezers(kit, joint, KEEPER);
    socks(kit, joint);
    skates(kit, joint);
    legPads(kit, joint);
    mask(kit, joint);
    const keeper = kit.piece();
    const keeperSide = (mitt: number, board: number): PieceRange => {
      glove(kit, joint, board);
      keeperHands(kit, joint, mitt, board);
      keeperStick(kit);
      return kit.piece();
    };
    const mittLeft = keeperSide(left, right);
    const mittRight = keeperSide(right, left);

    jersey(kit, joint, { chest: 0.9, legs: 1 }, true);
    breezers(kit, joint, { chest: 1, legs: 0.84 }, true);
    skates(kit, joint);
    for (const arm of [left, right]) glove(kit, joint, arm, 0.78);
    helmet(kit, joint);
    visor(kit, joint);
    const official = kit.piece();
    return { skater, stickLeft, stickRight, keeper, mittLeft, mittRight, official };
  });

  const heads = levels.map((_, lod) => {
    const from = levelOf(shape.parts.head!, lod === 0 ? 0 : 1);
    return { from, to: gear.reserve(from.count) };
  });
  const bare = levels.map((_, lod) => levelOf(shape.parts[HAIR]!, lod === 0 ? 0 : 1));
  gear.finish();
  // The far heads come with the first file, the near ones with the second.
  const fill = (lod: number): void => {
    const { from, to } = heads[lod]!;
    to.count = faceOnly(data, from, to);
  };
  fill(1);

  return {
    shape,
    index,
    /** Once the near file has been decoded. */
    nearReady: () => fill(0),
    /** 0 = near, 1 = far. */
    levels: levels.map((level, lod): HockeyPieces => {
      const face = { head: heads[lod]!.to, hair: bare[lod]! };
      const empty = { first: 0, count: 0 };
      return {
        skater: { body: level.skater, left: level.stickLeft, right: level.stickRight, ...face },
        keeper: { body: level.keeper, left: level.mittLeft, right: level.mittRight, ...face },
        official: { body: level.official, left: empty, right: empty, ...face },
      };
    }),
  };
}
export type HockeyGear = ReturnType<typeof createHockeyGear>;
