import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Editor } from '../../src/build/editor';
import { attachEditInput, type EditInput } from '../../src/build/edit-input';
import { ROOFS, WALLS } from '../../src/build/palette';
import type { RtsCamera } from '../../src/build/rts-camera';

// Regressions for W2-E1 (H4, H5, M4, M5, M8), driven through the production input layer with
// pointer and key events. There is no DOM in bun: a minimal event bus stands in for it.

type Handler = (event: unknown) => void;
const bus = new Map<string, Handler[]>();
const add = (type: string, fn: Handler): void => {
  bus.set(type, [...(bus.get(type) ?? []), fn]);
};
const remove = (type: string, fn: Handler): void => {
  bus.set(
    type,
    (bus.get(type) ?? []).filter(h => h !== fn),
  );
};
const emit = (type: string, event: Record<string, unknown>): void => {
  const e = { type, preventDefault() {}, stopImmediatePropagation() {}, ...event };
  for (const h of bus.get(type) ?? []) h(e);
};

const saved: Record<string, unknown> = {};
const GLOBALS = ['document', 'addEventListener', 'removeEventListener', 'HTMLElement'];
class FakeElement {
  tagName = 'DIV';
}

const canvas = { setPointerCapture() {} } as unknown as HTMLCanvasElement;

const BUILDING = 'osm/1';
/** One 10 x 10 m house centred on (100, 100); a second far away for group tests. */
const flat = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
const drive = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: 0, z0: 0, cell: 100, n: 6, heights: flat },
  buildings: [
    [95, 95, 105, 95, 105, 105, 95, 105, 0, 6],
    [195, 195, 205, 195, 205, 205, 195, 205, 0, 6],
  ],
};

function setup(): { editor: Editor; input: EditInput; scene: Scene; engine: NullEngine } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  // The pointer position is the ground point: client (x, y) = world (x, z).
  const rts = {
    radius: 100,
    target: { x: 0, z: 0 },
    groundPoint: (x: number, y: number) => ({ x, z: y }),
    setHeightAt() {},
    dragPan() {},
    dragTilt() {},
    zoom() {},
    focus() {},
    update() {},
    dispose() {},
  } as unknown as RtsCamera;
  const hud = {
    render() {},
    showLabel() {},
    hideLabel() {},
    drawMap() {},
    dispose() {},
  } as unknown as ConstructorParameters<typeof Editor>[0]['hud'];
  const editor = new Editor({
    scene,
    canvas,
    worldHash: null,
    world: {},
    driveUrl: '',
    drive: drive as never,
    ids: [BUILDING, 'osm/2'],
    rts,
    hud,
  });
  editor.snap = false;
  const input = attachEditInput(canvas, rts, editor);
  return { editor, input, scene, engine };
}

const pointer = (type: string, x: number, y: number, extra: Record<string, unknown> = {}): void =>
  emit(type, { target: canvas, clientX: x, clientY: y, button: 0, pointerId: 1, ...extra });
const key = (type: 'keydown' | 'keyup', code: string, extra: Record<string, unknown> = {}): void =>
  emit(type, { code, key: code.replace('Key', '').toLowerCase(), target: null, ...extra });
const drag = (from: [number, number], to: [number, number]): void => {
  pointer('pointerdown', ...from);
  pointer('pointermove', ...to);
  pointer('pointerup', ...to);
};

let ctx: ReturnType<typeof setup>;
beforeEach(() => {
  for (const name of GLOBALS) saved[name] = (globalThis as Record<string, unknown>)[name];
  Object.assign(globalThis, {
    document: { addEventListener: add, removeEventListener: remove },
    addEventListener: add,
    removeEventListener: remove,
    HTMLElement: FakeElement,
  });
  bus.clear();
  ctx = setup();
});
afterEach(() => {
  ctx.input.detach();
  ctx.scene.dispose();
  ctx.engine.dispose();
  Object.assign(globalThis, saved);
});

const offset = (): { dx: number; dz: number } => {
  const e = ctx.editor.session.editOf(BUILDING);
  return { dx: e?.dx ?? 0, dz: e?.dz ?? 0 };
};

