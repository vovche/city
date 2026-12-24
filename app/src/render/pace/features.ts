// What the picture can do without when frames get late. Every feature registers itself; the
// governor turns them down one step at a time, the least missed first.

export interface PaceFeature {
  name: string;
  /** The lowest goes first: grass 10, sun map 30, relief 40, near trees 60. */
  priority: number;
  /** Steps between everything (0) and the least it can do. */
  steps: number;
  /** What one step saves on a weak GPU, ms; a guess is fine, 0 leaves the feature alone. */
  savesMs: number;
  /** Called between frames, only when the step has changed. */
  apply(step: number): void;
}

export interface FeatureList {
  add(feature: PaceFeature): void;
  readonly all: readonly PaceFeature[];
  /** Hears of every new feature. */
  onAdd: (() => void) | null;
}

export function createFeatureList(): FeatureList {
  const all: PaceFeature[] = [];
  const list: FeatureList = {
    all,
    onAdd: null,
    add(feature) {
      all.push(feature);
      list.onAdd?.();
    },
  };
  return list;
}
