// The same town stays in view while the player waits or looks at the dashboard. Only
// static index runs are cached: lights, animation, uniforms and draws still run every frame.
import {
  MAX_DRAW_RUNS,
  beyondDetail,
  createDrawRuns,
  isBoxInside,
  isBoxSeen,
  pageRanges,
  sameCoordinates,
  selectRuns,
  type CullView,
  type DrawRuns,
} from './page-cull';
import type { PageStore, StoredPage } from './page-store';

interface Draw {
  page: StoredPage;
  runs: DrawRuns;
  rangeIds: Uint32Array;
  coarsestRevision: number;
}

interface Candidate {
  page: StoredPage;
  distance: number;
  inside: boolean;
  coarsest: boolean;
  draws: Map<number, Draw | null>;
}

/** One camera at a time. Auxiliary passes have their own selector so a mirror cannot evict the main view. */
export function createPageDraws(store: Pick<PageStore, 'shown' | 'revision'>) {
  const candidates = new WeakMap<StoredPage, Candidate>();
  const ordered: Candidate[] = [];
  const lists = new Map<number, { ready: boolean; draws: Draw[] }>();
  const eye = new Float64Array(3);
  let planes = new Float64Array(16);
  let revision = -1;
  let limit = 0;
  let smallReach = 0;
  let reachPerMetre = 0;

  function prepare(view: CullView, reach: number) {
    // All view arrays are mutated in place. Compare their values, including projection changes.
    if (
      store.revision === revision &&
      limit === reach &&
      smallReach === view.smallReach &&
      reachPerMetre === view.reachPerMetre &&
      sameCoordinates(eye, view.eye) &&
      sameCoordinates(planes, view.planes)
    )
      return;
    revision = store.revision;
    limit = reach;
    smallReach = view.smallReach;
    reachPerMetre = view.reachPerMetre;
    eye.set(view.eye);
    if (planes.length !== view.planes.length) planes = new Float64Array(view.planes.length);
    planes.set(view.planes);
    for (const list of lists.values()) {
      list.ready = false;
      list.draws.length = 0;
    }
    ordered.length = 0;
    for (const page of store.shown.values()) {
      const { box } = page;
      if (!isBoxSeen(box, 0, planes)) continue;
      const { bounds } = page;
      const dx = Math.max(bounds[0] - eye[0]!, 0, eye[0]! - bounds[2]);
      const dz = Math.max(bounds[1] - eye[2]!, 0, eye[2]! - bounds[3]);
      const distance = dx * dx + dz * dz;
      if (distance > reach * reach) continue;
      let entry = candidates.get(page);
      if (!entry) {
        entry = {
          page,
          distance,
          inside: false,
          coarsest: false,
          draws: new Map(),
        };
        candidates.set(page, entry);
      }
      entry.distance = distance;
      entry.inside = isBoxInside(box, planes);
      entry.coarsest = entry.inside && beyondDetail(box, view);
      // Nearest first. Equal distances keep the page store's insertion order.
      let at = ordered.length;
      while (at > 0 && ordered[at - 1]!.distance > distance) {
        ordered[at] = ordered[at - 1]!;
        at--;
      }
      ordered[at] = entry;
    }
  }

  return (view: CullView, passes: number, reach = Infinity): readonly Draw[] => {
    prepare(view, reach);
    let list = lists.get(passes);
    if (list?.ready) return list.draws;
    if (!list) lists.set(passes, (list = { ready: false, draws: [] }));
    for (const { page, draws, inside, coarsest } of ordered) {
      let draw = draws.get(passes);
      if (draw === null) continue;
      const rangeIds = draw?.rangeIds ?? pageRanges(page, passes);
      if (!rangeIds.length) {
        draws.set(passes, null);
        continue;
      }
      // A selected range is a prefix. Each hidden interval can split at most one more run.
      const capacity = Math.min(MAX_DRAW_RUNS, rangeIds.length + page.holes.length / 2);
      if (!draw || draw.runs.first.length < capacity) {
        draw = {
          page,
          rangeIds,
          coarsestRevision: -1,
          runs: createDrawRuns(capacity),
        };
        draws.set(passes, draw);
      }
      // When all ranges pass the planes and even the closest is past every detail
      // threshold, only the largest pieces remain. Their runs change only with holes.
      if (!coarsest || draw.coarsestRevision !== revision) {
        selectRuns(page, rangeIds, view, draw.runs, inside);
        draw.coarsestRevision = coarsest ? revision : -1;
      }
      if (draw.runs.length) list.draws.push(draw);
    }
    list.ready = true;
    return list.draws;
  };
}