describe('H4: a click on a moved building', () => {
  test('keeps the move and adds no undo step', () => {
    drag([100, 100], [120, 100]);
    expect(offset()).toEqual({ dx: 20, dz: 0 });
    // The building now stands at x=120: a plain click on it.
    pointer('pointerdown', 120, 100);
    pointer('pointerup', 120, 100);
    expect(offset()).toEqual({ dx: 20, dz: 0 });
    expect(ctx.editor.session.canUndo).toBe(true);
    ctx.editor.undo();
    expect(offset()).toEqual({ dx: 0, dz: 0 });
    expect(ctx.editor.session.canUndo).toBe(false);
  });

  test('a jitter under the click threshold is dropped, the old move stays', () => {
    drag([100, 100], [120, 100]);
    pointer('pointerdown', 120, 100);
    pointer('pointermove', 121, 101);
    pointer('pointerup', 121, 101);
    expect(offset()).toEqual({ dx: 20, dz: 0 });
  });
});

describe('H5: a second drag adds to the first', () => {
  test('moves by the pointer travel from the current position', () => {
    drag([100, 100], [120, 100]);
    drag([120, 100], [130, 100]);
    expect(offset().dx).toBeCloseTo(30, 6);
    expect(offset().dz).toBeCloseTo(0, 6);
  });
});

describe('M4: Q/E on an added building', () => {
  test('keyup closes the turn so undo takes back the whole turn', () => {
    ctx.editor.session.upsertAdded({
      id: 'edit/1',
      x: 300,
      z: 300,
      yaw: 0,
      length: 10,
      width: 8,
      levels: 1,
      wall: WALLS[0]!.name,
      roof: ROOFS[0]!.name,
    });
    ctx.editor.select({ kind: 'placed', id: 'edit/1' });
    key('keydown', 'KeyE');
    expect(ctx.editor.session.inChange).toBe(true);
    ctx.editor.rotate(0.5);
    key('keyup', 'KeyE');
    expect(ctx.editor.session.inChange).toBe(false);
    expect(ctx.editor.added[0]!.yaw).toBeCloseTo(0.5, 6);
    ctx.editor.undo();
    expect(ctx.editor.added[0]!.yaw).toBe(0);
  });
});

describe('M5: overlapping changes', () => {
  test('Ctrl+Z with Q held undoes the turn, not an older step', () => {
    drag([100, 100], [110, 100]);
    ctx.editor.select({ kind: 'building', index: 0 });
    key('keydown', 'KeyQ');
    ctx.editor.rotate(0.4);
    key('keydown', 'KeyZ', { ctrlKey: true });
    // The turn was one step; the move before it is intact.
    expect(ctx.editor.session.editOf(BUILDING)?.yaw ?? 0).toBe(0);
    expect(offset().dx).toBe(10);
  });

  test('Ctrl+Z in the middle of a drag is refused', () => {
    pointer('pointerdown', 100, 100);
    pointer('pointermove', 130, 100);
    key('keydown', 'KeyZ', { ctrlKey: true });
    expect(ctx.editor.session.inChange).toBe(true);
    pointer('pointermove', 140, 100);
    pointer('pointerup', 140, 100);
    expect(offset().dx).toBe(40);
    ctx.editor.undo();
    expect(offset().dx).toBe(0);
  });

  test('blur in the middle of a drag leaves one undo step and no open change', () => {
    pointer('pointerdown', 100, 100);
    pointer('pointermove', 130, 100);
    emit('blur', {});
    expect(ctx.editor.session.inChange).toBe(false);
    expect(offset().dx).toBe(30);
    ctx.editor.undo();
    expect(offset().dx).toBe(0);
  });

  test('blur in the middle of a placed drag and of a selection box closes them', () => {
    ctx.editor.session.upsertAdded({
      id: 'edit/1',
      x: 300,
      z: 300,
      yaw: 0,
      length: 10,
      width: 8,
      levels: 1,
      wall: WALLS[0]!.name,
      roof: ROOFS[0]!.name,
    });
    pointer('pointerdown', 300, 300);
    pointer('pointermove', 310, 300);
    emit('blur', {});
    expect(ctx.editor.session.inChange).toBe(false);
    pointer('pointerdown', 10, 10, { shiftKey: true });
    emit('blur', {});
    expect(ctx.editor.session.inChange).toBe(false);
  });
});

describe('M8: an emptied session can be saved', () => {
  test('unsaved stays true and the save lines are empty after undoing everything', () => {
    const { editor } = ctx;
    drag([100, 100], [110, 100]);
    // Stand in for the confirmed download: the file text is remembered as saved.
    (editor as unknown as { savedText: string }).savedText = editor.fileText();
    expect(editor.unsaved).toBe(false);
    editor.undo();
    expect(editor.saveLines).toEqual([]);
    expect(editor.unsaved).toBe(true);
  });
});
