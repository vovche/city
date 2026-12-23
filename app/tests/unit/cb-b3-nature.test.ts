import { afterEach, describe, expect, test } from 'bun:test';
import { click, emit, open, pointer, press, type Harness } from './cb-b0-harness';
import { scatterPoints, scatterCount } from '../../src/build/scatter';
import { parseEdits, type Pt } from '../../src/build/session';
import { insidePolygon } from '../../src/build/polygon';

let h: Harness;
afterEach(() => h?.close());
function start(tool: 'brush' | 'clear') {
  h = open();
  h.editor.setTool(tool);
  return h.editor;
}
describe('B3 tree planning', () => {
  test('the preview uses WT-136 centimetre samples, UTF-8 IDs, 3 m spacing and rounded targets', () => {
    const poly: Pt[] = [
      [-20, -5],
      [0, -5],
      [0, 10],
      [-20, 10],
    ];
    const grove = { id: 'тополя/12', poly, kind: 'oak', op: 'scatter' as const, perHa: 200 };
    const points = scatterPoints(grove);
    // build_data.scatter_points, before obstacle rejection
    expect(points).toEqual([
      [-4.85, -3.71],
      [-6.03, -0.52],
      [-16.85, 9.34],
      [-0.57, 0.01],
      [-15.89, 2.26],
      [-3.28, 3.08],
    ]);
    expect(scatterPoints({ ...grove, kind: 'linden' }, 2)).toEqual(points.slice(0, 2));
    expect(scatterPoints({ ...grove, id: 't/1' })[0]).toEqual([-14.92, 4.88]);
    expect(scatterCount(poly, 150)).toBe(4);
    expect(scatterCount(poly, 250)).toBe(8);
    const dense = scatterPoints({ ...grove, perHa: 400 });
    for (const [i, p] of dense.entries()) {
      expect(insidePolygon(p, poly)).toBe(true);
      for (const q of dense.slice(0, i))
        expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThanOrEqual(3);
    }
  });
  test('a drag stamps along the street in a single undo operation, with distinct ids and species', () => {
    const e = start('brush');
    e.tools.setOption('tree', 'birch');
    e.tools.planAction({ type: 'brush', radius: 10, perHa: 200 });
    pointer('pointermove', 200, 240);
    expect(e.tools.planPanel).toMatchObject({
      tool: 'nature',
      mode: 'brush',
      count: 6,
      perHa: 200,
    });
    expect(e.session.canUndo).toBe(false);
    pointer('pointerdown', 200, 240);
    pointer('pointermove', 265, 240);
    expect(e.drafting).toBe(true);
    expect(e.session.value.treeAreas).toBeUndefined();
    pointer('pointerup', 265, 240);
    const rows = e.session.value.treeAreas!;
    expect(rows.map(t => t.id)).toEqual(['t/1', 't/2', 't/3', 't/4']);
    for (const t of rows) expect(t).toMatchObject({ op: 'scatter', kind: 'birch', perHa: 200 });
    const text = e.fileText();
    expect(parseEdits(text, true)?.session.treeAreas).toEqual(rows);
    e.undo();
    expect(e.stats().changes).toBe(0);
    e.redo();
    expect(e.fileText()).toBe(text);
    e.setTool('tree');
    click(150, 300);
    expect(e.session.value.trees[0]?.id).toBe('t/5');
  });
  test('unreleased strokes, pointer cancellation, blur, hidden layers and zero targets never plant', () => {
    const e = start('brush');
    pointer('pointerdown', 200, 220);
    pointer('pointercancel', 230, 220);
    pointer('pointerdown', 200, 220);
    emit('blur', {});
    pointer('pointerup', 220, 220);
    pointer('pointerdown', 200, 220);
    e.setLayer('trees', false);
    pointer('pointerup', 220, 220);
    click(250, 250);
    e.setLayer('trees', true);
    e.tools.planAction({ type: 'brush', radius: 5, perHa: 10 });
    click(250, 250);
    expect(e.notice).toContain('густоту');
    e.tools.planAction({ type: 'brush', radius: 10, perHa: 200 });
    click(1, 1);
    expect(e.session.canUndo).toBe(false);
    expect(e.drafting).toBe(false);
  });
  test('a clear polygon can surround a deliberate tree and planting area without removing them', () => {
    const e = start('brush');
    click(280, 280);
    e.setTool('tree');
    click(300, 300);
    e.setTool('clear');
    click(240, 240);
    click(340, 240);
    click(340, 340);
    click(230, 315);
    press('Backspace', 'Backspace');
    click(240, 340);
    pointer('pointermove', 260, 255);
    expect(e.drafting).toBe(true);
    press('Enter', 'Enter');
    expect(e.session.value.trees).toHaveLength(1);
    expect(e.session.value.treeAreas?.[1]).toEqual({
      id: 't/3',
      op: 'clear',
      poly: [
        [240, 240],
        [340, 240],
        [340, 340],
        [240, 340],
      ],
    });
    expect(e.drafting).toBe(false);
    e.undo();
    expect(e.session.value.treeAreas).toHaveLength(1);
    expect(e.session.value.trees[0]?.kind).toBe('oak');
  });
  test('self-crossing clear is refused, Escape discards it, close-on-first from touch works', () => {
    const e = start('clear');
    click(90, 110);
    click(165, 185);
    click(90, 185);
    click(165, 110);
    press('Enter', 'Enter');
    expect(e.notice).toContain('перетинає');
    expect(e.session.canUndo).toBe(false);
    press('Escape', 'Escape');
    expect(e.drafting).toBe(false);
    for (const [x, z] of [
      [90, 110],
      [165, 110],
      [165, 185],
      [90, 110],
    ] as const) {
      const touch = { pointerType: 'touch', isPrimary: true };
      pointer('pointerdown', x, z, touch);
      pointer('pointerup', x, z, touch);
    }
    expect(e.session.value.treeAreas?.[0]?.poly).toHaveLength(3);
    expect(e.drafting).toBe(false);
  });
});
