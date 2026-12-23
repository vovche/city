import { afterEach, describe, expect, test } from 'bun:test';
import { click, DRIVE, open, pointer, press, type Harness } from './cb-b0-harness';
import { parseEdits, EMPTY_SESSION, type EditSession, type Pt } from '../../src/build/session';

let h: Harness;
afterEach(() => h?.close());
const square = (n: number): Pt[] => [
  [n, n],
  [n + 60, n],
  [n + 60, n + 60],
  [n, n + 60],
];
const sample = (x: number, z: number) => {
  pointer('pointerdown', x, z, { altKey: true });
  pointer('pointerup', x, z, { altKey: true });
};
function setup(applied?: EditSession) {
  h = open(undefined, {}, { drive: { ...DRIVE, roadIds: ['osm/7'] }, applied });
  return h.editor;
}
const design: EditSession = {
  ...EMPTY_SESSION,
  roads: [
    {
      id: 'r/1',
      kind: 'service',
      surface: 'road_gravel',
      pts: [
        [300, 85],
        [400, 85],
      ],
    },
  ],
  zones: [
    {
      id: 'z/1',
      kind: 'private',
      plot: 24,
      gableShare: 0.72,
      fences: { fence_wood: 2 },
      poly: square(300),
    },
  ],
  treeAreas: [
    { id: 't/1', op: 'clear', poly: square(400) },
    { id: 't/2', op: 'scatter', kind: 'oak', perHa: 240, poly: square(410) },
  ],
};
describe('B3 plan demolition', () => {
  test('one click removes one mapped way without changing its neighbours; undo restores its policy', () => {
    const e = setup();
    e.session.setPlan({ roads: [{ id: 'osm/7', kind: 'service' }] });
    e.setTool('bulldozer');
    const before = e.fileText();
    pointer('pointermove', 60, 50);
    e.overlay.redraw();
    expect(e.tools.bulldozer.plan).toMatchObject({ kind: 'road', id: 'osm/7' });
    expect(h.scene.getMeshByName('edit/plan-draft')?.isEnabled()).toBe(true);
    click(60, 50);
    expect(e.session.value.roads).toEqual([{ id: 'osm/7', remove: true }]);
    expect(e.store.roads).toHaveLength(0);
    e.undo();
    expect(e.fileText()).toBe(before);
    expect(e.tools.bulldozer.plan).toBeNull();
    e.redo();
    expect(e.store.roads).toHaveLength(0);
  });
  test('a baked new way, zone and each vegetation operation leave the overlay without a synthetic remove', () => {
    const e = setup(design);
    const before = e.fileText();
    e.setTool('bulldozer');
    click(350, 85);
    expect(e.session.value.roads).toBeUndefined();
    expect(e.store.diff.removed.roads?.[0]?.id).toBe('r/1');
    click(330, 330);
    expect(e.session.value.zones).toBeUndefined();
    click(430, 430);
    expect(e.session.value.treeAreas?.[0]?.op).toBe('clear');
    expect(e.session.value.treeAreas).toHaveLength(1);
    click(430, 430);
    expect(e.stats().changes).toBe(0);
    for (let i = 0; i < 4; i++) e.undo();
    expect(e.fileText()).toBe(before);
    expect(e.store.diff.removed.zones).toEqual([]);
  });
  test('a hidden layer cannot be removed or highlighted and unknown roads are read-only', () => {
    const e = setup(design);
    e.setTool('bulldozer');
    const before = e.fileText();
    pointer('pointermove', 330, 330);
    expect(e.tools.bulldozer.plan?.kind).toBe('zone');
    for (const layer of ['ground', 'roads', 'trees'] as const) e.setLayer(layer, false);
    expect(e.tools.bulldozer.plan).toBeNull();
    click(330, 330);
    click(430, 430);
    click(60, 50);
    expect(e.fileText()).toBe(before);
    expect(e.session.canUndo).toBe(false);
    h.close();
    h = open();
    h.editor.setTool('bulldozer');
    click(60, 50);
    expect(h.editor.session.canUndo).toBe(false);
    expect(h.editor.notice).toContain('ID');
  });
  test('a real tree takes priority over its grove, with one undo per removal', () => {
    const e = setup(design);
    e.plantTree([430, 430]);
    e.setTool('bulldozer');
    click(430, 430);
    expect(e.session.value.trees).toHaveLength(0);
    expect(e.session.value.treeAreas).toHaveLength(2);
  });
});
describe('B3 placement options', () => {
  test('five presets place normal v1 buildings without changing the previous selection', () => {
    const e = setup();
    e.setTool('building');
    for (const [index, project] of (
      ['house', 'duplex', 'shop', 'five', 'nine'] as const
    ).entries()) {
      const before = e.fileText();
      e.tools.planAction({ type: 'preset', project });
      expect(e.selection).toBeNull();
      expect(e.fileText()).toBe(before);
      click(180 + index * 80, 350);
      const a = e.added[index]!;
      expect(a.levels).toBe([1, 2, 1, 5, 9][index]!);
      expect(a.length).toBe([12, 14, 21, 55, 66][index]!);
      expect(a.wall).toBeTruthy();
      expect(a.roof).toBeTruthy();
    }
    const text = e.fileText();
    expect(JSON.parse(text).version).toBe(1);
    expect(parseEdits(text, true)?.session.added).toHaveLength(5);
    e.undo();
    expect(e.added).toHaveLength(4);
  });
  test('turn an unplaced preset without rotating the camera; Q/E on a placed building still group into one undo', () => {
    const e = setup();
    e.setTool('building');
    e.tools.planAction({ type: 'preset', project: 'nine' });
    const start = e.camera.rts.alpha;
    e.update(0.05, new Set(['KeyE']));
    expect(e.camera.rts.alpha).toBe(start);
    expect(e.tools.options.yaw).toBeGreaterThan(0);
    expect(e.session.canUndo).toBe(false);
    click(250, 350);
    const before = e.fileText();
    press('KeyQ', 'q');
    e.update(0.05, new Set(['KeyQ']));
    e.endRotate();
    expect(e.fileText()).not.toBe(before);
    e.undo();
    expect(e.fileText()).toBe(before);
  });
  test('Alt-click samples a parcel and street, while an Alt-drag remains a camera gesture', () => {
    const e = setup(design);
    const before = e.fileText();
    e.setTool('zone');
    sample(330, 330);
    expect(e.tools.planPanel).toMatchObject({
      kind: 'private',
      policy: { plot: 24, gableShare: 0.72 },
      selected: false,
    });
    e.setTool('road');
    sample(320, 85);
    expect(e.tools.road.style).toMatchObject({ kind: 'service', surface: 'road_gravel' });
    e.setTool('brush');
    sample(430, 430);
    expect(e.tools.planPanel).toMatchObject({ kind: 'oak', perHa: 240 });
    e.setTool('zone');
    e.tools.planAction({ type: 'zone', kind: 'park' });
    pointer('pointerdown', 330, 330, { altKey: true });
    pointer('pointermove', 342, 350, { altKey: true });
    pointer('pointerup', 330, 330, { altKey: true });
    expect(e.tools.zone.kind).toBe('park');
    expect(e.fileText()).toBe(before);
  });
  test('Alt-click copies building, tree and fence settings without placing or editing', () => {
    const e = setup();
    e.setTool('building');
    e.tools.planAction({ type: 'preset', project: 'five' });
    click(350, 190);
    e.setTool('tree');
    e.setOption('tree', 'birch');
    click(350, 290);
    e.setTool('fence');
    e.setOption('fence', 'fence_wood');
    e.setOption('fenceHeight', 2);
    e.fenceAddPoint([300, 360]);
    e.fenceAddPoint([400, 360]);
    e.fenceFinish();
    const before = e.fileText();
    e.setTool('building');
    e.tools.planAction({ type: 'preset', project: 'shop' });
    sample(350, 190);
    expect(e.tools.options).toMatchObject({ levels: 5, length: 55 });
    e.setTool('tree');
    e.setOption('tree', 'oak');
    sample(350, 290);
    expect(e.tools.options.tree).toBe('birch');
    e.setTool('fence');
    e.setOption('fenceHeight', 1);
    sample(320, 360);
    expect(e.tools.options.fenceHeight).toBe(2);
    expect(e.fileText()).toBe(before);
  });
});
