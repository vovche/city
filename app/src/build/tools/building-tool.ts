// Building tool: places a new session building by dragging its long axis from the press point.
import type { Pt } from '../geometry';
import { DRAG_MIN_M, type Selection as SelectionTarget } from '../editor-types';
import type { AddedBuilding } from '../session';
import type { EditorTool, ToolHost } from './types';
import { hoverBuilding } from './hover';

export class BuildingTool implements EditorTool {
  readonly id = 'building' as const;
  /** New building being dragged out; null = not placing. */
  buildingDraft: AddedBuilding | null = null;
  buildingOrigin: Pt | null = null;

  get drafting(): boolean {
    return this.buildingDraft !== null;
  }

  /** Building tool, press: a draft at the point; a drag to `dragBuilding` sets its length and turn. */
  startBuilding(host: ToolHost, point: Pt): void {
    if (!host.canPlace('buildings')) return;
    const [x, z] = host.snapPoint(point);
    const options = host.options;
    this.buildingOrigin = [x, z];
    this.buildingDraft = {
      id: host.store.session.nextAddedId(),
      x,
      z,
      yaw: options.yaw,
      length: options.length,
      width: options.width,
      levels: options.levels,
      wall: options.wall,
      roof: options.roof,
    };
    host.setHint('Тягніть — довжина й напрямок · відпустіть — поставити');
    host.refresh();
  }

  dragBuilding(host: ToolHost, point: Pt): void {
    const d = this.buildingDraft;
    const origin = this.buildingOrigin;
    if (!d || !origin) return;
    const [x, z] = host.snapPoint(point);
    const dx = x - origin[0];
    const dz = z - origin[1];
    const length = Math.hypot(dx, dz);
    // The origin is one end of the long axis: the centre sits half way to the pointer.
    const yaw = length >= 1 ? Math.atan2(-dz, dx) : d.yaw;
    this.buildingDraft =
      length >= DRAG_MIN_M
        ? { ...d, x: origin[0] + dx / 2, z: origin[1] + dz / 2, yaw, length: Math.max(length, 4) }
        : { ...d };
    host.refresh();
  }

  /** Building tool, release: the draft joins the session (one undo step) and is selected. */
  endBuilding(host: ToolHost): void {
    const d = this.buildingDraft;
    this.buildingDraft = null;
    this.buildingOrigin = null;
    host.setHint(null);
    if (!d) return;
    const session = host.store.session;
    session.beginChange();
    session.upsertAdded(d);
    session.endChange();
    const selected: SelectionTarget = { kind: 'placed', id: d.id };
    host.selection.primary = selected;
    host.refresh();
  }

  press(host: ToolHost, point: Pt): void {
    this.startBuilding(host, point);
  }

  move(host: ToolHost, hit: Pt | null): void {
    hoverBuilding(host, hit);
    if (this.buildingDraft && hit) this.dragBuilding(host, hit);
  }

  release(host: ToolHost, event: PointerEvent): void {
    if (event.type === 'pointercancel') {
      this.cancel();
      host.setHint(null);
      host.refresh();
      return;
    }
    if (event.button !== 0) return;
    this.endBuilding(host);
  }

  cancel(): void {
    this.buildingDraft = null;
    this.buildingOrigin = null;
  }
}
