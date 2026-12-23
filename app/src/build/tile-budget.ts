// B4 «Бюджет» layer data: base cost of every near city tile, freshness against the loaded
// package, and the projected cost with an unbaked session delta. Pure (no DOM, no Babylon).
// The estimate is advisory: it never blocks saving; the real gate stays budgets.py after a bake.
import type {
  TileBudgetIndex,
  TileBudgetLimits,
  TileBudgetTile,
  TileMetrics,
} from './tile-budget-types';
import { EMPTY_TILE_DELTA, type SessionBudgetDelta, type TileDelta } from './tile-budget-delta';

export * from './tile-budget-types';

/**
 * Display band from docs/city-builder.md §3 (green < 80 %, yellow 80–100 %, red over). It is a UI
 * hint, not a budgets.json limit: only `over` matches the budgets.py rule `value <= limit`.
 */
export const NEAR_LIMIT_SHARE = 0.8;

export type BudgetLevel = 'ok' | 'near' | 'over';

/** What the editor has loaded: world.version text and the parsed chunks.json. */
export interface LoadedPackage {
  /** Dev preview index from the exact staged package. */
  budgetIndex?: unknown;
  worldVersion?: string;
  manifest?: {
    world?: string;
    chunks: readonly {
      id: string;
      bytes: number;
      triangles: number;
      centre?: readonly [number, number];
      bounds?: readonly [number, number, number, number];
    }[];
  };
}

export type IndexCheck =
  { ok: true } | { ok: false; reason: 'world' | 'tiles' | 'missing'; message: string };

/** Refuses an index built for another package; the layer then shows no numbers. */
export function checkTileBudgetIndex(
  index: TileBudgetIndex | null,
  loaded: LoadedPackage,
): IndexCheck {
  if (!index)
    return { ok: false, reason: 'missing', message: 'Немає індексу бюджету тайлів для пакета' };
  const world = loaded.worldVersion?.trim() ?? loaded.manifest?.world;
  if (!world || world !== index.world || (loaded.manifest?.world ?? world) !== index.world)
    return {
      ok: false,
      reason: 'world',
      message: `Індекс бюджету зібрано для ${index.world}, а завантажено ${world ?? 'невідомий пакет'}`,
    };
  if (loaded.manifest) {
    const byId = new Map(loaded.manifest.chunks.map(c => [c.id, c]));
    const stale = index.tiles.filter(t => {
      const c = byId.get(t.id);
      if (!c || c.bytes !== t.bytes || c.triangles !== t.triangles) return true;
      const expected = tileGeometry(index, t);
      return (
        c.centre?.some((v, i) => v !== expected.centre[i]) ||
        c.bounds?.some((v, i) => v !== expected.bounds[i])
      );
    });
    if (stale.length)
      return {
        ok: false,
        reason: 'tiles',
        message: `Індекс бюджету застарів: ${stale.length} тайлів не збігаються з chunks.json`,
      };
  }
  return { ok: true };
}

export interface TileGeometry {
  centre: [number, number];
  /** [minX, minZ, maxX, maxZ], metres */
  bounds: [number, number, number, number];
}

export function tileGeometry(
  index: TileBudgetIndex,
  tile: { col: number; row: number },
): TileGeometry {
  const minX = index.origin[0] + tile.col * index.tileSize;
  const minZ = index.origin[1] + tile.row * index.tileSize;
  const s = index.tileSize;
  return { centre: [minX + s / 2, minZ + s / 2], bounds: [minX, minZ, minX + s, minZ + s] };
}

export { tileAt as tileIdAt } from './tile-budget-spread';

export interface BudgetUsage {
  /** share of the limit, 1 = exactly at the limit */
  bytes: number;
  triangles: number;
  /** larger of the two */
  worst: number;
  level: BudgetLevel;
}

export function budgetUsage(m: TileMetrics, limits: TileBudgetLimits): BudgetUsage {
  const bytes = m.bytes / limits.bytes;
  const triangles = m.triangles / limits.triangles;
  const worst = Math.max(bytes, triangles);
  const over = m.bytes > limits.bytes || m.triangles > limits.triangles;
  return {
    bytes,
    triangles,
    worst,
    level: over ? 'over' : worst >= NEAR_LIMIT_SHARE ? 'near' : 'ok',
  };
}

export interface TileBudgetCell extends TileGeometry {
  id: string;
  col: number;
  row: number;
  /** the baked package (applied edits included) */
  base: TileMetrics;
  baseUsage: BudgetUsage;
  /** unbaked session changes relative to edits.applied.json */
  delta: TileDelta;
  /** base + delta (the `private` part included, see delta.private) */
  projected: TileMetrics;
  usage: BudgetUsage;
}

export type TileBudgetHeatmap =
  | {
      ok: true;
      world: string;
      limits: TileBudgetLimits;
      tiles: TileBudgetCell[];
      /** tiles whose projection stays within both limits */
      inBudget: number;
      over: string[];
      /** session changes the estimate could not price (unknown base object), counted once */
      unresolved: string[];
    }
  | { ok: false; reason: string; message: string };

function project(tile: TileBudgetTile, d: TileDelta): TileMetrics {
  return {
    bytes: Math.max(0, tile.bytes + d.bytes + d.private.bytes),
    triangles: Math.max(0, tile.triangles + d.triangles + d.private.triangles),
    meshes: Math.max(0, tile.meshes + d.meshes + d.private.meshes),
  };
}

/** Heat-map cells for the «Бюджет» layer; refuses (ok: false) on a stale index. */
export function tileBudgetHeatmap(
  index: TileBudgetIndex | null,
  check: IndexCheck,
  delta?: SessionBudgetDelta,
): TileBudgetHeatmap {
  if (!check.ok) return check;
  if (!index) return { ok: false, reason: 'missing', message: 'Немає індексу бюджету тайлів' };
  const tiles = index.tiles.map(tile => {
    const d = delta?.tiles[tile.id] ?? EMPTY_TILE_DELTA;
    const base: TileMetrics = { bytes: tile.bytes, triangles: tile.triangles, meshes: tile.meshes };
    const projected = project(tile, d);
    return {
      id: tile.id,
      col: tile.col,
      row: tile.row,
      ...tileGeometry(index, tile),
      base,
      baseUsage: budgetUsage(base, index.limits),
      delta: d,
      projected,
      usage: budgetUsage(projected, index.limits),
    };
  });
  return {
    ok: true,
    world: index.world,
    limits: index.limits,
    tiles,
    inBudget: tiles.filter(t => t.usage.level !== 'over').length,
    over: tiles.filter(t => t.usage.level === 'over').map(t => t.id),
    unresolved: delta?.unresolved ?? [],
  };
}
