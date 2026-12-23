// Fence tool: draws a polyline on the ground; Enter/right click finishes, Backspace drops a point.
import type { Pt } from '../geometry';
import type { Fence } from '../session';
import type { EditorTool, ToolHost } from './types';

const FENCE_HINT =
  'ЛКМ — наступна точка · Enter/ПКМ — завершити · Backspace — прибрати точку · Esc — скасувати';

export class FenceTool implements EditorTool {
  readonly id = 'fence' as const;
  /** Fence being drawn: points so far; null = not drawing. */
  fenceDraft: Fence | null = null;
  fenceCursor: Pt | null = null;

  get drafting(): boolean {
    return this.fenceDraft !== null;
  }

  fenceAddPoint(host: ToolHost, point: Pt): void {
    if (!host.canPlace('fences')) return;
    const p = host.snapPoint(point);
    if (!this.fenceDraft) {
      this.fenceDraft = {
        id: host.store.session.nextFenceId(),
        pts: [p],
        type: host.options.fence,
        height: host.options.fenceHeight,
      };
    } else {
      const last = this.fenceDraft.pts[this.fenceDraft.pts.length - 1]!;
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.5) return;
      this.fenceDraft = { ...this.fenceDraft, pts: [...this.fenceDraft.pts, p] };
    }
    host.setHint(FENCE_HINT);
    host.refresh();
  }

  fenceUndoPoint(host: ToolHost): void {
    const d = this.fenceDraft;
    if (!d) return;
    if (d.pts.length <= 1) this.fenceCancel(host);
    else {
      this.fenceDraft = { ...d, pts: d.pts.slice(0, -1) };
      host.refresh();
    }
  }

  /** Ends the run; it joins the session when it has at least two points. */
  fenceFinish(host: ToolHost): void {
    const d = this.fenceDraft;
    this.fenceDraft = null;
    this.fenceCursor = null;
    host.setHint(null);
    if (d && d.pts.length >= 2) {
      const session = host.store.session;
      session.beginChange();
      session.upsertFence(d);
      session.endChange();
      host.selection.primary = { kind: 'placed', id: d.id };
    }
    host.refresh();
  }

  fenceCancel(host: ToolHost): void {
    this.fenceDraft = null;
    this.fenceCursor = null;
    host.setHint(null);
    host.refresh();
  }

  fencePreview(host: ToolHost, point: Pt | null): void {
    this.fenceCursor = point ? host.snapPoint(point) : null;
    host.refresh();
  }

  press(host: ToolHost, point: Pt): void {
    this.fenceAddPoint(host, point);
  }

  move(host: ToolHost, hit: Pt | null): void {
    this.fencePreview(host, hit);
  }

  rightClick(host: ToolHost, event: PointerEvent): boolean {
    if (event.button !== 2 || event.altKey || !this.fenceDraft) return false;
    this.fenceFinish(host);
    return true;
  }

  keyDown(host: ToolHost, event: KeyboardEvent): boolean {
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (this.fenceDraft) this.fenceFinish(host);
      return true;
    }
    if (event.code === 'Backspace' && this.fenceDraft) {
      this.fenceUndoPoint(host);
      return true;
    }
    return false;
  }

  cancel(): void {
    this.fenceDraft = null;
    this.fenceCursor = null;
  }
}
