// B4 «Бюджет» heat map: one mesh, nothing while hidden, colour-only updates, hover by world (x, z).
import { afterEach, describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  BUDGET_ALPHA_INDEX,
  BUDGET_MESH_NAME,
  BudgetOverlay,
} from '../../src/build/budget-overlay';
import { heatLayout, FILL_VERTS, HATCH_VERTS } from '../../src/build/budget-overlay-geometry';
import type { TileBudgetCell } from '../../src/build/tile-budget';
import { delta, fixtureHeat } from './cb-b4-heat-fixture';

let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());

function setup() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  let heights = 0;
  const layer = new BudgetOverlay(scene, () => (heights++, 5));
  const mesh = () => scene.getMeshByName(BUDGET_MESH_NAME) as Mesh | null;
  return { scene, layer, mesh, heights: () => heights };
}
const alphaAt = (m: Mesh, vertex: number) =>
  m.getVerticesData(VertexBuffer.ColorKind)![vertex * 4 + 3]!;

describe('B4 budget heat layer', () => {
  test('a hidden layer stores data but builds, samples and draws nothing', () => {
    const { layer, mesh, heights } = setup();
    layer.setData(fixtureHeat());
    expect(layer.hover(-120, -80)).toBeNull();
    expect(mesh()).toBeNull();
    expect(heights()).toBe(0);
    // Lookup alone still works for a widget while hidden.
    expect(layer.cellAt(-120, -80)?.id).toBe('0_0');
    expect(heights()).toBe(0);
  });

  test('one mesh under the plan with every tile, hatch only on over tiles', () => {
    const { scene, layer, mesh } = setup();
    layer.setData(fixtureHeat());
    layer.enabled = true;
    const m = mesh()!;
    expect(scene.meshes.filter(x => x.name.startsWith('edit/budget')).length).toBe(1);
    expect(m.isEnabled()).toBe(true);
    expect(m.alphaIndex).toBe(BUDGET_ALPHA_INDEX);
    expect(m.isPickable).toBe(false);
    const layout = heatLayout(6);
    expect(m.getTotalVertices()).toBe(layout.vertices);
    // Tile 2_0 is over (120 000 > 102 000), 0_0 is ok.
    expect(alphaAt(m, layout.hatch + 2 * HATCH_VERTS)).toBeGreaterThan(0);
    expect(alphaAt(m, layout.hatch)).toBe(0);
    // Fills grow with the level: ok < near < over.
    const fill = (t: number) => alphaAt(m, layout.fill + t * FILL_VERTS);
    expect(fill(0)).toBeLessThan(fill(1));
    expect(fill(1)).toBeLessThan(fill(2));
    layer.enabled = false;
    expect(m.isEnabled()).toBe(false);
  });

  test('new data over the same grid recolours without new geometry', () => {
    const { layer, mesh, heights } = setup();
    layer.setData(fixtureHeat());
    layer.setEnabled(true);
    const m = mesh()!;
    const positions = m.getVertexBuffer(VertexBuffer.PositionKind);
    const sampled = heights();
    layer.setData(fixtureHeat(delta({ '0_0': { triangles: 95_000 } })));
    expect(mesh()).toBe(m);
    expect(m.getVertexBuffer(VertexBuffer.PositionKind)).toBe(positions);
    expect(heights()).toBe(sampled);
    const layout = heatLayout(6);
    expect(alphaAt(m, layout.hatch)).toBeGreaterThan(0);
  });

  test('hover follows world (x, z), fires once per tile and clears outside the grid', () => {
    const { layer, mesh } = setup();
    const seen: (string | null)[] = [];
    layer.onHover = (c: TileBudgetCell | null) => seen.push(c?.id ?? null);
    layer.setData(fixtureHeat());
    layer.enabled = true;
    seen.length = 0;
    expect(layer.hover(-149, -99)?.id).toBe('0_0');
    expect(layer.hover(-101, -1)?.id).toBe('0_0');
    expect(layer.hover(149, 99)?.id).toBe('2_1');
    expect(layer.hover(151, 0)).toBeNull();
    expect(seen).toEqual(['0_0', '2_1', null]);
    const layout = heatLayout(6);
    const pos = mesh()!.getVerticesData(VertexBuffer.PositionKind)!;
    // Hidden hover ring collapses to the origin.
    expect(pos[layout.hover * 3]).toBe(0);
    layer.hover(0, 0);
    const ring = mesh()!.getVerticesData(VertexBuffer.PositionKind)!;
    expect(ring[layout.hover * 3 + 1]).toBeGreaterThan(5);
  });

  test('stale data hides the layer; dispose frees the mesh', () => {
    const { layer, mesh } = setup();
    layer.setData(fixtureHeat());
    layer.enabled = true;
    layer.hover(0, 0);
    layer.setData({ ok: false, reason: 'world', message: 'Індекс бюджету зібрано для іншого' });
    expect(mesh()!.isEnabled()).toBe(false);
    expect(layer.hoveredCell).toBeNull();
    layer.dispose();
    expect(mesh()).toBeNull();
  });
});
