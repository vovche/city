import { afterEach, describe, expect, test } from 'bun:test';
import { open, HOUSE, click, pointer, type Harness } from './cb-b0-harness';
import raw from '../../src/build/tile-budget-index.json';
import { BUDGET_MESH_NAME } from '../../src/build/budget-overlay';
import { ISSUE_MARKERS_MESH_NAME } from '../../src/build/issue-markers';
import { TRAFFIC_MESH_NAME } from '../../src/build/traffic-preview-render';

const cityPackage = { worldVersion: raw.world, manifest: { world: raw.world, chunks: raw.tiles } };
let h: Harness;
afterEach(() => h?.close());
function setup() {
  h = open(undefined, {}, { cityPackage });
  return h.editor;
}
const route = {
  id: 'r/1',
  kind: 'residential',
  pts: [
    [60, 80],
    [140, 120],
  ],
} as const;
describe('B4 editor layers through the loaded package, history and pointer handlers', () => {
  test('view switches never write edits, allocate a disabled layer or leak debug state', () => {
    const e = setup();
    const before = e.api.sessionText();
    const names = [BUDGET_MESH_NAME, TRAFFIC_MESH_NAME, ISSUE_MARKERS_MESH_NAME];
    e.update(0.1);
    for (const name of names) expect(h.scene.getMeshByName(name)).toBeNull();
    const sample = e.api.budget();
    if (!sample?.ok) throw Error('missing budget');
    sample.tiles.length = 0;
    e.analysis.setEnabled('budget', true);
    expect(e.analysis.heat.hoveredCell?.id).toBe('5_5');
    const data = e.analysis.budget.current();
    for (const id of ['traffic', 'issues'] as const) e.analysis.setEnabled(id, true);
    e.update(0.1);
    expect(e.analysis.budget.current()).toBe(data);
    expect(e.analysis.activeCars).toBeGreaterThan(0);
    for (const id of ['budget', 'traffic', 'issues'] as const) e.analysis.setEnabled(id, false);
    expect(e.analysis.activeCars).toBe(0);
    for (const name of names) expect(h.scene.getMeshByName(name)?.isEnabled() ?? false).toBe(false);
    expect(e.api.sessionText()).toBe(before);
    expect(e.session.canUndo).toBe(false);
  });
  test('the cost and markers follow unsaved streets, building moves, undo and redo', () => {
    const e = setup();
    for (const id of ['budget', 'traffic', 'issues'] as const) e.analysis.setEnabled(id, true);
    expect(
      e.session.setPlan({
        roads: [
          {
            ...route,
            pts: [
              [60, 80],
              [140, 120],
            ],
          },
        ],
      }),
    ).toBe(true);
    e.update(0.05);
    expect(e.analysis.heat.hoveredCell?.delta.triangles).toBeGreaterThan(0);
    expect(e.analysis.markers.stats.markers).toBeGreaterThan(0);
    const rebuilds = e.analysis.markers.stats.rebuilds;
    e.update(0.05);
    expect(e.analysis.markers.stats.rebuilds).toBe(rebuilds);
    e.undo();
    e.update(0.05);
    expect(e.analysis.heat.hoveredCell?.delta.triangles).toBe(0);
    expect(e.analysis.markers.stats.markers).toBe(0);
    e.redo();
    e.update(0.05);
    expect(e.analysis.markers.stats.markers).toBeGreaterThan(0);
    e.session.apply(HOUSE, { dx: 1000 });
    e.update(0.05);
    expect(e.analysis.heat.cellAt(1100, 100)?.delta.triangles).toBeGreaterThan(0);
  });
  test('a marker tap navigates, a cancelled, dragged or stale tap never changes the scene', () => {
    const e = setup();
    e.session.apply(HOUSE, { dx: 100, dz: 100 });
    e.analysis.setEnabled('issues', true);
    const issue = e.store.plan.diagnostics.issues.find(i => i.kind === 'building-overlap')!;
    expect(issue).toBeDefined();
    const moves: number[][] = [];
    e.camera.rts.focus = (x, z, h) => {
      moves.push([x, z, h ?? 0]);
    };
    // Projection is independently covered on a real camera in cb-b4-issue-markers.
    e.analysis.markers.pick = () => issue;
    const before = e.api.sessionText();
    click(100, 100);
    expect(moves).toEqual([[...issue.at, 120]]);
    expect(e.selected).toBe(-1);
    pointer('pointerdown', 100, 100);
    pointer('pointercancel', 100, 100);
    pointer('pointerdown', 100, 100);
    pointer('pointermove', 120, 105);
    pointer('pointerup', 120, 105);
    expect(e.api.sessionText()).toBe(before);
    pointer('pointerdown', 100, 100);
    e.session.apply(HOUSE, { dx: 0, dz: 0 });
    pointer('pointerup', 100, 100);
    expect(moves).toHaveLength(1);
  });
  test('a different package hides prices without blocking edits, traffic or problems', () => {
    h = open(undefined, {}, { cityPackage: { ...cityPackage, worldVersion: 'other' } });
    const e = h.editor;
    e.analysis.setEnabled('budget', true);
    expect(e.api.budget()).toMatchObject({ ok: false, reason: 'world' });
    expect(h.scene.getMeshByName(BUDGET_MESH_NAME)).toBeNull();
    e.analysis.setEnabled('traffic', true);
    e.analysis.setEnabled('issues', true);
    e.session.apply(HOUSE, { dx: 100, dz: 100 });
    e.update(0.05);
    expect(e.analysis.activeCars).toBeGreaterThan(0);
    expect(e.analysis.markers.stats.markers).toBeGreaterThan(0);
    expect(e.api.issues().map(i => i.kind)).toContain('building-overlap');
  });
});
