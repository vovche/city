// B4 budget delta: unbaked session changes priced against edits.applied.json.
import { describe, expect, test } from 'bun:test';
import type { Quad } from '../../src/build/geometry';
import { EMPTY_SESSION, type EditSession } from '../../src/build/session-data';
import {
  estimateChangeDelta,
  estimateSessionDelta,
  mergeDeltas,
} from '../../src/build/tile-budget-delta';
import { tileBudgetHeatmap, type TileBudgetIndex } from '../../src/build/tile-budget';

// 2×2 tiles of 100 m from (0, 0); round coefficients keep the arithmetic readable.
const index: TileBudgetIndex = {
  format: 'bell-city.tile-budget-index',
  version: 1,
  world: 'fixture',
  origin: [0, 0],
  tileSize: 100,
  grid: 2,
  limits: {
    tier: 'low',
    bytes: 100_000,
    triangles: 1_000,
    meshes: null,
    estimated: true,
    budgetsVersion: 1,
  },
  model: {
    bytesPerTriangle: 20,
    buildingTrianglesPerM2: 1,
    roadTrianglesPerM: 2,
    fenceTrianglesPerM: 0.5,
    privateHouseAreaM2: 50,
    privateFenceTrianglesPerPlot: 10,
    zoneTrianglesPerVertex: 2,
    familyMeshes: { building: 7, road: 3, fence: 1 },
    sources: {},
  },
  tiles: [
    { id: '0_0', col: 0, row: 0, bytes: 50_000, triangles: 500, meshes: 10, families: 'brf' },
    { id: '1_0', col: 1, row: 0, bytes: 50_000, triangles: 500, meshes: 10, families: '' },
    { id: '0_1', col: 0, row: 1, bytes: 50_000, triangles: 500, meshes: 10, families: 'brf' },
    { id: '1_1', col: 1, row: 1, bytes: 79_000, triangles: 790, meshes: 10, families: 'brf' },
  ],
};
const session = (patch: Partial<EditSession>): EditSession => ({ ...EMPTY_SESSION, ...patch });
const added = { id: 'edit/1', x: 50, z: 50, yaw: 0, length: 10, width: 10, levels: 2 };
const quad: Quad = [
  [40, 40],
  [60, 40],
  [60, 50],
  [40, 50],
]; // 200 m² centred at (50, 45), as baked

