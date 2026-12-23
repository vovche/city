// File half of the editor: the confirmed session download, opening a session file, and undo/redo
// with the selection and drafts that a history step takes away.
import type { RoadConflict } from './roads';
import type { Selection } from './selection';
import type { SessionStore } from './session-store';
import type { ToolManager } from './tool-manager';
import { hashMismatch, parseEdits, serialize, unknownIds } from './session';
import { isEmptySession } from './review';
import { EDIT_FILE_NAME, type SaveResult, type Selection as SelectionTarget } from './editor-types';

/** Hard-coded password required before the editor downloads a session file. */
export const SAVE_PASSWORD = '1986';

export function savePasswordValid(password: string): boolean {
  return password === SAVE_PASSWORD;
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export interface FileDeps {
  store: SessionStore;
  selection: Selection;
  tools: ToolManager;
  conflicts(): ReadonlyMap<string, RoadConflict>;
  /** Called after undo/redo/import so view-only state can forget removed objects. */
  onSessionChange?(): void;
  refresh(): void;
}

export class FileController {
  /** The save window is open: the operator reads what goes into the file and confirms. */
  saveReview = false;
  private readId = 0;

  constructor(private readonly d: FileDeps) {}

  /** Opens the save window; nothing is written until `confirmSave`. */
  requestSave(): void {
    if (this.d.tools.drafting || this.d.store.session.inChange) return;
    const store = this.d.store;
    const { roads, zones, treeAreas } = store.session.value;
    if ((roads?.length || zones?.length || treeAreas?.length) && !parseEdits(store.fileText())) {
      this.d.tools.setNotice(
        'Збереження v2 неможливе. Перевірте типи парканів, відстані між точками й ідентифікатори об’єктів зі старого файла.',
      );
      this.d.refresh();
      return;
    }
    this.saveReview = true;
    this.d.tools.setNotice(null);
    this.d.refresh();
  }

  cancelSave(): void {
    this.saveReview = false;
    this.d.refresh();
  }

  /** Download the complete session after the owner reviews it. */
  confirmSave(password: string): SaveResult {
    if (!this.saveReview) return 'inactive';
    if (!savePasswordValid(password)) return 'bad-password';
    if (
      this.d.conflicts().size > 0 &&
      !window.confirm(
        `Будинків на проїжджій частині: ${this.d.conflicts().size}. Усе одно зберегти файл?`,
      )
    )
      return 'cancelled';
    const text = this.d.store.fileText();
    download(EDIT_FILE_NAME, text);
    this.d.store.savedText = text;
    this.saveReview = false;
    this.d.tools.setNotice(`Файл ${EDIT_FILE_NAME} збережено на цьому пристрої.`);
    this.d.refresh();
    return 'saved';
  }

  redo(): void {
    if (!this.d.store.session.redo()) return;
    this.afterHistory();
  }

  /** Drops a selection that the history step took away. */
  private afterHistory(): void {
    this.d.tools.cancelDrafts();
    this.d.tools.setNotice(null);
    this.d.onSessionChange?.();
    // A base building stays selectable as long as the package has it (with or without an edit);
    // a placed object exists only while the session holds it.
    const store = this.d.store;
    const live = (s: SelectionTarget): boolean =>
      s.kind === 'building'
        ? Boolean(store.ids[s.index])
        : Boolean(store.addedById(s.id) ?? store.fenceById(s.id) ?? store.treeById(s.id));
    const selection = this.d.selection;
    selection.group = selection.group.filter(live);
    if (selection.primary && !live(selection.primary)) selection.primary = null;
    this.d.refresh();
  }

  undo(): void {
    if (!this.d.store.session.undo()) return;
    this.afterHistory();
  }

  dispose(): void {
    this.readId++;
  }

  private problem(message: string): void {
    this.d.tools.setNotice(message);
    this.d.refresh();
  }

  async importFile(file: File): Promise<void> {
    const id = ++this.readId;
    const { store, tools, selection } = this.d;
    const before = store.session.value;
    let text: string;
    try {
      text = await file.text();
    } catch {
      if (id === this.readId) this.problem('Не вдалося прочитати файл. Відкрийте його ще раз.');
      return;
    }
    if (id !== this.readId) return;
    if (before !== store.session.value || store.session.inChange || this.saveReview)
      return this.problem('Під час читання сесію змінено. Завершіть дію та відкрийте файл знову.');
    const parsed = parseEdits(text);
    if (!parsed)
      return this.problem(
        'Файл не розпізнано. Очікувався bell-okhtyrka.edits версії 1 або 2. Перевірте поля, ідентифікатори й межі зон.',
      );
    // The file used to bake this very package names its previous base. Accept
    // that known overlay only, after checking the complete set of records.
    if (
      hashMismatch(parsed, store.fileWorldHash) &&
      (isEmptySession(store.applied) ||
        !parseEdits(text, true) ||
        serialize(store.applied, '') !== serialize(parsed.session, ''))
    )
      return this.problem('Файл зроблено на іншому пакеті світу (інший base.worldHash).');
    store.session.replace(parsed.session);
    store.savedText = store.fileText();
    selection.primary = null;
    selection.group = [];
    tools.cancelDrafts();
    this.d.onSessionChange?.();
    const known = new Set(store.ids.filter((item): item is string => item !== null));
    for (const row of store.applied.buildings) if (row.remove) known.add(row.id);
    const unknown = unknownIds(parsed.session, known);
    tools.setNotice(unknown.length ? `Будинків без збігу в пакеті: ${unknown.length}.` : null);
    this.d.refresh();
  }
}
