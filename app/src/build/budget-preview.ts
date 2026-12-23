// Bridge the package the loader actually opened and the current immutable editor snapshot.
// Never request another manifest during editing: it could belong to a different release.
import type { SessionStore } from './session-store';
import type { EditSession } from './session';
import raw from './tile-budget-index.json';
import { estimateSessionDelta, type BudgetBase } from './tile-budget-delta';
import {
  checkTileBudgetIndex,
  parseTileBudgetIndex,
  tileBudgetHeatmap,
  type IndexCheck,
  type LoadedPackage,
  type TileBudgetHeatmap,
} from './tile-budget';

const publicIndex = parseTileBudgetIndex(raw);

export class BudgetPreview {
  private readonly check: IndexCheck;
  private readonly index: typeof publicIndex;
  private previous?: { value: EditSession; heat: TileBudgetHeatmap };
  private sources?: BudgetBase;

  constructor(
    private readonly store: SessionStore,
    loaded: LoadedPackage = {},
  ) {
    this.index =
      loaded.budgetIndex === undefined ? publicIndex : parseTileBudgetIndex(loaded.budgetIndex);
    this.check = checkTileBudgetIndex(this.index, loaded);
  }

  private original(): BudgetBase {
    if (this.sources) return this.sources;
    const { store } = this;
    const roads = new Map(store.packageRoads.map(r => [r.id, r.pts]));
    this.sources = {
      building: id => store.baked[store.indexOf(id)],
      road: id => roads.get(id),
    };
    return this.sources;
  }

  current(): TileBudgetHeatmap {
    const { session, applied } = this.store;
    const index = this.index;
    const value = session.value;
    if (this.previous?.value === value) return this.previous.heat;
    const delta =
      this.check.ok && index
        ? estimateSessionDelta(index, value, applied, this.original())
        : undefined;
    const heat = tileBudgetHeatmap(index, this.check, delta);
    this.previous = { value, heat };
    return heat;
  }
}
