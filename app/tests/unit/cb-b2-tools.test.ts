import { afterEach, describe, expect, test } from 'bun:test';
import { DRIVE, click, emit, open, pointer, press, type Harness } from './cb-b0-harness';
import type { DriveSurface } from '../../src/drive/drive';

let h: Harness;
afterEach(() => h?.close());

function setup() {
  const a = [
      [20, 20],
      [60, 20],
      [60, 80],
    ],
    b = [
      [60, 80],
      [60, 160],
    ];
  const drive: DriveSurface = {
    ...DRIVE,
    roads: [
      ['residential', a],
      ['tertiary', b],
    ],
    roadIds: ['osm/35', 'osm/36'],
    streets: [
      ['Соборна', a],
      ['Соборна', b],
    ],
  };
  h = open(undefined, {}, { drive });
  return h.editor;
}
const down = (x: number, y: number) => pointer('pointerdown', x, y);
const move = (x: number, y: number) => pointer('pointermove', x, y);
const up = (x: number, y: number) => pointer('pointerup', x, y);
const drag = (x: number, y: number, a: number, b: number) => {
  down(x, y);
  move(a, b);
  up(a, b);
};

describe('B2 planning via production canvas and keyboard handlers', () => {
  test('a map press returns keyboard focus from the name field to the tool', () => {
    const e = setup();
    e.setCategory('roads');
    let active = true;
    const input = Object.assign(new HTMLElement(), {
      tagName: 'INPUT',
      blur() {
        active = false;
      },
    });
    Object.assign(document, { activeElement: input });
    click(350, 350);
    expect(active).toBe(false);
    click(400, 350);
    press('Enter', 'Enter');
    expect(e.session.value.roads).toHaveLength(1);
  });
  test('a snapped road has live conflicts and stays out of history until Enter', () => {
    const e = setup();
    click(100, 100);
    expect(e.selected).toBe(0);
    press('Digit1', '1');
    expect(e.selected).toBe(-1);
    e.tools.planAction({ type: 'draw' });
    e.tools.planAction({ type: 'name', name: 'Нова' });
    click(63, 80);
    pointer('pointermove', 140, 120, { shiftKey: true });
    expect(e.tools.road.hits.map(b => b.id)).toEqual(['osm/1']);
    pointer('pointerdown', 140, 120, { shiftKey: true });
    up(140, 120);
    expect(e.drafting).toBe(true);
    expect(e.session.canUndo).toBe(false);
    press('KeyS', 's', { ctrlKey: true });
    expect(e.saveWindowOpen).toBe(false);
    press('Enter', 'Enter');
    expect(e.api.session()?.roads).toEqual([
      {
        id: 'r/1',
        kind: 'residential',
        name: 'Нова',
        pts: [
          [60, 80],
          [140, 120],
        ],
      },
    ]);
    expect(e.api.issues().map(i => i.kind)).toContain('building-road');
    expect(e.api.issues().map(i => i.kind)).not.toContain('disconnected');
    const text = e.api.sessionText();
    e.api.session()!.roads!.pop();
    expect(e.api.sessionText()).toBe(text);
    press('KeyZ', 'z', { ctrlKey: true });
    expect(e.api.stats()?.changes).toBe(0);
    press('KeyY', 'y', { ctrlKey: true });
    expect(e.api.sessionText()).toBe(text);
    click(100, 100);
    press('Delete', 'Delete');
    expect(e.api.stats()?.changes).toBe(0);
    expect(e.session.value.buildings).toEqual([]);
  });

  test('all ways get one policy operation, preserving unrelated overrides on one way', () => {
    const e = setup();
    e.setCategory('roads');
    click(40, 20);
    expect(e.tools.planPanel).toMatchObject({
      name: 'Соборна',
      ways: 2,
      whole: true,
      mixed: { kind: true, surface: false, fences: false },
    });
    e.tools.planAction({ type: 'street', all: false });
    e.tools.planAction({ type: 'policy', patch: { surface: 'road_concrete' } });
    e.tools.planAction({ type: 'street', all: true });
    expect(e.tools.planPanel).toMatchObject({
      mixed: { kind: true, surface: true, fences: false },
    });
    e.tools.planAction({ type: 'policy', patch: { kind: 'footway', fences: { fence_wood: 2 } } });
    expect(e.tools.planPanel).toMatchObject({
      mixed: { kind: false, surface: true, fences: false },
    });
    expect(e.session.value.roads).toEqual([
      { id: 'osm/35', kind: 'footway', surface: 'road_concrete', fences: { fence_wood: 2 } },
      { id: 'osm/36', kind: 'footway', fences: { fence_wood: 2 } },
    ]);
    e.undo();
    expect(e.session.value.roads).toEqual([{ id: 'osm/35', surface: 'road_concrete' }]);
    e.redo();
    click(60, 110);
    e.tools.planAction({ type: 'reset' });
    expect(e.stats().changes).toBe(0);
    expect(e.store.roads.map(r => r.kind)).toEqual(['residential', 'tertiary']);
    press('Delete', 'Delete');
    expect(e.store.roads.length).toBe(0);
    expect(e.session.value.roads).toEqual([
      { id: 'osm/35', remove: true },
      { id: 'osm/36', remove: true },
    ]);
    e.undo();
    expect(e.store.roads.length).toBe(2);
  });

  test('a road without ID is read-only and cannot fall through to a house deletion', () => {
    h = open();
    const e = h.editor;
    e.setCategory('roads');
    click(60, 50);
    expect(e.tools.planPanel).toMatchObject({ editable: false, selected: true });
    e.tools.planAction({ type: 'policy', patch: { kind: 'track' } });
    press('Delete', 'Delete');
    expect(e.session.canUndo).toBe(false);
    expect(e.notice).toContain('ID');
  });

  test('right click finishes a new segment and hiding roads cancels only their draft', () => {
    const e = setup();
    e.setCategory('roads');
    click(290, 200);
    click(340, 202);
    click(380, 202);
    press('Backspace', 'Backspace');
    pointer('pointerdown', 340, 202, { button: 2 });
    const pts = e.session.value.roads![0]!.pts!;
    expect(pts.length).toBe(2);
    expect(pts[1]![1]).toBeCloseTo(200);
    click(140, 300);
    expect(e.drafting).toBe(true);
    e.setLayer('buildings', false);
    expect(e.drafting).toBe(true);
    e.setLayer('roads', false);
    expect(e.drafting).toBe(false);
    click(150, 300);
    expect(e.drafting).toBe(false);
    expect(e.notice).toContain('Дороги');
    e.undo();
    expect(e.stats().changes).toBe(0);
  });

  test('a rectangle by drag and another by two clicks, one undo per vertex drag', () => {
    const e = setup();
    press('Digit2', '2');
    drag(250, 100, 300, 160);
    expect(e.tools.planPanel).toMatchObject({ tool: 'zone', id: 'z/1', area: 3000 });
    click(350, 100);
    move(400, 160);
    click(400, 160);
    expect(e.session.value.zones?.length).toBe(2);
    e.tools.planAction({ type: 'zone', kind: 'parking' });
    const before = e.fileText();
    down(400, 160);
    move(404, 160);
    move(405, 165);
    expect(e.fileText()).toBe(before);
    up(410, 170);
    expect(e.session.value.zones![1]!.poly[2]).toEqual([410, 170]);
    e.undo();
    expect(e.fileText()).toBe(before);
    e.undo();
    expect(e.session.value.zones![1]!.kind).toBe('park');
    e.undo();
    expect(e.session.value.zones!.length).toBe(1);
    e.undo();
    expect(e.stats().changes).toBe(0);
  });

  test('invalid or cancelled vertex drags never leak temporary geometry', () => {
    const e = setup();
    e.setCategory('zones');
    drag(20, 100, 60, 140);
    drag(100, 100, 140, 140);
    const text = e.fileText();
    drag(100, 100, 40, 100);
    expect(e.notice).toContain('накладається');
    expect(e.fileText()).toBe(text);
    down(100, 100);
    move(80, 80);
    pointer('pointercancel', 80, 80);
    down(140, 140);
    move(175, 180);
    emit('blur', {});
    up(175, 180);
    expect(e.fileText()).toBe(text);
    expect(e.drafting).toBe(false);
    e.undo();
    expect(e.session.value.zones?.length).toBe(1);
  });

  test('a polygon supports correction, closure, selecting and deleting by its interior', () => {
    const e = setup();
    e.setCategory('zones');
    e.tools.planAction({ type: 'shape', shape: 'polygon' });
    click(100, 260);
    click(150, 260);
    click(100, 320);
    click(150, 320);
    press('Enter', 'Enter');
    expect(e.notice).toContain('перетинає');
    expect(e.session.canUndo).toBe(false);
    press('Backspace', 'Backspace');
    click(100, 260);
    expect(e.session.value.zones?.[0]?.poly).toEqual([
      [100, 260],
      [150, 260],
      [100, 320],
    ]);
    press('Escape', 'Escape');
    click(110, 270);
    expect(e.tools.planPanel).toMatchObject({ selected: true, id: 'z/1' });
    press('Delete', 'Delete');
    expect(e.stats().changes).toBe(0);
    e.undo();
    expect(e.stats().changes).toBe(1);
  });

  test('cancel, hidden terrain, and modal save freeze unfinished map input', () => {
    const e = setup();
    e.setCategory('zones');
    click(30, 300);
    e.setLayer('ground', false);
    click(100, 340);
    expect(e.notice).toContain('Земля');
    expect(e.drafting).toBe(false);
    e.setLayer('ground', true);
    click(30, 300);
    press('Escape', 'Escape');
    expect(e.drafting).toBe(false);
    const touch = { pointerType: 'touch', isPrimary: true };
    pointer('pointerdown', 30, 300, touch);
    pointer('pointerup', 100, 340, touch);
    expect(e.stats().changes).toBe(1);
    e.requestSave();
    const text = e.fileText();
    drag(30, 300, 50, 315);
    press('Delete', 'Delete');
    press('KeyZ', 'z', { ctrlKey: true });
    expect(e.fileText()).toBe(text);
    press('Escape', 'Escape');
    expect(e.saveWindowOpen).toBe(false);
  });
});
