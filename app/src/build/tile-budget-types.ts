// B4 budget layer: data types and index validation. Pure (no DOM, no Babylon).
// The index is produced by tools/city-tile-budget-index.ts from the GLB headers of the
// published Okhtyrka package; limits are copied from map/budgets.json (tier low).

export const TILE_BUDGET_FORMAT = 'bell-city.tile-budget-index';
export const TILE_BUDGET_VERSION = 1;

/** Cost of one tile as `budgets.py` sees it (bytes, triangles) plus draw primitives. */
export interface TileMetrics {
  /** GLB file size, bytes (chunks.json `bytes`) */
  bytes: number;
  /** triangles of every primitive (chunks.json `triangles`) */
  triangles: number;
  /** glTF primitives = draw calls of the tile; budgets.json has no limit for them */
  meshes: number;
}

/** Content families whose presence decides whether an addition opens new meshes. */
export type TileFamily = 'building' | 'road' | 'fence';
export const TILE_FAMILIES: readonly TileFamily[] = ['building', 'road', 'fence'];

export interface TileBudgetTile extends TileMetrics {
  id: string;
  /** column along +X and row along +Z; the id is `${col}_${row}` */
  col: number;
  row: number;
  /** families already present in the tile (one letter each: b, r, f) */
  families: string;
  /** Baked building geometry divided by total package footprint in this cell. */
  bakedBuildingTrianglesPerM2?: number;
}

/** Per-tile limits of one budgets.json tier; `meshes` is null because budgets.json has none. */
export interface TileBudgetLimits {
  tier: string;
  /** tiers.<tier>.tileNearBytesMax */
  bytes: number;
  /** tiers.<tier>.tileNearTrianglesMax */
  triangles: number;
  meshes: null;
  /** budgets.json tiers.<tier>.estimated */
  estimated: boolean;
  /** `map/budgets.json` version the limits were copied from */
  budgetsVersion: number;
}

/**
 * Approximate delta coefficients. They are NOT part of the base error check: the base comes
 * from the GLB headers and must equal chunks.json; these only price unbaked session changes.
 */
export interface TileBudgetModel {
  /** geometry bytes per triangle, median over tiles of (bytes − images) / triangles */
  bytesPerTriangle: number;
  /** building families (walls, roofs, windows…) per m² of footprint; least squares over tiles */
  buildingTrianglesPerM2: number;
  /** road families (carriageway, sidewalks, marking…) per metre of drive.json polyline */
  roadTrianglesPerM: number;
  /** generator constant: one fence span of FENCE_SPAN m = 2 panel + 4 post triangles */
  fenceTrianglesPerM: number;
  /** `private` zone: median footprint of a small house in the package, m² */
  privateHouseAreaM2: number;
  /** `private` zone: fence family triangles per small house in the package */
  privateFenceTrianglesPerPlot: number;
  /** parking/square/park: surface fill per polygon vertex (assumed, not calibrated) */
  zoneTrianglesPerVertex: number;
  /** median primitives a family adds to a tile that lacked it */
  familyMeshes: Record<TileFamily, number>;
  /** how each coefficient was obtained, e.g. "least squares over 100 tiles, R² 0.81" */
  sources: Record<string, string>;
}

export interface TileBudgetIndex {
  format: typeof TILE_BUDGET_FORMAT;
  version: typeof TILE_BUDGET_VERSION;
  /** package version: public/okhtyrka/world.version, equal to chunks.json `world` */
  world: string;
  /** min corner of the city tile grid, metres [x, z] */
  origin: [number, number];
  tileSize: number;
  grid: number;
  limits: TileBudgetLimits;
  model: TileBudgetModel;
  tiles: TileBudgetTile[];
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function validTile(t: unknown): t is TileBudgetTile {
  if (!record(t)) return false;
  return (
    typeof t.id === 'string' &&
    Number.isInteger(t.col) &&
    Number.isInteger(t.row) &&
    t.id === `${t.col}_${t.row}` &&
    [t.bytes, t.triangles, t.meshes].every(v => finite(v) && Number.isSafeInteger(v) && v >= 0) &&
    (t.bakedBuildingTrianglesPerM2 === undefined ||
      (finite(t.bakedBuildingTrianglesPerM2) && t.bakedBuildingTrianglesPerM2 >= 0)) &&
    typeof t.families === 'string' &&
    /^b?r?f?$/.test(t.families)
  );
}

/** Parses an index file; null for any other format, version or malformed body. */
export function parseTileBudgetIndex(raw: unknown): TileBudgetIndex | null {
  if (!record(raw) || raw.format !== TILE_BUDGET_FORMAT || raw.version !== TILE_BUDGET_VERSION)
    return null;
  const { world, origin, tileSize, grid, limits, model, tiles } = raw;
  if (typeof world !== 'string' || !world) return null;
  if (!Array.isArray(origin) || origin.length !== 2 || !origin.every(finite)) return null;
  if (
    !finite(tileSize) ||
    tileSize <= 0 ||
    !finite(grid) ||
    !Number.isSafeInteger(grid) ||
    grid <= 0
  )
    return null;
  if (!record(limits) || !finite(limits.bytes) || !finite(limits.triangles)) return null;
  if (
    limits.bytes <= 0 ||
    limits.triangles <= 0 ||
    limits.meshes !== null ||
    typeof limits.tier !== 'string' ||
    typeof limits.estimated !== 'boolean'
  )
    return null;
  if (!record(model) || !finite(model.bytesPerTriangle) || !record(model.familyMeshes)) return null;
  const meshes = model.familyMeshes;
  if (!TILE_FAMILIES.every(f => finite(meshes[f]) && meshes[f] >= 0)) return null;
  const coefficients = [
    'bytesPerTriangle',
    'buildingTrianglesPerM2',
    'roadTrianglesPerM',
    'fenceTrianglesPerM',
    'privateHouseAreaM2',
    'privateFenceTrianglesPerPlot',
    'zoneTrianglesPerVertex',
  ];
  if (!coefficients.every(k => finite(model[k]) && (model[k] as number) >= 0)) return null;
  if (!Array.isArray(tiles) || !tiles.every(validTile)) return null;
  if (
    tiles.length !== grid * grid ||
    tiles.some(t => t.col < 0 || t.row < 0 || t.row >= grid || t.col >= grid)
  )
    return null;
  if (new Set(tiles.map(t => t.id)).size !== tiles.length) return null;
  return raw as unknown as TileBudgetIndex;
}
