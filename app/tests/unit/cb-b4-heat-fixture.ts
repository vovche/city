// Small synthetic heat maps for the B4 «Бюджет» render tests (no package needed).
import type { SessionBudgetDelta, TileDelta } from '../../src/build/tile-budget-delta';
import {
  tileBudgetHeatmap,
  type TileBudgetHeatmap,
  type TileBudgetIndex,
} from '../../src/build/tile-budget';

export const LIMITS = {
  tier: 'low',
  bytes: 2_550_000,
  triangles: 102_000,
  meshes: null,
  estimated: true,
  budgetsVersion: 1,
} as const;

/** 3×2 grid of 100 m tiles from (−150, −100): ok, near, over in the first row. */
export function fixtureIndex(): TileBudgetIndex {
  const tri = [10_000, 90_000, 120_000, 20_000, 30_000, 40_000];
  return {
    format: 'bell-city.tile-budget-index',
    version: 1,
    world: 'test-world',
    origin: [-150, -100],
    tileSize: 100,
    grid: 3,
    limits: { ...LIMITS },
    model: {} as TileBudgetIndex['model'],
    tiles: tri.map((triangles, i) => {
      const col = i % 3,
        row = Math.floor(i / 3);
      return { id: `${col}_${row}`, col, row, bytes: 300_000, triangles, meshes: 7, families: '' };
    }),
  };
}

export function delta(tiles: Record<string, Partial<TileDelta>>): SessionBudgetDelta {
  const full: Record<string, TileDelta> = {};
  for (const [id, d] of Object.entries(tiles))
    full[id] = {
      triangles: 0,
      bytes: 0,
      meshes: 0,
      instancedTrees: 0,
      private: { triangles: 0, bytes: 0, meshes: 0 },
      ...d,
    };
  const zero = { triangles: 0, bytes: 0, meshes: 0, instancedTrees: 0 };
  return {
    tiles: full,
    outside: { ...zero, private: { triangles: 0, bytes: 0, meshes: 0 } },
    unresolved: [],
    changed: Object.keys(tiles).length,
  };
}

export function fixtureHeat(d?: SessionBudgetDelta): TileBudgetHeatmap {
  return tileBudgetHeatmap(fixtureIndex(), { ok: true }, d);
}
