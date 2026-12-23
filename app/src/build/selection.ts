// Selection half of the editor: what a click picks, the primary object with its group, box
// selection and the group drag that moves every target by the same travel.
import type { LayerState } from '../render/layers';
import type { CameraController } from './camera-controller';
import type { SessionStore } from './session-store';
import { pointInQuad, quadCentre, segmentDistance, type Pt } from './geometry';
import { treeSwatch } from './palette';
import { FENCE_PICK_M, type Selection as SelectionTarget } from './editor-types';

export type SelectableLayer = 'buildings' | 'trees' | 'fences';

/** The visibility layer that owns a selection target. */
export function selectionLayer(target: SelectionTarget, store: SessionStore): SelectableLayer {
  if (target.kind === 'placed') {
    if (store.treeById(target.id)) return 'trees';
    if (store.fenceById(target.id)) return 'fences';
  }
  return 'buildings';
}

export interface SelectionDeps {
  store: SessionStore;
  camera: CameraController;
  visible(): Readonly<LayerState>;
  snapPoint(point: Pt): [number, number];
  /** View-only hidden objects (H): never selectable or editable. */
  isHidden(target: SelectionTarget): boolean;
  refresh(): void;
}

export class Selection {
  /** The primary selected building or placed object; null = nothing. */
  primary: SelectionTarget | null = null;
  /** Further objects chosen together with the primary one (box select, Shift+click). */
  group: SelectionTarget[] = [];
  /** Corners of the box being dragged out, or null (drawn as a preview). */
  boxPreview: Pt[] | null = null;
  private dragOrigin = new Map<string | number, { x: number; z: number }>();

  constructor(private readonly d: SelectionDeps) {}

  /** Index of the selected base building, or -1. */
  get selected(): number {
    return this.primary?.kind === 'building' ? this.primary.index : -1;
  }

  /** Number of objects beyond the primary one. */
  get groupSize(): number {
    return this.group.length;
  }

  targetVisible(target: SelectionTarget): boolean {
    return (
      !this.d.isHidden(target) && Boolean(this.d.visible()[selectionLayer(target, this.d.store)])
    );
  }

  /** Keeps only targets whose layer is still visible (a layer was hidden). */
  retainVisible(): void {
    const remaining = this.targets().filter(s => this.targetVisible(s));
    this.primary = remaining.shift() ?? null;
    this.group = remaining;
  }

  /** What a click on the ground selects; null = nothing there. Hidden objects are skipped. */
  pick(point: Pt): SelectionTarget | null {
    const visible = this.d.visible();
    const store = this.d.store;
    if (visible.buildings) {
      const quads = store.current();
      for (let index = 0; index < quads.length; index++) {
        if (!store.ids[index] || store.isRemoved(index)) continue;
        const target: SelectionTarget = { kind: 'building', index };
        if (this.d.isHidden(target)) continue;
        if (pointInQuad(point, quads[index]!)) return target;
      }
    }
    return this.pickPlaced(point);
  }

  pickPlaced(point: Pt): SelectionTarget | null {
    const visible = this.d.visible();
    if (visible.buildings)
      for (const a of this.d.store.added) {
        const target: SelectionTarget = { kind: 'placed', id: a.id };
        if (this.d.isHidden(target)) continue;
        if (pointInQuad(point, this.d.store.addedQuad(a))) return target;
      }
    const reach = FENCE_PICK_M * Math.max(1, this.d.camera.radius / 150);
    if (visible.fences)
      for (const f of this.d.store.fences) {
        const target: SelectionTarget = { kind: 'placed', id: f.id };
        if (this.d.isHidden(target)) continue;
        for (let k = 0; k + 1 < f.pts.length; k++)
          if (segmentDistance(point, f.pts[k]!, f.pts[k + 1]!) <= reach) return target;
      }
    if (visible.trees)
      for (const t of this.d.store.trees) {
        const target: SelectionTarget = { kind: 'placed', id: t.id };
        if (this.d.isHidden(target)) continue;
        const radius = treeSwatch(t.kind)?.radius ?? 1.5;
        if (Math.hypot(point[0] - t.x, point[1] - t.z) <= radius + 0.4) return target;
      }
    return null;
  }

  /** The primary selection and its group. */
  targets(): SelectionTarget[] {
    return this.primary ? [this.primary, ...this.group] : [];
  }

  same(a: SelectionTarget, b: SelectionTarget): boolean {
    return (
      a.kind === b.kind &&
      (a.kind === 'building'
        ? a.index === (b as { index: number }).index
        : a.id === (b as { id: string }).id)
    );
  }

  /**
   * Selects. `toggle` (Shift+click) adds the object to the group or takes it out; a plain
   * selection starts a new group.
   */
  select(selection: SelectionTarget | number | null, toggle = false): void {
    const next: SelectionTarget | null =
      typeof selection === 'number'
        ? selection < 0
          ? null
          : { kind: 'building', index: selection }
        : selection;
    if (next && !this.targetVisible(next)) return;
    if (next?.kind === 'building' && !this.d.store.canEdit(next.index)) return;
    if (toggle && next && this.primary) {
      const at = this.group.findIndex(g => this.same(g, next));
      if (this.same(this.primary, next)) {
        // The primary one leaves: the first of the group takes its place.
        this.primary = this.group.shift() ?? null;
      } else if (at >= 0) this.group.splice(at, 1);
      else this.group.push(next);
    } else {
      this.primary = next;
      this.group = [];
    }
    this.d.refresh();
  }

