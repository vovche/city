// Two sources of breakable things as one: the furniture of the tiles and the things of the yards.
import type { DebrisBody, Prop, PropStage, PropTown } from './prop-stage';

/** `isFirst` tells whose a thing and a part of a flying body is. */
export interface JoinRules {
  ownsThing(thing: Prop): boolean;
  ownsShard(of: unknown): boolean;
}

/** `second` owns what the rules say, `first` everything else. */
export function joinTowns(first: PropTown, second: PropTown, rules: JoinRules): PropTown {
  const stageOf = (thing: Prop): PropStage => (rules.ownsThing(thing) ? second : first).stage;
  const flying: [DebrisBody[], DebrisBody[]] = [[], []];
  return {
    stage: {
      read: thing => stageOf(thing).read(thing),
      takeOut: thing => stageOf(thing).takeOut(thing),
      putBack: thing => stageOf(thing).putBack(thing),
      lampHeads: thing => stageOf(thing).lampHeads(thing),
      wired: thing => stageOf(thing).wired(thing),
      flush() {
        first.stage.flush();
        second.stage.flush();
      },
      draw(bodies, repacked) {
        if (repacked) {
          flying[0].length = flying[1].length = 0;
          for (const body of bodies) flying[rules.ownsShard(body.shards[0]?.of) ? 1 : 0].push(body);
        }
        first.stage.draw(flying[0], repacked);
        second.stage.draw(flying[1], repacked);
      },
      dispose() {
        first.stage.dispose();
        second.stage.dispose();
      },
    },
    openIndex(options) {
      const [a, b] = [first.openIndex(options), second.openIndex(options)];
      return {
        pump(x, z, budgetMs) {
          a.pump(x, z, budgetMs);
          b.pump(x, z, budgetMs);
        },
        forEachNear(x, z, reach, visit) {
          a.forEachNear(x, z, reach, visit);
          b.forEachNear(x, z, reach, visit);
        },
        pending: () => a.pending() + b.pending(),
        count: () => a.count() + b.count(),
        slowestMs: () => Math.max(a.slowestMs(), b.slowestMs()),
        clear() {
          a.clear();
          b.clear();
        },
      };
    },
  };
}
