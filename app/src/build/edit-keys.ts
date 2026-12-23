// Keyboard half of the editor input: the keys the editor owns, categories on 1-6, history, save,
// rotate, nudge. While the editor is open it owns these keys: walking and flying never see them.
import type { Editor } from './editor';
import { categoryForKey } from './categories';
import { modalOpen } from '../ui/escape';
import type { Gestures } from './edit-gestures';

export const EDIT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyZ',
  'KeyY',
  'KeyC',
  'Delete',
  'Backspace',
  'Escape',
  'KeyR',
  'KeyG',
  'KeyF',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Enter',
  'NumpadEnter',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyH',
  'F1',
  'F2',
  'F3',
  'F4',
]);

export const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);

export interface KeyHandlers {
  onKeyDown(e: KeyboardEvent): void;
  onKeyUp(e: KeyboardEvent): void;
}

export function createKeyHandlers(editor: Editor, g: Gestures, keys: Set<string>): KeyHandlers {
  const onKeyDown = (e: KeyboardEvent): void => {
    // The dashboard and the city map own the keyboard while they cover the editor.
    if (modalOpen() || isTyping(e.target) || !EDIT_KEYS.has(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (editor.saveWindowOpen) {
      if (e.code === 'Escape') editor.cancelSave();
      return;
    }
    const history = (e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || e.code === 'KeyZ');
    if (history) {
      // History does not run in the middle of a pointer gesture: its change is still open.
      if (g.drag || g.placedDrag || g.box) return;
      return e.code === 'KeyY' || e.shiftKey ? editor.redo() : editor.undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
      if (!editor.drafting) editor.requestSave();
      return;
    }
    keys.add(e.code);
    if (e.code === 'F1' || e.code === 'F2' || e.code === 'F3' || e.code === 'F4') {
      editor.goBookmark(
        e.code === 'F1'
          ? 'map'
          : e.code === 'F2'
            ? 'district'
            : e.code === 'F3'
              ? 'quarter'
              : 'street',
      );
      return;
    }
    if (e.code === 'KeyH') {
      if (g.drag || g.placedDrag || g.box || g.pendingSelect || g.turning) return;
      if (e.altKey) editor.showAllHidden();
      else editor.hideUnderCursor(g.hoverPoint);
      return;
    }
    const category = categoryForKey(e.key);
    if (category) {
      editor.setCategory(category.id);
      return;
    }
    if (editor.tools.keyDown(e)) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') return;
    if (e.code === 'Delete' || e.code === 'Backspace') editor.removeSelected();
    else if (e.code === 'Escape') {
      if (editor.drafting) editor.cancelDrafts();
      else editor.select(null);
    } else if (e.code === 'KeyR') editor.rotateStep(e.shiftKey ? -1 : 1);
    else if (e.code === 'KeyG') editor.toggleSnap();
    else if (e.code === 'KeyF') editor.focusSelected();
    else if (e.code === 'ArrowUp') editor.nudge(0, e.shiftKey ? -5 : -1);
    else if (e.code === 'ArrowDown') editor.nudge(0, e.shiftKey ? 5 : 1);
    else if (e.code === 'ArrowLeft') editor.nudge(e.shiftKey ? -5 : -1, 0);
    else if (e.code === 'ArrowRight') editor.nudge(e.shiftKey ? 5 : 1, 0);
    else if ((e.code === 'KeyQ' || e.code === 'KeyE') && editor.canRotate()) {
      // Only a change opened here is closed on keyup; a drag's change stays the drag's.
      if (!editor.session.inChange) {
        editor.session.beginChange();
        g.turning = true;
      }
    }
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (!EDIT_KEYS.has(e.code)) return;
    e.stopImmediatePropagation();
    keys.delete(e.code);
    if (g.turning && !keys.has('KeyQ') && !keys.has('KeyE')) {
      editor.session.endChange();
      g.turning = false;
    }
  };
  return { onKeyDown, onKeyUp };
}
