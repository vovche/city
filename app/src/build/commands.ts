// Commands on the selection: properties, move, turn, remove, snap and camera focus. Each one is a
// plain method of a collaborator object; the editor facade exposes the same names.
import { quadSize } from './geometry';
import { clamp, type AddedBuilding, type BuildingEdit, type Fence, type TreeEdit } from './session';
import type { CameraController } from './camera-controller';
import type { Selection } from './selection';
import type { SessionStore } from './session-store';
import type { Selection as SelectionTarget } from './editor-types';

/** Deletes a package building through `remove`, or a session object from the session. */
export function removeOne(store: SessionStore, s: SelectionTarget): void {
  // A deleted base building comes back: dropping the flag restores the outline.
  if (s.kind === 'building')
    store.session.apply(store.ids[s.index]!, {
      remove: store.isRemoved(s.index) ? undefined : true,
    });
  else store.session.removePlaced(s.id);
}

export interface CommandDeps {
  store: SessionStore;
  selection: Selection;
  camera: CameraController;
  getSnap(): boolean;
  setSnap(on: boolean): void;
  setNotice(text: string | null): void;
  refresh(): void;
}

export class Commands {
  constructor(private readonly d: CommandDeps) {}

  /** Base building: the move and the turn go back to the world's own. */
  resetTransform(): void {
    const s = this.d.selection.primary;
    if (s?.kind !== 'building') return;
    this.change(session => {
      session.apply(this.d.store.ids[s.index]!, { dx: 0, dz: 0, yaw: 0 });
    });
  }

  /** Base building: the size multipliers go back to 1. */
  resetSize(): void {
    const s = this.d.selection.primary;
    if (s?.kind !== 'building') return;
    this.change(session => {
      session.apply(this.d.store.ids[s.index]!, { length: 1, width: 1 });
    });
  }

  /** Base building: new long and short side in metres (the panel's sliders). */
  setBaseSize(index: number, lengthM: number, widthM: number): void {
    const size = quadSize(this.d.store.base[index]!);
    this.change(session => {
      session.apply(this.d.store.ids[index]!, {
        length: clamp(lengthM / size.length, 0.5, 2),
        width: clamp(widthM / size.width, 0.5, 2),
      });
    });
  }

  /** Sets a wall or roof colour of the selection; `null` returns to the world's own. */
  setColour(field: 'wall' | 'roof', name: string | null): void {
    const s = this.d.selection.primary;
    if (!s) return;
    this.change(session => {
      // A cleared colour leaves the file: the session drops a name outside the palette.
      if (s.kind === 'building')
        session.apply(this.d.store.ids[s.index]!, {
          [field]: name ?? '',
        } as Partial<BuildingEdit>);
      else {
        const a = this.d.store.addedById(s.id);
        if (a && name) session.upsertAdded({ ...a, [field]: name });
      }
    });
  }

  /** Added building: any field of the panel (size, storeys, position). */
  patchAdded(id: string, patch: Partial<Omit<AddedBuilding, 'id'>>): void {
    const a = this.d.store.addedById(id);
    if (!a) return;
    this.change(session => session.upsertAdded({ ...a, ...patch }));
  }

  patchFence(id: string, patch: Partial<Omit<Fence, 'id' | 'pts'>>): void {
    const f = this.d.store.fenceById(id);
    if (!f) return;
    this.change(session => session.upsertFence({ ...f, ...patch }));
  }

  patchTree(id: string, patch: Partial<Omit<TreeEdit, 'id' | 'op'>>): void {
    const t = this.d.store.treeById(id);
    if (!t) return;
    this.change(session => session.upsertTree({ ...t, ...patch }));
  }

  /** Moves the selected building by a fixed step (arrow keys); one undo step per press. */
  nudge(dx: number, dz: number): void {
    if (!this.d.selection.primary) return;
    this.change(() => {
      for (const s of this.d.selection.targets()) this.shiftOne(s, dx, dz);
    });
  }

  private shiftOne(s: SelectionTarget, dx: number, dz: number): void {
    const store = this.d.store;
    if (s.kind === 'building') {
      if (store.isRemoved(s.index)) return;
      const edit = store.editOf(s.index);
      store.session.apply(store.ids[s.index]!, { dx: edit.dx + dx, dz: edit.dz + dz });
    } else {
      const a = store.addedById(s.id);
      if (a) store.session.upsertAdded({ ...a, x: a.x + dx, z: a.z + dz });
      else {
        const t = store.treeById(s.id);
        if (t) store.session.upsertTree({ ...t, x: t.x + dx, z: t.z + dz });
      }
    }
  }

  /** Turns the selected building by 15 degrees (R; Shift+R the other way). */
  rotateStep(sign: number): void {
    if (!this.d.selection.primary) return;
    this.change(() => {
      for (const s of this.d.selection.targets()) this.turnOne(s, (sign * Math.PI) / 12);
    });
  }

  /** Turns one object about its own centre (buildings only; trees have no axis). */
  private turnOne(s: SelectionTarget, delta: number): void {
    const store = this.d.store;
    if (s.kind === 'building') {
      if (!store.isRemoved(s.index))
        store.session.apply(store.ids[s.index]!, { yaw: store.editOf(s.index).yaw + delta });
    } else {
      const a = store.addedById(s.id);
      if (a) store.session.upsertAdded({ ...a, yaw: a.yaw + delta });
    }
  }

  toggleSnap(): boolean {
    const snap = !this.d.getSnap();
    this.d.setSnap(snap);
    this.d.setNotice(snap ? 'Привʼязка до сітки 1 м: увімкнена.' : 'Привʼязка до сітки: вимкнена.');
    this.d.refresh();
    return snap;
  }

  /** Centres the camera on the selected building, keeping the current altitude. */
  focusSelected(): void {
    if (!this.d.selection.primary) return;
    const [cx, cz] = this.d.selection.selectionCentre();
    this.d.camera.focus(cx, cz);
  }

  /** Extra rotation of the selected buildings (a held key). */
  rotate(delta: number): void {
    if (!this.d.selection.primary) return;
    // A held key repeats this every frame: the first call opens the change, the rest join it.
    if (!this.d.store.session.inChange) this.d.store.session.beginChange();
    for (const s of this.d.selection.targets()) this.turnOne(s, delta);
    this.d.refresh();
  }

  removeSelected(): void {
    const selection = this.d.selection;
    if (!selection.primary) return;
    this.change(() => {
      for (const s of selection.targets()) removeOne(this.d.store, s);
    });
    selection.group = selection.group.filter(
      s =>
        s.kind === 'building' ||
        Boolean(this.d.store.addedById(s.id) ?? this.d.store.treeById(s.id)),
    );
    this.d.refresh();
  }

  /** Ends the rotation held since the last key press. */
  endRotate(): void {
    this.d.store.session.endChange();
    this.d.refresh();
  }

  /** Runs one commit as a single undo step and refreshes the view. */
  private change(apply: (session: SessionStore['session']) => void): void {
    this.d.store.session.beginChange();
    apply(this.d.store.session);
    this.d.store.session.endChange();
    this.d.refresh();
  }
}
