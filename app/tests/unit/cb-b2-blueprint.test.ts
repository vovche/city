import { afterEach, describe, expect, test } from 'bun:test';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Blueprint } from '../../src/build/blueprint';
import { hatch, Ink } from '../../src/build/plan-ink';
import { parcel, ribbon } from '../../src/build/plan-symbols';
import { insidePolygon, polygonArea } from '../../src/build/polygon';
import { EMPTY_SESSION, type EditSession } from '../../src/build/session';
import { click, open, pointer, type Harness } from './cb-b0-harness';

let h: Harness;
afterEach(() => h?.close());
const mesh = (name: string) => h.scene.getMeshByName('edit/' + name) as Mesh | null;
const redraw = () => h.editor.overlay.redraw();
const fixture = (): EditSession => ({
  ...EMPTY_SESSION,
  added: [1, 2].map(n => ({
    id: 'edit/' + n,
    length: 12,
    width: 8,
    x: 60 * n,
    z: 210,
    yaw: 0,
    levels: n,
    roof: 'roof_red',
    wall: 'house_brick_red',
  })),
  trees: [1, 2].map(n => ({ op: 'add', id: 't/' + n, kind: 'oak', x: 10 * n, z: 240 })),
  fences: [
    {
      id: 'f/1',
      type: 'fence_metal',
      height: 2,
      pts: [
        [50, 50],
        [80, 80],
      ],
    },
  ],
  roads: [
    {
      id: 'r/1',
      kind: 'residential',
      pts: [
        [210, 260],
        [270, 260],
      ],
    },
  ],
  zones: [
    {
      id: 'z/1',
      kind: 'park',
      poly: [
        [280, 280],
        [290, 300],
        [280, 300],
      ],
    },
  ],
});

