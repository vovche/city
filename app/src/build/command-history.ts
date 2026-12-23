// Undo/redo history of a session state: one open change between `begin` and `end`, committed
// snapshots on the undo stack, and the opposite snapshots on the redo stack. The state itself
// stays with its owner; this class only stores clones and tells which state comes next.
export class CommandHistory<T> {
  private readonly undoStack: T[] = [];
  private readonly redoStack: T[] = [];
  private snapshot: T | null = null;

  constructor(
    private readonly clone: (state: T) => T,
    private readonly same: (a: T, b: T) => boolean,
    private readonly limit = Infinity,
  ) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** A change is open (begin without end): a held key must not restart it. */
  get inChange(): boolean {
    return this.snapshot !== null;
  }

  /** Remembers the state; another `begin` keeps the original snapshot. */
  begin(current: T): void {
    if (this.snapshot) return;
    this.snapshot = this.clone(current);
  }

  /** Drops the open change and returns the state to restore; null when none was open. */
  cancel(): T | null {
    if (!this.snapshot) return null;
    const snapshot = this.snapshot;
    this.snapshot = null;
    return snapshot;
  }

  /** Closes the open change; it becomes an undo step only when the state really changed. */
  end(current: T): boolean {
    if (!this.snapshot) return false;
    const before = this.snapshot;
    this.snapshot = null;
    if (this.same(before, current)) return false;
    this.push(before);
    return true;
  }

  /** Records the current state as a step before it is replaced from outside (opening a file). */
  checkpoint(current: T): void {
    this.push(this.clone(current));
  }

  /** An open change becomes its own step first; returns the state before the last step. */
  undo(current: T): T | null {
    this.end(current);
    const previous = this.undoStack.pop();
    if (previous === undefined) return null;
    this.redoStack.push(this.clone(current));
    return previous;
  }

  redo(current: T): T | null {
    this.end(current);
    const next = this.redoStack.pop();
    if (next === undefined) return null;
    this.undoStack.push(this.clone(current));
    return next;
  }

  private push(previous: T): void {
    // A new change leaves nowhere to redo into.
    this.redoStack.length = 0;
    this.undoStack.push(previous);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
  }
}
