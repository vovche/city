// State of the pointer and key gestures that are in progress (a drag, a box, a held Q/E). One
// object is shared by the pointer handler, the key handler and the blur reset of `edit-input.ts`.
import type { Issue } from './issues';
import type { Session } from './session';
import { CLICK_PX, type Tool, type Selection as SelectionTarget } from './editor-types';

/** Finish a building drag: a jitter under CLICK_PX cancels, a real move keeps one undo step. */
export function finishDrag(session: Session, drag: NonNullable<Gestures['drag']>): void {
  if (drag.travelled < CLICK_PX) session.cancelChange();
  else session.endChange();
}

export class Gestures {
  drag: {
    index: number;
    /** Ground point under the pointer at the press. */
    pressX: number;
    pressZ: number;
    /** Where the building's centre stood at the press, edit included. */
    startX: number;
    startZ: number;
    /** The building's own dx/dz at the press: the drag adds to it, never replaces it. */
    originDx: number;
    originDz: number;
    x0: number;
    y0: number;
    travelled: number;
  } | null = null;
  /** A press on a member of a selected group: a click selects it alone, a drag moves the group. */
  pendingSelect: {
    selection: SelectionTarget;
    x0: number;
    y0: number;
    travelled: number;
  } | null = null;
  marker: { x: number; y: number; id: number; issue: Issue } | null = null;
  sample: { x: number; y: number; id: number; tool: Tool } | null = null;
  look: [number, number] | null = null;
  pan: [number, number] | null = null;
  /** A placed object (an added building or a tree) dragged in the select tool. */
  placedDrag: { id: string; grabX: number; grabZ: number } | null = null;
  /** The tree tool paints a run while the button is held. */
  treeRun = false;
  hoverPoint: [number, number] | null = null;
  /** Shift + drag on empty ground: the box the group is selected in. */
  box: { a: [number, number]; start: boolean } | null = null;
  /** Q/E held on a selected building: one undo step for the whole turn. */
  turning = false;
}

/** Corners of the axis-aligned box between two ground points. */
export function boxCorners(
  a: readonly [number, number],
  b: readonly [number, number],
): [number, number][] {
  const minX = Math.min(a[0], b[0]);
  const maxX = Math.max(a[0], b[0]);
  const minZ = Math.min(a[1], b[1]);
  const maxZ = Math.max(a[1], b[1]);
  return [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ];
}
