// The breakable things of the shown pages, by square. A thing becomes an object only when something
// asks for its square. No Babylon.
import type { PropIndex } from '../../../destruction/prop-index';
import type { Prop } from '../../../destruction/prop-stage';
import type { PageLook } from '../page-format';
import { SQUARE_M, squaresAcross, squaresAlong } from '../page-prop-squares';
import {
  PROP_BOX,
  PROP_BOX_FLOATS,
  PROP_HITS,
  PROP_KINDS,
  propId,
  type PageProps,
} from '../page-props';

/** Longest half size of a thing, m. */
const REACH_M = 5.5;
const SAMPLE = 200;

/** What the destruction handles: a row of the arrays of its tile. */
export interface PageProp extends Prop {
  readonly tile: PropTile;
  readonly number: number;
}

export interface PropTile {
  readonly props: PageProps;
  readonly looks: readonly PageLook[];
  /** Middle of the tile: scans on walls are laid from there. */
  readonly middleX: number;
  readonly middleZ: number;
}

interface Entry extends PropTile {
  seen: (PageProp | undefined)[];
}

export interface PagePropIndex extends PropIndex<PageProp> {
  put(id: string, tile: PropTile): void;
  remove(id: string): void;
  /** A few hundred things of the tiles that are there, spread over them. */
  some(): PageProp[];
}

function createThing(tile: PropTile, n: number): PageProp {
  const { boxes, kinds, hits } = tile.props;
  const b = n * PROP_BOX_FLOATS;
  const ux = boxes[b + PROP_BOX.ux]!;
  const uz = boxes[b + PROP_BOX.uz]!;
  return {
    key: propId(tile.props, n),
    kind: PROP_KINDS[kinds[n]!]!,
    hit: PROP_HITS[hits[n]!]!,
    box: {
      cx: boxes[b + PROP_BOX.x]!,
      cz: boxes[b + PROP_BOX.z]!,
      ux,
      uz,
      vx: -uz,
      vz: ux,
      hu: boxes[b + PROP_BOX.hu]!,
      hv: boxes[b + PROP_BOX.hv]!,
    },
    minY: boxes[b + PROP_BOX.minY]!,
    maxY: boxes[b + PROP_BOX.maxY]!,
    tile,
    number: n,
  };
}

export function createPagePropIndex(): PagePropIndex {
  const tiles = new Map<string, Entry>();

  return {
    put(id, tile) {
      const { props } = tile;
      if (!props.things) tiles.delete(id);
      else tiles.set(id, { ...tile, seen: [] });
    },
    remove: id => void tiles.delete(id),
    some() {
      const list: PageProp[] = [];
      for (const tile of tiles.values()) {
        const step = Math.ceil(tile.props.things / SAMPLE);
        for (let n = 0; n < tile.props.things; n += step) list.push(createThing(tile, n));
      }
      return list;
    },
    // The worker has sorted everything: nothing to do ahead of time.
    pump: () => undefined,
    forEachNear(x, z, reach, visit) {
      const margin = reach + REACH_M;
      for (const tile of tiles.values()) {
        const { bounds, squareStarts: starts, squareOrder: order } = tile.props;
        const [x0, z0, x1, z1] = bounds;
        if (x < x0 - margin || x > x1 + margin || z < z0 - margin || z > z1 + margin) continue;
        const wide = squaresAcross(bounds);
        const fromX = Math.max(0, Math.floor((x - margin - x0) / SQUARE_M));
        const toX = Math.min(wide - 1, Math.floor((x + margin - x0) / SQUARE_M));
        const fromZ = Math.max(0, Math.floor((z - margin - z0) / SQUARE_M));
        const toZ = Math.min(squaresAlong(bounds) - 1, Math.floor((z + margin - z0) / SQUARE_M));
        for (let iz = fromZ; iz <= toZ; iz++)
          for (let ix = fromX; ix <= toX; ix++)
            for (let o = starts[iz * wide + ix]!; o < starts[iz * wide + ix + 1]!; o++) {
              const n = order[o]!;
              visit((tile.seen[n] ??= createThing(tile, n)));
            }
      }
    },
    pending: () => 0,
    slowestMs: () => 0,
    count() {
      let total = 0;
      for (const { props } of tiles.values()) total += props.things;
      return total;
    },
    clear: () => tiles.clear(),
  };
}