describe('B2 blueprint', () => {
  test('concave parcels have only interior hatching and a triangulated fill of the exact area', () => {
    const shape = [
      [0, 0],
      [40, 0],
      [40, 40],
      [30, 40],
      [30, 10],
      [10, 10],
      [10, 40],
      [0, 40],
    ] as const;
    const lines = hatch(shape);
    expect(lines.length).toBeGreaterThan(6);
    for (const [a, b] of lines)
      for (const t of [0.1, 0.5, 0.9])
        expect(insidePolygon([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], shape)).toBe(
          true,
        );
    const ink = new Ink(() => 0);
    ink.fill(shape, '#ffffff', 0.3);
    let area = 0;
    for (let i = 0; i < ink.indices.length; i += 3) {
      area += polygonArea(
        ink.indices.slice(i, i + 3).map(k => [ink.positions[k * 3]!, ink.positions[k * 3 + 2]!]),
      );
    }
    expect(area).toBe(polygonArea(shape));
    parcel(ink, shape, 'park', 'selected');
    ribbon(
      ink,
      [
        [0, 0],
        [100, 0],
        [100, 120],
      ],
      'tertiary',
      'road',
    );
    expect(ink.colors.length / 4).toBe(ink.positions.length / 3);
    expect(Math.max(...ink.indices)).toBeLessThan(ink.positions.length / 3);
    expect(ink.positions.every(Number.isFinite)).toBe(true);
  });

  test('all same-colour roofs, tree instances and plan layers survive in individual batches', () => {
    h = open();
    h.editor.session.replace(fixture());
    redraw();
    const houses = mesh('proxy-houses')!;
    const xs = houses.getVerticesData('position')!.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeLessThan(60);
    expect(Math.max(...xs)).toBeGreaterThan(120);
    expect(houses.getBoundingInfo().boundingBox.maximum.y).toBeGreaterThan(6);
    expect(mesh('tree')!.thinInstanceCount).toBe(2);
    for (const name of ['proxy-houses', 'tree', 'fence', 'plan-roads', 'plan-zones']) {
      expect(mesh(name)?.isEnabled()).toBe(true);
      expect(mesh(name)?.isPickable).toBe(false);
    }
    const zoneBuffer = mesh('plan-zones')!.getVertexBuffer('position');
    const houseBuffer = houses.getVertexBuffer('position');
    h.editor.setCategory('roads');
    click(310, 350);
    for (let n = 0; n < 5; n++) {
      pointer('pointermove', 350 + n, 380);
      redraw();
      expect(mesh('plan-zones')!.getVertexBuffer('position')).toBe(zoneBuffer);
      expect(houses.getVertexBuffer('position')).toBe(houseBuffer);
    }
    expect(mesh('plan-draft')!.isEnabled()).toBe(true);
    h.editor.setLayer('roads', false);
    redraw();
    for (const name of ['plan-draft', 'plan-network', 'plan-roads', 'plan-nodes'])
      expect(mesh(name)?.isEnabled() ?? false).toBe(false);
    expect(
      h.scene.meshes.filter(m => m.name.startsWith('edit/') && m.isEnabled()).length,
    ).toBeLessThanOrEqual(30);
  });

  test('a moving segment reuses its buffers without stale positions, colours or bounds', () => {
    h = open();
    const layer = new Blueprint(h.scene, () => 0, 'edit/segment', -1);
    layer.draw(undefined, ink => ink.line([0, 0], [10, 0], 2, '#ff0000', 1));
    const batch = mesh('segment')!;
    const position = batch.getVertexBuffer('position');
    const colour = batch.getVertexBuffer('color');
    layer.draw(undefined, ink => ink.line([30, 40], [45, 40], 2, '#00ff00', 1));
    expect(batch.getVertexBuffer('position') === position).toBe(true);
    expect(batch.getVertexBuffer('color') === colour).toBe(true);
    expect(batch.getVerticesData('position')![0]).toBe(30);
    expect(Array.from(batch.getVerticesData('color')!.slice(0, 4))).toEqual([0, 1, 0, 1]);
    expect(batch.getBoundingInfo().boundingBox.maximum.x).toBe(45);
    expect(batch.getTotalIndices()).toBe(6);
    layer.draw(undefined, ink => ink.dot([0, 0], 1, '#ff0000'));
    expect(batch.getTotalIndices()).toBe(30);
    expect(batch.getTotalVertices()).toBe(12);
    layer.draw(undefined, () => {});
    expect(batch.isEnabled()).toBe(false);
    layer.draw(undefined, ink => ink.line([1, 1], [3, 1], 2, '#000000', 1));
    expect(batch.getTotalIndices()).toBe(6);
    expect(batch.isEnabled()).toBe(true);
    layer.dispose();
    expect(mesh('segment')).toBeNull();
  });

  test('the selected parcel keeps its handles between redraws and invalidates on drag', () => {
    h = open();
    const e = h.editor;
    e.session.replace(fixture());
    e.setCategory('zones');
    click(282, 294);
    expect(e.tools.zone.selected?.id).toBe('z/1');
    redraw();
    const buffer = () => mesh('plan-draft')!.getVerticesData('position');
    const selected = buffer();
    redraw();
    expect(buffer() === selected).toBe(true);
    pointer('pointerdown', 280, 280);
    pointer('pointermove', 278, 272);
    redraw();
    expect(buffer() === selected).toBe(false);
    expect(mesh('plan-draft')!.getBoundingInfo().boundingBox.minimum.z).toBeLessThan(275);
    // Crossing several hatch lines must only upload positions while the handle moves.
    const batch = mesh('plan-draft')!;
    const vertex = batch.getVertexBuffer('position');
    const colour = batch.getVerticesData('color');
    const indices = batch.getIndices();
    pointer('pointermove', 246, 248);
    redraw();
    expect(batch.getVertexBuffer('position') === vertex).toBe(true);
    expect(batch.getVerticesData('color') === colour).toBe(true);
    expect(batch.getIndices() === indices).toBe(true);
    expect(batch.getBoundingInfo().boundingBox.minimum.z).toBeLessThan(250);
    pointer('pointercancel', 246, 248);
    redraw();
    expect(mesh('plan-draft')!.getBoundingInfo().boundingBox.minimum.z).toBeGreaterThan(275);
    e.setLayer('ground', false);
    redraw();
    expect(mesh('plan-draft')!.isEnabled()).toBe(false);
  });

  test('reopening a baked session draws no changes and deleting baked objects adds demolition ink', () => {
    const applied = fixture();
    h = open(undefined, {}, { applied });
    const { editor } = h;
    redraw();
    expect(editor.mapState().dots).toEqual([]);
    expect(editor.unsaved).toBe(false);
    expect(editor.stats().changes).toBe(7);
    for (const name of ['proxy-houses', 'tree', 'fence', 'plan-roads', 'plan-zones'])
      expect(mesh(name)).toBeNull();
    editor.session.replace(EMPTY_SESSION);
    redraw();
    const dots = editor.mapState().dots;
    expect(dots).toHaveLength(7);
    expect(dots.every(dot => dot.hex === '#ff3326')).toBe(true);
    editor.setLayer('trees', false);
    expect(editor.mapState().dots).toHaveLength(5);
    editor.setLayer('trees', true);
    for (const name of ['proxy-houses', 'plan-trees', 'fence', 'plan-roads', 'plan-zones'])
      expect(mesh(name)?.isEnabled()).toBe(true);
    editor.undo();
    redraw();
    for (const name of ['proxy-houses', 'plan-trees', 'fence', 'plan-roads', 'plan-zones'])
      expect(mesh(name)?.isEnabled()).toBe(false);
    expect(editor.unsaved).toBe(false);
  });
});