describe('B4 session budget delta', () => {
  test('an applied, unchanged record costs nothing; a changed one only its difference', () => {
    const applied = session({ added: [added] });
    expect(estimateSessionDelta(index, applied, applied)).toMatchObject({ tiles: {}, changed: 0 });
    const bigger = session({ added: [{ ...added, length: 20 }] });
    const d = estimateSessionDelta(index, bigger, applied);
    expect(d.changed).toBe(1);
    expect(d.tiles['0_0']).toMatchObject({ triangles: 100, bytes: 2000, meshes: 0 });
    // Deleting an applied record gives back its cost.
    expect(estimateSessionDelta(index, EMPTY_SESSION, applied).tiles['0_0']!.triangles).toBe(-100);
  });

  test('the price of an existing house follows its source tile when it moves or disappears', () => {
    const local = {
      ...index,
      tiles: index.tiles.map(t => ({
        ...t,
        bakedBuildingTrianglesPerM2: t.id === '0_0' ? 0.12 : 0.66,
      })),
    };
    const base = { building: () => quad };
    const moved = estimateSessionDelta(
      local,
      session({ buildings: [{ id: 'osm/1', dx: 100 }] }),
      EMPTY_SESSION,
      base,
    );
    expect(moved.tiles['0_0']!.triangles).toBe(-24);
    expect(moved.tiles['1_0']!.triangles).toBe(24);
    const gone = estimateSessionDelta(
      local,
      session({ buildings: [{ id: 'osm/1', remove: true }] }),
      EMPTY_SESSION,
      base,
    );
    expect(gone.tiles['0_0']!.triangles).toBe(-24);
    const fresh = estimateSessionDelta(local, session({ added: [added] }), EMPTY_SESSION, base);
    expect(fresh.tiles['0_0']!.triangles).toBe(100);
  });

  test('a road across two tiles is split, not counted twice', () => {
    const road = {
      id: 'r/1',
      kind: 'residential' as const,
      pts: [
        [50, 50],
        [150, 50],
      ] as [number, number][],
    };
    const d = estimateSessionDelta(index, session({ roads: [road] }), EMPTY_SESSION);
    expect(d.tiles['0_0']!.triangles).toBe(100);
    expect(d.tiles['1_0']!.triangles).toBe(100);
    // Tile 1_0 had no road meshes: the first road opens them; 0_0 already had them.
    expect(d.tiles['1_0']!.meshes).toBe(3);
    expect(d.tiles['0_0']!.meshes).toBe(0);
    // A class change of an existing way keeps its geometry.
    const reclass = estimateSessionDelta(
      index,
      session({ roads: [{ id: 'osm/7', kind: 'tertiary' }] }),
      EMPTY_SESSION,
    );
    expect(reclass).toMatchObject({ tiles: {}, changed: 1, unresolved: [] });
  });

  test('removing a package road needs its polyline, otherwise it is reported once', () => {
    const removed = session({ roads: [{ id: 'osm/9', remove: true }] });
    expect(estimateSessionDelta(index, removed, EMPTY_SESSION).unresolved).toEqual(['osm/9']);
    const d = estimateSessionDelta(index, removed, EMPTY_SESSION, {
      road: () => [
        [10, 10],
        [60, 10],
      ],
    });
    expect(d.tiles['0_0']!.triangles).toBe(-100);
    expect(d.unresolved).toEqual([]);
  });

  test('base buildings: move, resize and remove, unbaking the applied transform', () => {
    const base = { building: (id: string) => (id === 'osm/1' ? quad : undefined) };
    const moved = session({ buildings: [{ id: 'osm/1', dx: 100, dz: 0, yaw: 0 }] });
    const d = estimateSessionDelta(index, moved, EMPTY_SESSION, base);
    expect(d.tiles['0_0']!.triangles).toBe(-200);
    expect(d.tiles['1_0']!.triangles).toBe(200);
    // Already applied as a 2× length: the baked 200 m² is 100 m² originally.
    const applied = session({ buildings: [{ id: 'osm/1', length: 2 }] });
    const gone = estimateSessionDelta(
      index,
      session({ buildings: [{ id: 'osm/1', remove: true }] }),
      applied,
      base,
    );
    expect(gone.tiles['0_0']!.triangles).toBe(-200);
    expect(estimateSessionDelta(index, moved, EMPTY_SESSION).unresolved).toEqual(['osm/1']);
  });

  test('fences and zones; trees are instanced and stay out of the tile budget', () => {
    const d = estimateSessionDelta(
      index,
      session({
        fences: [
          {
            id: 'f/1',
            pts: [
              [10, 10],
              [50, 10],
            ],
            type: 'fence_wood',
            height: 1.5,
          },
        ],
        trees: [{ id: 't/1', op: 'add', x: 150, z: 150, kind: 'birch' }],
        treeAreas: [
          {
            id: 't/2',
            op: 'scatter',
            poly: [
              [110, 10],
              [190, 10],
              [190, 60],
              [110, 60],
            ],
            kind: 'linden',
            perHa: 100,
          },
        ],
        zones: [
          {
            id: 'z/1',
            kind: 'park',
            poly: [
              [10, 110],
              [40, 110],
              [40, 140],
              [10, 140],
            ],
          },
          {
            id: 'z/2',
            kind: 'none',
            poly: [
              [60, 160],
              [90, 160],
              [90, 190],
              [60, 190],
            ],
          },
        ],
      }),
      EMPTY_SESSION,
    );
    expect(d.tiles['0_0']!.triangles).toBe(20);
    expect(d.tiles['1_1']).toMatchObject({ triangles: 0, instancedTrees: 1 });
    expect(d.tiles['1_0']).toMatchObject({ triangles: 0, instancedTrees: 40 });
    expect(d.tiles['0_1']!.triangles).toBe(8);
    expect(d.changed).toBe(5);
  });

  test('private zones are priced apart as plots × (house + fences)', () => {
    // 100 × 50 m in tile 1_1 at the default 22 m plot: 10.33 plots × (50 + 10) tr.
    const zone = {
      id: 'z/1',
      kind: 'private' as const,
      poly: [
        [100, 100],
        [200, 100],
        [200, 150],
        [100, 150],
      ] as [number, number][],
    };
    const d = estimateSessionDelta(index, session({ zones: [zone] }), EMPTY_SESSION);
    const cell = d.tiles['1_1']!;
    expect(cell.triangles).toBe(0);
    expect(cell.private.triangles).toBe(Math.round((5000 / 22 ** 2) * 60));
    expect(cell.private.bytes).toBe(cell.private.triangles * 20);
    const heat = tileBudgetHeatmap(index, { ok: true }, d);
    if (!heat.ok) throw Error(heat.message);
    const tile = heat.tiles.find(t => t.id === '1_1')!;
    expect(tile.baseUsage.level).toBe('ok');
    expect(tile.projected.triangles).toBe(790 + cell.private.triangles);
    expect(tile.usage.level).toBe('over');
    expect(heat.over).toEqual(['1_1']);
  });

  test('tool preview prices one change and merges with the session', () => {
    const preview = estimateChangeDelta(index, 'added', undefined, {
      ...added,
      id: 'edit/2',
      x: 150,
      z: 150,
    });
    expect(preview.tiles['1_1']).toMatchObject({ triangles: 100, bytes: 2000, meshes: 0 });
    const s = estimateSessionDelta(index, session({ added: [added] }), EMPTY_SESSION);
    const both = mergeDeltas(s, preview);
    expect(both.tiles['0_0']!.triangles + both.tiles['1_1']!.triangles).toBe(200);
    expect(both.changed).toBe(2);
    const outside = estimateChangeDelta(index, 'added', undefined, { ...added, x: -500 });
    expect(outside.outside.triangles).toBe(100);
  });
});
