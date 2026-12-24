// The breakable things of the page renderer: a hit digs holes into the pages, and the pieces fly as
// bodies of the debris layer. The store remembers what is missing, also while a tile is away.
import { breakUp } from '../../../destruction/prop-bodies';
import type { PropKind } from '../../../destruction/prop-families';
import type { PropStage, PropTown } from '../../../destruction/prop-stage';
import { HEAD_FLOATS, propId } from '../page-props';
import type { DebrisLayer } from './debris-layer';
import { readShards } from './loose-shards';
import type { PageProp, PagePropIndex } from './page-prop-index';

export interface PageStageOptions {
  layer: DebrisLayer;
  setHidden(things: Iterable<string>, hidden: boolean): void;
}

const wiresOf = ({ tile: { props }, number }: PageProp): string[] =>
  Array.from(props.wireOf.subarray(props.wireStarts[number], props.wireStarts[number + 1]), wire =>
    propId(props, wire),
  );

export function createPageStage({ layer, setHidden }: PageStageOptions): PropStage<PageProp> {
  /** Broken poles by the wire that hangs on them: it hangs again with the last one. */
  const missed = new Map<string, Set<string>>();
  /** What changed since the last `flush`: name and hidden. */
  const changed = new Map<string, boolean>();
  return {
    read: readShards,
    takeOut(thing) {
      changed.set(thing.key, true);
      for (const wire of wiresOf(thing)) {
        const poles = missed.get(wire) ?? new Set();
        missed.set(wire, poles.add(thing.key));
        changed.set(wire, true);
      }
    },
    putBack(thing) {
      changed.set(thing.key, false);
      for (const wire of wiresOf(thing)) {
        const poles = missed.get(wire);
        poles?.delete(thing.key);
        if (poles?.size) continue;
        missed.delete(wire);
        changed.set(wire, false);
      }
    },
    flush() {
      if (!changed.size) return;
      for (const hidden of [true, false]) {
        const names = [...changed].filter(([, now]) => now === hidden).map(([id]) => id);
        if (names.length) setHidden(names, hidden);
      }
      changed.clear();
    },
    lampHeads({ tile: { props }, number }) {
      const heads = [];
      for (let h = 0; h < props.heads.length; h += HEAD_FLOATS)
        if (props.heads[h] === number)
          heads.push({
            x: props.heads[h + 1]!,
            y: props.heads[h + 2]!,
            z: props.heads[h + 3]!,
          });
      return heads;
    },
    wired: ({ tile: { props }, number }) =>
      props.wireStarts[number + 1]! > props.wireStarts[number]!,
    draw: layer.show,
    // The layer belongs to the renderer and stays, empty.
    dispose: () => layer.show([], true),
  };
}

/** Things broken for practice, of each kind. */
const PRACTICE = 4;

/**
 * Breaks a few things without anybody seeing it: a browser compiles a function when it runs first,
 * which would take milliseconds in the middle of the first crash.
 */
function rehearse(stage: PropStage<PageProp>, index: PagePropIndex): void {
  const done = new Map<PropKind, number>();
  for (const thing of index.some()) {
    const times = done.get(thing.kind) ?? 0;
    if (times >= PRACTICE) continue;
    done.set(thing.kind, times + 1);
    const { cx: x, cz: z } = thing.box;
    breakUp(thing, stage.read(thing), { dx: 1, dz: 0, mps: 10, x, z }, 0.8);
    stage.takeOut(thing);
    stage.flush();
    stage.putBack(thing);
    stage.flush();
  }
}

export function createPageTown(
  index: PagePropIndex,
  options: PageStageOptions,
): PropTown<PageProp> {
  const stage = createPageStage(options);
  return {
    stage,
    openIndex() {
      rehearse(stage, index);
      // What is broken in a tile that comes back is hidden by the store: nobody is told.
      return index;
    },
  };
}
