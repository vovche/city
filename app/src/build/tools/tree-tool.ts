// Tree tool: plants one tree per click and a spaced run while the button is held.
import type { Gestures } from '../edit-gestures';
import type { Pt } from '../geometry';
import { TREE_SPACING_M } from '../editor-types';
import type { EditorTool, ToolHost } from './types';
import { hoverBuilding } from './hover';

export class TreeTool implements EditorTool {
  readonly id = 'tree' as const;
  lastTree: Pt | null = null;

  get drafting(): boolean {
    return false;
  }

  /** Tree tool, click (or a drag step): plants one; false when too close to the last one. */
  plantTree(host: ToolHost, point: Pt): boolean {
    if (!host.canPlace('trees')) return false;
    const [x, z] = host.snapPoint(point);
    const last = this.lastTree;
    this.lastTree = [x, z];
    if (last && Math.hypot(x - last[0], z - last[1]) < TREE_SPACING_M) return false;
    const session = host.store.session;
    const id = session.nextTreeId();
    session.beginChange();
    session.upsertTree({ id, op: 'add', x, z, kind: host.options.tree });
    session.endChange();
    host.selection.primary = { kind: 'placed', id };
    host.refresh();
    return true;
  }

  /** A new press on the tree tool starts a new run, wherever the last tree went. */
  treeRunStart(): void {
    this.lastTree = null;
  }

  press(host: ToolHost, point: Pt, _event: PointerEvent, g: Gestures): void {
    this.treeRunStart();
    g.treeRun = true;
    this.plantTree(host, point);
  }

  move(host: ToolHost, hit: Pt | null, _event: PointerEvent, g: Gestures): void {
    hoverBuilding(host, hit);
    if (g.treeRun && hit) this.plantTree(host, hit);
  }

  cancel(): void {
    this.lastTree = null;
  }
}
