// What somebody may take out of a page while it is shown: original houses that make room for
// detailed models, the light versions of landmark buildings, and what a car knocks over. Pure, runs in the worker.
import { SITE_PREFIX } from '../okh-art/names';
import type { ThingKind } from './page-format';
import type { FoundProps, OwnedPiece } from './page-prop-find';
import type { SourcePart } from './page-source';

export interface ThingPlan {
  things: { kind: ThingKind; id: string }[];
  /**
   * Per part: 0 = belongs to nobody, otherwise the number of the thing plus one, for the whole
   * part or for each of its triangles.
   */
  owners: (number | Uint16Array)[];
}

const HERO_NODE = /^hero_lod_/;

const kindOf = (node: string): ThingKind | null =>
  HERO_NODE.test(node) ? 'hero' : node.startsWith(SITE_PREFIX) ? 'site' : null;

export function planThings(parts: readonly SourcePart[], props?: FoundProps): ThingPlan {
  const things: ThingPlan['things'] = [];
  const known = new Map<string, number>();
  const owners: ThingPlan['owners'] = parts.map(({ node }) => {
    const kind = kindOf(node);
    if (!kind) return 0;
    let number = known.get(node);
    if (number === undefined) {
      number = things.push({ kind, id: node });
      known.set(node, number);
    }
    return number;
  });
  const own = (id: string, pieces: readonly OwnedPiece[]): void => {
    const number = things.push({ kind: 'prop', id });
    for (const { part, triangles } of pieces) {
      let owner = owners[part]!;
      if (typeof owner === 'number')
        owners[part] = owner = new Uint16Array(parts[part]!.indices.length / 3).fill(owner);
      for (const t of triangles) owner[t] = number;
    }
  };
  for (const { id, pieces } of [...(props?.things ?? []), ...(props?.wires ?? [])]) own(id, pieces);
  return { things, owners };
}