  /** Box select: every building and tree whose centre lies in the axis-aligned box. */
  selectInBox(a: Pt, b: Pt): number {
    const minX = Math.min(a[0], b[0]);
    const maxX = Math.max(a[0], b[0]);
    const minZ = Math.min(a[1], b[1]);
    const maxZ = Math.max(a[1], b[1]);
    const inside = ([x, z]: Pt): boolean => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
    const visible = this.d.visible();
    const store = this.d.store;
    const found: SelectionTarget[] = [];
    if (visible.buildings) {
      const quads = store.current();
      store.base.forEach((_, i) => {
        if (!store.canEdit(i) || store.isRemoved(i)) return;
        const target: SelectionTarget = { kind: 'building', index: i };
        if (this.d.isHidden(target)) return;
        if (inside(quadCentre(quads[i]!))) found.push(target);
      });
    }
    if (visible.trees)
      for (const t of store.trees) {
        const target: SelectionTarget = { kind: 'placed', id: t.id };
        if (!this.d.isHidden(target) && inside([t.x, t.z])) found.push(target);
      }
    if (visible.buildings)
      for (const a of store.added) {
        const target: SelectionTarget = { kind: 'placed', id: a.id };
        if (!this.d.isHidden(target) && inside(quadCentre(store.addedQuad(a)))) found.push(target);
      }
    this.primary = found[0] ?? null;
    this.group = found.slice(1);
    this.d.refresh();
    return found.length;
  }

  /** Remembers where every movable object of the group stands before a drag. */
  beginGroupDrag(): void {
    this.dragOrigin = new Map();
    const store = this.d.store;
    for (const t of this.targets()) {
      if (t.kind === 'building') {
        const e = store.editOf(t.index);
        this.dragOrigin.set(t.index, { x: e.dx, z: e.dz });
      } else {
        const a = store.addedById(t.id);
        const tree = store.treeById(t.id);
        if (a) this.dragOrigin.set(t.id, { x: a.x, z: a.z });
        else if (tree) this.dragOrigin.set(t.id, { x: tree.x, z: tree.z });
      }
    }
  }

  /** True when the object is the primary selection or in the group. */
  isSelected(selection: SelectionTarget): boolean {
    return this.targets().some(t => this.same(t, selection));
  }

  private dragKey(t: SelectionTarget): number | string {
    return t.kind === 'building' ? t.index : t.id;
  }

  /** Every selected object except the dragged one moves by the drag's travel since the press. */
  private moveTargets(draggedKey: string | number, travelX: number, travelZ: number): void {
    const store = this.d.store;
    for (const t of this.targets()) {
      const key = this.dragKey(t);
      if (key === draggedKey) continue;
      const origin = this.dragOrigin.get(key);
      if (!origin) continue;
      if (t.kind === 'building') {
        store.session.apply(store.ids[t.index]!, {
          dx: origin.x + travelX,
          dz: origin.z + travelZ,
        });
      } else {
        const a = store.addedById(t.id);
        const tree = store.treeById(t.id);
        const x = origin.x + travelX;
        const z = origin.z + travelZ;
        if (a) store.session.upsertAdded({ ...a, x, z });
        else if (tree) store.session.upsertTree({ ...tree, x, z });
      }
    }
  }

  /** The dragged building now has the offset (dx, dz): the rest of the selection follows. One change with it. */
  groupDrag(primaryIndex: number, dx: number, dz: number): void {
    const start = this.dragOrigin.get(primaryIndex);
    this.moveTargets(primaryIndex, start ? dx - start.x : dx, start ? dz - start.z : dz);
  }

  /** The dragged placed object (building or tree) stands at its current spot: the rest follows. */
  groupDragPlaced(id: string): void {
    const now = this.d.store.addedById(id) ?? this.d.store.treeById(id);
    const start = this.dragOrigin.get(id);
    if (!now || !start) return;
    this.moveTargets(id, now.x - start.x, now.z - start.z);
  }

  /** Moves a placed object (an added building or a tree) to a ground point. */
  movePlaced(id: string, point: Pt): void {
    if (!this.targetVisible({ kind: 'placed', id })) return;
    const [x, z] = this.d.snapPoint(point);
    const store = this.d.store;
    const a = store.addedById(id);
    const t = store.treeById(id);
    if (a) store.session.upsertAdded({ ...a, x, z });
    else if (t) store.session.upsertTree({ ...t, x, z });
    this.d.refresh();
  }

  selectionCentre(): Pt {
    const s = this.primary;
    if (!s) return [0, 0];
    const store = this.d.store;
    if (s.kind === 'building') return quadCentre(store.current()[s.index]!);
    const a = store.addedById(s.id);
    if (a) return quadCentre(store.addedQuad(a));
    const t = store.treeById(s.id);
    if (t) return [t.x, t.z];
    const f = store.fenceById(s.id);
    if (f) return f.pts[Math.floor(f.pts.length / 2)]!;
    return [0, 0];
  }

  /** The selection can be turned by Q/E: a standing base building or an added one. */
  canRotate(): boolean {
    const s = this.primary;
    if (!s) return false;
    return s.kind === 'building'
      ? !this.d.store.isRemoved(s.index)
      : Boolean(this.d.store.addedById(s.id));
  }
}
