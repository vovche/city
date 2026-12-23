// Keyboard and pointer of the city editor. While the editor is open it owns the keyboard and the
// canvas pointer: the walking input and the fly camera (which locks the pointer on click) never
// see them, so the editor's keys cannot start a car or fire a tool. The halves live in
// `edit-pointer.ts` and `edit-keys.ts`; they share the gestures in progress.
import type { RtsCamera } from './rts-camera';
import type { Editor } from './editor';
import { finishDrag, Gestures } from './edit-gestures';
import { selectionLayer } from './selection';
import { createKeyHandlers } from './edit-keys';
import { createPointerHandler } from './edit-pointer';

type GestureLayer = 'buildings' | 'trees' | 'fences';

/** Canvas events swallowed whole; the mouse ones are the compatibility events of the pointers. */
const CANVAS_EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'mousedown',
  'mouseup',
  'click',
  'contextmenu',
] as const;

export interface EditInput {
  /** Keyboard codes held right now. */
  keys: ReadonlySet<string>;
  detach(): void;
}

export function attachEditInput(
  canvas: HTMLCanvasElement,
  _rts: RtsCamera,
  editor: Editor,
): EditInput {
  const keys = new Set<string>();
  const g = new Gestures();
  const onCanvas = createPointerHandler(canvas, editor, g);
  const { onKeyDown, onKeyUp } = createKeyHandlers(editor, g, keys);
  const onBlur = (): void => {
    keys.clear();
    // Losing focus ends every gesture; each one leaves its undo step behind.
    if (g.turning || g.drag || g.placedDrag || g.box) editor.session.endChange();
    editor.tools.zone.abortDrag();
    editor.tools.brush.cancel();
    g.turning = false;
    g.drag = null;
    g.pendingSelect = null;
    g.box = null;
    editor.boxPreview = null;
    g.placedDrag = null;
    g.treeRun = false;
    g.hoverPoint = null;
    g.pan = null;
    g.look = null;
    g.sample = null;
    g.marker = null;
    if (editor.tools.buildingDraft) {
      editor.tools.building.cancel();
      editor.tools.setHint(null);
    }
    editor.refresh();
  };
  editor.stopGesture = hidden => {
    const off = new Set<GestureLayer>(hidden);
    let refresh = false;
    if (g.drag && off.has('buildings')) {
      finishDrag(editor.session, g.drag);
      g.drag = null;
      refresh = true;
    }
    if (
      g.placedDrag &&
      off.has(selectionLayer({ kind: 'placed', id: g.placedDrag.id }, editor.store))
    ) {
      editor.session.endChange();
      g.placedDrag = null;
      refresh = true;
    }
    if (g.pendingSelect && off.has(selectionLayer(g.pendingSelect.selection, editor.store))) {
      g.pendingSelect = null;
      refresh = true;
    }
    if (g.box && (off.has('buildings') || off.has('trees'))) {
      editor.session.cancelChange();
      g.box = null;
      editor.boxPreview = null;
      refresh = true;
    }
    if (g.turning && editor.selection && off.has(selectionLayer(editor.selection, editor.store))) {
      editor.session.endChange();
      g.turning = false;
      refresh = true;
    }
    if (g.treeRun && off.has('trees')) {
      g.treeRun = false;
      refresh = true;
    }
    if (refresh) editor.refresh();
  };
  const onWheel = (e: WheelEvent): void => {
    if (e.target !== canvas) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    editor.camera.zoom(Math.sign(e.deltaY), e.clientX, e.clientY);
  };

  for (const type of CANVAS_EVENTS) document.addEventListener(type, onCanvas, true);
  document.addEventListener('wheel', onWheel, { capture: true, passive: false });
  addEventListener('keydown', onKeyDown, true);
  addEventListener('keyup', onKeyUp, true);
  addEventListener('blur', onBlur);
  return {
    keys,
    detach() {
      editor.stopGesture = undefined;
      for (const type of CANVAS_EVENTS) document.removeEventListener(type, onCanvas, true);
      document.removeEventListener('wheel', onWheel, true);
      removeEventListener('keydown', onKeyDown, true);
      removeEventListener('keyup', onKeyUp, true);
      removeEventListener('blur', onBlur);
    },
  };
}
