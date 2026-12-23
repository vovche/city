// Bulldozer tool: hover marks what a click would remove; a click removes it as one undo step.
import { deletePlanTarget, planTarget, type PlanTarget } from './plan-target';
import { warnReadOnly } from './hover';
import { removeOne } from '../commands';
import type { Pt } from '../geometry';
import type { EditorTool, ToolHost } from './types';

export class BulldozerTool implements EditorTool {
  readonly id = 'bulldozer' as const;
  plan: PlanTarget | null = null;

  get drafting(): boolean {
    return false;
  }

  /** Bulldozer hover: the object under the pointer is painted red; null clears it. */
  hoverDanger(host: ToolHost, point: Pt | null): void {
    const hit = point ? host.selection.pick(point) : null;
    const next = hit?.kind === 'building' && !host.store.canEdit(hit.index) ? null : hit;
    const plan = !hit && point ? planTarget(host, point) : null;
    if (
      plan?.id === this.plan?.id &&
      plan?.kind === this.plan?.kind &&
      (next === null
        ? host.danger === null
        : host.danger !== null && host.selection.same(next, host.danger))
    )
      return;
    this.plan = plan;
    host.setDanger(next);
    host.refresh();
  }

  /**
   * Bulldozer click: removes the object at the point as one undo step. A package building gets
   * the same `remove` as the Delete button; a session object leaves the session.
   */
  bulldoze(host: ToolHost, point: Pt): boolean {
    const target = host.selection.pick(point);
    if (!target) {
      const plan = planTarget(host, point);
      if (!plan || !deletePlanTarget(host, plan)) return false;
      host.clearDanger();
      host.setNotice(null);
      host.refresh();
      return true;
    }
    if (target.kind === 'building' && !host.store.canEdit(target.index)) {
      warnReadOnly(host, target.index);
      return false;
    }
    host.setNotice(null);
    const session = host.store.session;
    session.beginChange();
    removeOne(host.store, target);
    session.endChange();
    host.clearDanger();
    const sel = host.selection;
    if (sel.primary && sel.same(sel.primary, target)) sel.primary = sel.group.shift() ?? null;
    sel.group = sel.group.filter(g => !sel.same(g, target));
    host.refresh();
    return true;
  }

  press(host: ToolHost, point: Pt): void {
    this.bulldoze(host, point);
  }

  move(host: ToolHost, hit: Pt | null): void {
    // The bulldozer paints what a click would remove; no building hover on top of it.
    host.setHover(-1);
    this.hoverDanger(host, hit);
  }
}
