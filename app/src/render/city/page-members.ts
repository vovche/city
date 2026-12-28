// One material of one mesh on its way into a page: its draw class, its pieces, its owner. Pure.
import { LAYER_IDS, classifyMaterial } from '../layer-families';
import { bucketOf, groundLevel, isBakedReed } from './page-classify';
import { SEALED_KINDS } from './look-kinds';
import { lookRule } from './look-rules';
import { BUCKET, FLAG_GROUP_SHIFT, GROUND_LAYERS, GROUND_PASS, type PageLook } from './page-format';
import { measurePieces, type Pieces } from './page-pieces';
import type { SourcePart, TileSource } from './page-source';
import { BUCKET_SHIFT, LEVEL_SHIFT } from './page-order';
import type { ThingPlan } from './page-things';

export interface PageMember {
  part: SourcePart;
  /** Bare terrain: the lowest ground, under all roads and yards. */
  terrain: boolean;
  /** Everything that lies: some packages hold parts of it upside down. */
  lies: boolean;
  /** Draw class and ground level in the sort key. */
  key: number;
  /** Passes that can draw this material, including the cover map for all ground. */
  draws: number;
  /** The flags byte of its vertices. */
  flags: number;
  /** Null for skins without pieces of their own: cutting one up would open holes. */
  pieces: Pieces | null;
  owner: number | Uint16Array;
}

function toMember(part: SourcePart, look: PageLook, owner: number | Uint16Array): PageMember {
  const bucket = bucketOf(part.material);
  const level = groundLevel(part.material);
  const lies = bucket === BUCKET.ground;
  const terrain = lies && level === 0;
  let draws = 1 << bucket;
  if (lies)
    draws |= SEALED_KINDS.includes(lookRule(look).kind) ? GROUND_PASS.sealed : GROUND_PASS.soil;
  /** Levels that may lie on top of this one. */
  const covers = lies ? GROUND_LAYERS.length - 1 - level : 0;
  const group = LAYER_IDS.indexOf(classifyMaterial(part.material) ?? 'buildings');
  return {
    part,
    terrain,
    draws,
    lies,
    // What covers is drawn before what it covers, so hidden ground costs nothing.
    key: (bucket << BUCKET_SHIFT) | (covers << LEVEL_SHIFT),
    flags: covers | (group << FLAG_GROUP_SHIFT),
    pieces:
      terrain || bucket === BUCKET.water ? null : measurePieces(part.positions, part.indices, lies),
    owner,
  };
}

export const planMembers = ({ parts, looks }: TileSource, plan: ThingPlan): PageMember[] =>
  parts.flatMap((part, i) =>
    isBakedReed(part.material) ? [] : [toMember(part, looks[part.look]!, plan.owners[i] ?? 0)],
  );
