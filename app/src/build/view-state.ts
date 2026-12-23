// View-only state of the city editor (L2): per-object hidden targets for H / Alt+H and the height
// slice. Nothing here belongs to the session or the exported v1 file.
import type { Selection } from './editor-types';

export function targetKey(target: Selection): string {
  return target.kind === 'building' ? `b:${target.index}` : `p:${target.id}`;
}

export class ViewState {
  private readonly hidden = new Map<string, Selection>();
  /** Height slice above terrain, metres; null when the slice is off. */
  sliceM: number | null = null;

  /** Number of hidden objects (base buildings and session-placed objects). */
  get hiddenCount(): number {
    return this.hidden.size;
  }

  hiddenTargets(): Iterable<Selection> {
    return this.hidden.values();
  }

  isHidden(target: Selection): boolean {
    return this.hidden.has(targetKey(target));
  }

  hide(target: Selection): boolean {
    const key = targetKey(target);
    if (this.hidden.has(key)) return false;
    this.hidden.set(key, target);
    return true;
  }

  showAll(): boolean {
    if (this.hidden.size === 0) return false;
    this.hidden.clear();
    return true;
  }

  /** Forgets hidden targets that no longer exist after undo, redo or an imported file. */
  prune(exists: (target: Selection) => boolean): boolean {
    let changed = false;
    for (const [key, target] of [...this.hidden]) {
      if (exists(target)) continue;
      this.hidden.delete(key);
      changed = true;
    }
    return changed;
  }
}
