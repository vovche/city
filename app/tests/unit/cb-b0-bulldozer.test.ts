import { afterEach, describe, expect, test } from 'bun:test';
import { click, HOUSE, open, OTHER, pointer, press, type Harness } from './cb-b0-harness';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

const file = (): {
  buildings: { id: string; remove?: boolean }[];
  added: { id: string }[];
  fences: { id: string }[];
  trees: { id: string }[];
} => JSON.parse(h!.editor.fileText());

describe('CB-B0 bulldozer', () => {
  test('a click on a package building removes it as one undo step; undo and redo round-trip', () => {
    h = open();
    press('Digit6', '6');
    click(100, 100);
    expect(file().buildings).toEqual([{ id: HOUSE, remove: true }]);
    expect(h.editor.isRemoved(0)).toBe(true);
    h.editor.undo();
    expect(file().buildings).toEqual([]);
    expect(h.editor.session.canUndo).toBe(false);
    h.editor.redo();
    expect(file().buildings).toEqual([{ id: HOUSE, remove: true }]);
    h.editor.undo();
    expect(file().buildings).toEqual([]);
  });

  test('the package building gets the same remove as the Delete button', () => {
    h = open();
    h.editor.select(1);
    h.editor.removeSelected();
    const viaDelete = file().buildings;
    h.editor.undo();
    h.editor.select(null);
    press('Digit6', '6');
    click(200, 200);
    expect(file().buildings).toEqual(viaDelete);
    expect(viaDelete).toEqual([{ id: OTHER, remove: true }]);
  });

  test('a session building leaves the session; undo brings it back', () => {
    h = open();
    h.editor.setTool('building');
    pointer('pointerdown', 150, 150);
    pointer('pointermove', 162, 150);
    pointer('pointerup', 162, 150);
    expect(file().added).toHaveLength(1);
    const x = h.editor.added[0]!.x;
    press('Digit6', '6');
    click(x, 150);
    expect(file().added).toHaveLength(0);
    h.editor.undo();
    expect(file().added).toHaveLength(1);
    h.editor.redo();
    expect(file().added).toHaveLength(0);
  });

  test('a fence and a tree of the session are removed by one click each', () => {
    h = open();
    h.editor.fenceAddPoint([10, 10]);
    h.editor.fenceAddPoint([30, 10]);
    h.editor.fenceFinish();
    h.editor.plantTree([50, 50]);
    expect([file().fences.length, file().trees.length]).toEqual([1, 1]);
    press('Digit6', '6');
    click(20, 10);
    expect([file().fences.length, file().trees.length]).toEqual([0, 1]);
    click(50, 50);
    expect([file().fences.length, file().trees.length]).toEqual([0, 0]);
    h.editor.undo();
    expect(file().trees.length).toBe(1);
    h.editor.undo();
    expect(file().fences.length).toBe(1);
  });

  test('a click on empty ground changes nothing', () => {
    h = open();
    press('Digit6', '6');
    const before = h.editor.fileText();
    click(300, 300);
    expect(h.editor.fileText()).toBe(before);
    expect(h.editor.session.canUndo).toBe(false);
  });

  test('hover marks the object under the pointer and clears over empty ground', () => {
    h = open();
    press('Digit6', '6');
    pointer('pointermove', 100, 100);
    expect(h.editor['danger']).toEqual({ kind: 'building', index: 0 });
    pointer('pointermove', 300, 300);
    expect(h.editor['danger']).toBeNull();
    pointer('pointermove', 200, 200);
    expect(h.editor['danger']).toEqual({ kind: 'building', index: 1 });
    press('Digit3', '3');
    expect(h.editor['danger']).toBeNull();
  });

  test('the other tools are untouched: a click in Вибір still selects, never removes', () => {
    h = open();
    click(100, 100);
    expect(h.editor.selected).toBe(0);
    expect(file().buildings).toEqual([]);
  });
});
