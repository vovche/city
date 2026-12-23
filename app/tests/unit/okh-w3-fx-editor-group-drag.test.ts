import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Editor } from '../../src/build/editor';
import { attachEditInput, type EditInput } from '../../src/build/edit-input';
import { ROOFS, WALLS } from '../../src/build/palette';
import type { RtsCamera } from '../../src/build/rts-camera';

// W3-FX regression (group drag) on the W2-E1 (H4, H5, M4, M5, M8), driven through the production input layer with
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
    [295, 95, 305, 95, 305, 105, 295, 105, 0, 6],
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
    ids: [BUILDING, 'osm/2', 'osm/3'],
    rts,
    hud,
  });
  editor.snap = false;
  const input = attachEditInput(canvas, rts, editor);
  return { editor, input, scene, engine };
}

const pointer = (type: string, x: number, y: number, extra: Record<string, unknown> = {}): void =>
  emit(type, { target: canvas, clientX: x, clientY: y, button: 0, pointerId: 1, ...extra });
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

const off = (id: string): number => ctx.editor.session.editOf(id)?.dx ?? 0;

describe('W3-FX: dragging a selected group', () => {
  const group = (): void => {
    ctx.editor.select({ kind: 'building', index: 0 });
    ctx.editor.select({ kind: 'building', index: 1 }, true);
    ctx.editor.select({ kind: 'building', index: 2 }, true);
  };

  test('pressing a group member without Shift keeps the group and moves all of it', () => {
    group();
    drag([200, 200], [220, 200]);
    expect(ctx.editor.groupSize).toBe(2);
    expect(off('osm/1')).toBeCloseTo(20, 6);
    expect(off('osm/2')).toBeCloseTo(20, 6);
    expect(off('osm/3')).toBeCloseTo(20, 6);
    // one undo step takes the whole group back
    ctx.editor.undo();
    expect(off('osm/1') + off('osm/2') + off('osm/3')).toBe(0);
  });

  test('dragging the primary selection also moves the group', () => {
    group();
    drag([100, 100], [90, 100]);
    expect(off('osm/2')).toBeCloseTo(-10, 6);
    expect(off('osm/3')).toBeCloseTo(-10, 6);
  });

  test('a plain click (no travel) on a member narrows the selection to it', () => {
    group();
    pointer('pointerdown', 200, 200);
    pointer('pointerup', 200, 200);
    expect(ctx.editor.groupSize).toBe(0);
    expect(ctx.editor.selected).toBe(1);
    expect(off('osm/1')).toBe(0);
  });

  test('a click on an unselected building still starts a new selection', () => {
    group();
    pointer('pointerdown', 150, 150);
    pointer('pointerup', 150, 150);
    expect(ctx.editor.groupSize).toBe(0);
    expect(ctx.editor.selected).toBe(-1);
  });

  test('a group of a placed object and a building drags together from the placed one', () => {
    ctx.editor.session.upsertAdded({
      id: 'edit/1',
      x: 400,
      z: 400,
      yaw: 0,
      length: 10,
      width: 8,
      levels: 1,
      wall: WALLS[0]!.name,
      roof: ROOFS[0]!.name,
    });
    ctx.editor.select({ kind: 'placed', id: 'edit/1' });
    ctx.editor.select({ kind: 'building', index: 0 }, true);
    drag([400, 400], [410, 400]);
    expect(ctx.editor.added[0]!.x).toBeCloseTo(410, 6);
    expect(off(BUILDING)).toBeCloseTo(10, 6);
  });
});
