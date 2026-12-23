import { afterEach, expect, test } from 'bun:test';
import { click, HOUSE, open, pointer, press, type Harness } from './cb-b0-harness';
let h: Harness;
afterEach(() => h.close());

test('an initially hidden building cannot be picked, boxed or bulldozed', () => {
  h = open(undefined, { buildings: false });
  const { editor: e, visibility } = h;
  const start = e.fileText();
  click(100, 100);
  expect(e.selection).toBeNull();
  expect(e.selectInBox([0, 0], [300, 300])).toBe(0);
  press('Digit6', '6');
  click(100, 100);
  expect(e.fileText()).toBe(start);
  expect(e.session.canUndo).toBe(false);
  visibility.set('buildings', true);
  click(100, 100);
  const changed = e.fileText();
  expect(e.isRemoved(0)).toBe(true);
  e.undo();
  expect(e.fileText()).toBe(start);
  e.redo();
  expect(e.fileText()).toBe(changed);
});

test('hiding a layer clears pending drags and selections, not session data', () => {
  h = open();
  const { editor: e, visibility } = h;
  const start = e.fileText();
  pointer('pointerdown', 100, 100);
  visibility.set('buildings', false);
  pointer('pointermove', 115, 115);
  pointer('pointerup', 115, 115);
  press('Delete', 'Delete');
  expect(e.fileText()).toBe(start);
  expect(e.selection).toBeNull();
  expect(e.session.inChange).toBe(false);
});

test('a mixed group keeps only visible targets; a hidden house cannot shield a tree', () => {
  h = open();
  const { editor: e, visibility } = h;
  e.plantTree([100, 100]);
  e.startBuilding([150, 150]);
  e.endBuilding();
  e.fenceAddPoint([20, 20]);
  e.fenceAddPoint([30, 20]);
  e.fenceFinish();
  const start = e.fileText();
  expect(e.selectInBox([0, 0], [300, 300])).toBe(4);
  visibility.set('buildings', false);
  visibility.set('fences', false);
  expect(e.targets()).toEqual([{ kind: 'placed', id: e.trees[0]!.id }]);
  expect(e.pick([100, 100])).toEqual(e.selection);
  expect(e.bulldoze([150, 150])).toBe(false);
  expect(e.bulldoze([25, 20])).toBe(false);
  visibility.set('trees', false);
  e.removeSelected();
  expect(e.selectInBox([0, 0], [300, 300])).toBe(0);
  expect(e.bulldoze([100, 100])).toBe(false);
  expect(e.fileText()).toBe(start);
  visibility.set('trees', true);
  expect(e.bulldoze([100, 100])).toBe(true);
  e.undo();
  expect(e.fileText()).toBe(start);
});

test('clicks on layer controls never reach the bulldozer', () => {
  h = open();
  press('Digit6', '6');
  const target = { tagName: 'INPUT' };
  pointer('pointerdown', 100, 100, { target });
  pointer('pointerup', 100, 100, { target });
  expect(h.editor.session.canUndo).toBe(false);
});

test('hiding buildings after a jitter under CLICK_PX cancels the pending drag', () => {
  h = open();
  const { editor: e, visibility } = h;
  const start = e.fileText();
  pointer('pointerdown', 100, 100);
  pointer('pointermove', 101, 101);
  expect(e.session.inChange).toBe(true);
  visibility.set('buildings', false);
  pointer('pointerup', 101, 101);
  expect(e.fileText()).toBe(start);
  expect(e.session.inChange).toBe(false);
  expect(e.session.canUndo).toBe(false);
  expect(e.selection).toBeNull();
});

test('hiding buildings after a real drag keeps exactly one undo step', () => {
  h = open();
  const { editor: e, visibility } = h;
  const start = e.fileText();
  pointer('pointerdown', 100, 100);
  pointer('pointermove', 120, 100);
  const moved = e.fileText();
  expect(moved).not.toBe(start);
  visibility.set('buildings', false);
  pointer('pointerup', 120, 100);
  expect(e.fileText()).toBe(moved);
  expect(e.session.inChange).toBe(false);
  expect(e.session.canUndo).toBe(true);
  expect(e.selection).toBeNull();
  e.undo();
  expect(e.fileText()).toBe(start);
  e.redo();
  expect(e.fileText()).toBe(moved);
});

test('hiding an unrelated layer does not interrupt a visible drag', () => {
  h = open();
  const { editor: e, visibility } = h;
  pointer('pointerdown', 100, 100);
  pointer('pointermove', 110, 100);
  visibility.set('fences', false);
  pointer('pointermove', 120, 100);
  pointer('pointerup', 120, 100);
  const parsed = JSON.parse(e.fileText());
  expect(parsed.buildings).toEqual([{ id: 'osm/1', dx: 20 }]);
  expect(e.session.canUndo).toBe(true);
  expect(e.selection).toEqual({ kind: 'building', index: 0 });
});

test('hiding trees in a mixed group drops the hidden member and keeps dragging the house', () => {
  h = open([HOUSE]);
  const { editor: e, visibility } = h;
  e.plantTree([300, 300]);
  expect(e.selectInBox([0, 0], [400, 400])).toBe(2);
  pointer('pointerdown', 100, 100);
  pointer('pointermove', 110, 100);
  visibility.set('trees', false);
  pointer('pointermove', 120, 100);
  pointer('pointerup', 120, 100);
  const parsed = JSON.parse(e.fileText());
  expect(parsed.buildings).toEqual([{ id: 'osm/1', dx: 20 }]);
  expect(parsed.trees).toEqual([
    { id: e.trees[0]!.id, op: 'add', x: 310, z: 300, kind: e.trees[0]!.kind },
  ]);
  expect(e.selection).toEqual({ kind: 'building', index: 0 });
  expect(e.targets()).toHaveLength(1);
});

test('hiding the dragged tree stops its placed drag and keeps the movement', () => {
  h = open([HOUSE]);
  const { editor: e, visibility } = h;
  e.plantTree([300, 300]);
  const tree = e.trees[0]!;
  const start = e.fileText();
  e.select({ kind: 'placed', id: tree.id });
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 320, 300);
  visibility.set('trees', false);
  pointer('pointermove', 340, 300);
  pointer('pointerup', 340, 300);
  const parsed = JSON.parse(e.fileText());
  expect(parsed.trees[0]).toMatchObject({ id: tree.id, x: 320, z: 300 });
  expect(e.session.inChange).toBe(false);
  expect(e.selection).toBeNull();
  expect(e.session.canUndo).toBe(true);
  e.undo();
  expect(e.fileText()).toBe(start);
});

test('a hidden layer cannot receive placements or keep an unfinished draft', () => {
  h = open();
  const { editor: e, visibility } = h;
  const start = e.fileText();
  e.startBuilding([100, 100]);
  visibility.set('buildings', false);
  e.endBuilding();
  e.fenceAddPoint([10, 10]);
  e.fenceAddPoint([30, 10]);
  visibility.set('fences', false);
  e.fenceFinish();
  visibility.set('trees', false);
  e.startBuilding([100, 100]);
  e.endBuilding();
  e.fenceAddPoint([1, 1]);
  expect(e.plantTree([100, 100])).toBe(false);
  expect(e.drafting).toBe(false);
  expect(e.fileText()).toBe(start);
});
