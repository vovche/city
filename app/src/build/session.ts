// Single undo boundary for every editor tool, including a policy change on a whole street.
import { CommandHistory } from './command-history';
import { serialize } from './session-file';
import {
  EMPTY_SESSION,
  normalise,
  canonical,
  cleanAdded,
  cleanFence,
  cleanTree,
  nextId,
  type EditSession,
  type BuildingEdit,
  type AddedBuilding,
  type Fence,
  type TreeEdit,
} from './session-data';
import { validRoad, validTreeArea, validZones } from './plan';

export * from './session-data';
export * from './session-file';
const UNDO_LIMIT = 50;

/** A session with one undo step per committed change (a drag commits once, on release). */
export class Session {
  private current: EditSession;
  private readonly history = new CommandHistory<EditSession>(
    state => structuredClone(state),
    (a, b) => serialize(a, '') === serialize(b, ''),
    UNDO_LIMIT,
  );

  constructor(initial: EditSession = EMPTY_SESSION) {
    this.current = normalise(initial);
  }

  get value(): EditSession {
    return this.current;
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  /** A change is open (beginChange without endChange): a held key must not restart it. */
  get inChange(): boolean {
    return this.history.inChange;
  }

  editOf(id: string): BuildingEdit | undefined {
    return this.current.buildings.find(b => b.id === id);
  }

  /** Remembers the state; `endChange` keeps it as an undo step only if something changed. */
  beginChange(): void {
    // A change already open keeps its original snapshot: overwriting it would make Ctrl+Z undo the wrong step.
    this.history.begin(this.current);
  }

  /** Drops the open change and puts the session back as `beginChange` found it. */
  cancelChange(): void {
    const snapshot = this.history.cancel();
    if (snapshot) this.current = snapshot;
  }

  endChange(): boolean {
    return this.history.end(this.current);
  }

  /** Sets one building's edit (undefined field = unchanged, `remove` toggles deletion). */
  apply(id: string, change: Partial<BuildingEdit>): void {
    const index = this.current.buildings.findIndex(b => b.id === id);
    const next: BuildingEdit = {
      dx: 0,
      dz: 0,
      yaw: 0,
      ...(index >= 0 ? this.current.buildings[index] : {}),
      ...change,
      id,
    };
    const clean = canonical(next);
    const buildings = [...this.current.buildings];
    if (clean) {
      if (index >= 0) buildings[index] = clean;
      else buildings.push(clean);
    } else if (index >= 0) buildings.splice(index, 1);
    this.current = normalise({ ...this.current, buildings });
  }

  /** Replaces the whole session; the previous one stays one undo step back. */
  replace(next: EditSession): void {
    this.history.checkpoint(this.current);
    this.current = normalise(next);
  }

  /** Brings back the last undone change; false when there is none. */
  redo(): boolean {
    const next = this.history.redo(this.current);
    if (!next) return false;
    this.current = next;
    return true;
  }

  // WT-136 shares an ID space across all four original sections. Imported tree
  // and fence IDs are arbitrary strings and need not have the usual prefix.
  private nextObjectId(prefix: string, reserved: readonly string[] = []): string {
    const { buildings, added, fences, trees, treeAreas } = this.current;
    return nextId(
      [...buildings, ...added, ...fences, ...trees, ...(treeAreas ?? [])]
        .map(o => o.id)
        .concat(reserved),
      prefix,
    );
  }
  nextAddedId(): string {
    return this.nextObjectId('edit');
  }
  nextFenceId(): string {
    return this.nextObjectId('f');
  }
  nextTreeId(reserved: readonly string[] = []): string {
    return this.nextObjectId('t', reserved);
  }

  /** All ways of a street or one vertex drag commit together. Never keep a partial update. */
  setPlan(patch: Pick<EditSession, 'roads' | 'zones' | 'treeAreas'>): boolean {
    if (this.inChange) return false;
    const unique = (rows: readonly { id: string }[]) =>
      new Set(rows.map(r => r.id)).size === rows.length;
    if (patch.roads && (!unique(patch.roads) || !patch.roads.every(validRoad))) return false;
    if (patch.zones && (!unique(patch.zones) || !validZones(patch.zones))) return false;
    if (patch.treeAreas) {
      const { buildings, added, fences, trees } = this.current;
      if (
        !patch.treeAreas.every(validTreeArea) ||
        !unique([...buildings, ...added, ...fences, ...trees, ...patch.treeAreas])
      )
        return false;
    }
    this.beginChange();
    this.current = normalise({ ...this.current, ...patch });
    return this.endChange();
  }

  /** Adds or replaces an added building (matched by id); an unpaintable one is dropped. */
  upsertAdded(raw: AddedBuilding): void {
    const clean = cleanAdded(raw);
    const added = this.current.added.filter(a => a.id !== raw.id);
    if (clean) added.push(clean);
    this.current = normalise({ ...this.current, added });
  }

  upsertFence(raw: Fence): void {
    const clean = cleanFence(raw);
    const fences = this.current.fences.filter(f => f.id !== raw.id);
    if (clean) fences.push(clean);
    this.current = normalise({ ...this.current, fences });
  }

  upsertTree(raw: TreeEdit): void {
    const clean = cleanTree(raw);
    const trees = this.current.trees.filter(t => t.id !== raw.id);
    if (clean) trees.push(clean);
    this.current = normalise({ ...this.current, trees });
  }

  /** Deletes anything the session itself added; unknown ids change nothing. */
  removePlaced(id: string): boolean {
    const before = this.current;
    const current = {
      ...before,
      buildings: before.buildings.filter(b => b.id !== id),
      added: before.added.filter(a => a.id !== id),
      fences: before.fences.filter(f => f.id !== id),
      trees: before.trees.filter(t => t.id !== id),
    };
    if (
      current.buildings.length === before.buildings.length &&
      current.added.length === before.added.length &&
      current.fences.length === before.fences.length &&
      current.trees.length === before.trees.length
    )
      return false;
    this.current = normalise(current);
    return true;
  }

  undo(): boolean {
    // An open change (a held Q, a drag) becomes its own step first, so undo takes back that very step.
    const previous = this.history.undo(this.current);
    if (!previous) return false;
    this.current = previous;
    return true;
  }
}
