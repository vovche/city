// Estimated tile cost of the session changes that are not baked yet. The package already holds
// edits.applied.json, so every record is priced as cost(current) − cost(applied): an applied,
// unchanged record costs nothing and a changed one only its difference. Coefficients are the
// approximate `model` of the index; `private` zones are kept apart as a rougher estimate.
// Pure (no DOM, no Babylon). Never blocks saving.
import type { Pt, Quad } from './geometry';
import type { AddedBuilding, BuildingEdit, EditSession, Fence, TreeEdit } from './session-data';
import type { RoadEdit, TreeArea, ZoneEdit } from './plan';
import { PRIVATE_DEFAULTS } from './plan';
import type { TileBudgetIndex, TileFamily } from './tile-budget-types';
import { polygonArea, spreadArea, spreadLine, spreadPoint, tileAt } from './tile-budget-spread';

const M2_PER_HA = 10_000;

export interface MetricsDelta {
  triangles: number;
  bytes: number;
  meshes: number;
}

export interface TileDelta extends MetricsDelta {
  /** trees.json instances (drawn at run time, not part of the tile GLB budget) */
  instancedTrees: number;
  /** `private` zones: plots × (house + yard fences), rougher than the rest */
  private: MetricsDelta;
}

export const EMPTY_TILE_DELTA: TileDelta = Object.freeze({
  triangles: 0,
  bytes: 0,
  meshes: 0,
  instancedTrees: 0,
  private: Object.freeze({ triangles: 0, bytes: 0, meshes: 0 }),
}) as TileDelta;

export interface SessionBudgetDelta {
  /** only tiles with a change; others are EMPTY_TILE_DELTA */
  tiles: Record<string, TileDelta>;
  /** changes outside the near city grid (region tiles are not part of this layer) */
  outside: TileDelta;
  /** ids that differ from the applied file but cannot be priced (unknown base object) */
  unresolved: string[];
  /** records that differ from the applied file */
  changed: number;
}

/** Package objects the session refers to by id. */
export interface BudgetBase {
  /** footprint of a package building as baked (applied edits included) */
  building?(id: string): Quad | undefined;
  /** polyline of a package road (`osm/<way>`) */
  road?(id: string): readonly Pt[] | undefined;
}

type Section = 'buildings' | 'added' | 'fences' | 'trees' | 'treeAreas' | 'roads' | 'zones';
const SECTIONS: readonly Section[] = [
  'buildings',
  'added',
  'fences',
  'trees',
  'treeAreas',
  'roads',
  'zones',
];
type Row = { id: string };

interface Acc {
  tri: Map<string | null, number>;
  priv: Map<string | null, number>;
  trees: Map<string | null, number>;
  /** families that gained triangles per tile (for new meshes) */
  grew: Map<string | null, Set<TileFamily>>;
  privGrew: Map<string | null, Set<TileFamily>>;
  unresolved: Set<string>;
}

function add(map: Map<string | null, number>, tile: string | null, v: number) {
  map.set(tile, (map.get(tile) ?? 0) + v);
}

class Pricer {
  private rates?: Map<string, number | undefined>;
  constructor(
    private readonly index: TileBudgetIndex,
    private readonly base: BudgetBase,
    private readonly acc: Acc,
  ) {}

  private sink(family: TileFamily | null, priv = false) {
    return (tile: string | null, amount: number) => {
      add(priv ? this.acc.priv : this.acc.tri, tile, amount);
      if (family && amount > 0) {
        const grew = priv ? this.acc.privGrew : this.acc.grew;
        if (!grew.has(tile)) grew.set(tile, new Set());
        grew.get(tile)!.add(family);
      }
    };
  }

  /** Emits sign × cost of one record. `applied` is the baseline row of the same id. */
  emit(section: Section, row: Row | undefined, sign: 1 | -1, applied: Row | undefined): void {
    if (!row) return;
    const m = this.index.model;
    const i = this.index;
    switch (section) {
      case 'buildings':
        return this.building(row as BuildingEdit, sign, applied as BuildingEdit | undefined);
      case 'added': {
        const a = row as AddedBuilding;
        // Footprint only: storeys are not part of the calibrated model.
        spreadPoint(
          i,
          [a.x, a.z],
          sign * a.length * a.width * m.buildingTrianglesPerM2,
          this.sink('building'),
        );
        return;
      }
      case 'fences':
        spreadLine(i, (row as Fence).pts, sign * m.fenceTrianglesPerM, this.sink('fence'));
        return;
      case 'trees': {
        const t = row as TreeEdit;
        spreadPoint(i, [t.x, t.z], sign, (tile, n) => add(this.acc.trees, tile, n));
        return;
      }
      case 'treeAreas': {
        const a = row as TreeArea;
        // `clear` removes trees.json instances only; their count is unknown here.
        if (a.op === 'scatter')
          spreadArea(i, a.poly, (sign * polygonArea(a.poly) * a.perHa) / M2_PER_HA, (tile, n) =>
            add(this.acc.trees, tile, n),
          );
        return;
      }
      case 'roads':
        return this.road(row as RoadEdit, sign);
      case 'zones':
        return this.zone(row as ZoneEdit, sign);
    }
  }

  private building(edit: BuildingEdit, sign: 1 | -1, applied: BuildingEdit | undefined) {
    const quad = this.base.building?.(edit.id);
    if (!quad) {
      this.acc.unresolved.add(edit.id);
      return;
    }
    // Recover the original footprint the generator starts from (undo the applied transform).
    const unbake = applied !== undefined && !applied.remove;
    const x = quad.reduce((s, p) => s + p[0], 0) / 4,
      z = quad.reduce((s, p) => s + p[1], 0) / 4;
    const cx = x - (unbake ? (applied.dx ?? 0) : 0);
    const cz = z - (unbake ? (applied.dz ?? 0) : 0);
    const area = polygonArea(quad) / (unbake ? (applied.length ?? 1) * (applied.width ?? 1) : 1);
    // Local stock: a demolition can only release the tile's existing building geometry.
    // A move carries its original cost with it, regardless of the destination's density.
    this.rates ??= new Map(this.index.tiles.map(t => [t.id, t.bakedBuildingTrianglesPerM2]));
    const k =
      this.rates.get(tileAt(this.index, x, z) ?? '') ?? this.index.model.buildingTrianglesPerM2;
    const sink = this.sink('building');
    spreadPoint(this.index, [cx, cz], -sign * area * k, sink);
    if (!edit.remove) {
      const scaled = area * (edit.length ?? 1) * (edit.width ?? 1);
      spreadPoint(this.index, [cx + (edit.dx ?? 0), cz + (edit.dz ?? 0)], sign * scaled * k, sink);
    }
  }

  private road(r: RoadEdit, sign: 1 | -1) {
    const k = this.index.model.roadTrianglesPerM;
    if (r.pts) spreadLine(this.index, r.pts, sign * k, this.sink('road'));
    else if (r.remove) {
      const pts = this.base.road?.(r.id);
      if (pts) spreadLine(this.index, pts, -sign * k, this.sink('road'));
      else this.acc.unresolved.add(r.id);
    }
    // Class, surface or fence mix of an existing way keeps its geometry count: no delta.
  }

  private zone(z: ZoneEdit, sign: 1 | -1) {
    const m = this.index.model;
    if (z.kind === 'none') return; // limits infill; what it prevents is unknown here
    if (z.kind !== 'private') {
      spreadArea(
        this.index,
        z.poly,
        sign * z.poly.length * m.zoneTrianglesPerVertex,
        this.sink(null),
      );
      return;
    }
    const plot = z.plot ?? PRIVATE_DEFAULTS.plot;
    const plots = polygonArea(z.poly) / (plot * plot);
    const perPlot =
      m.privateHouseAreaM2 * m.buildingTrianglesPerM2 + m.privateFenceTrianglesPerPlot;
    const sinkB = this.sink('building', true);
    const sinkF = this.sink('fence', true);
    spreadArea(this.index, z.poly, sign * plots, (tile, n) => {
      sinkB(tile, n * m.privateHouseAreaM2 * m.buildingTrianglesPerM2);
      sinkF(tile, n * (perPlot - m.privateHouseAreaM2 * m.buildingTrianglesPerM2));
    });
  }
}

const same = (a: Row | undefined, b: Row | undefined) => JSON.stringify(a) === JSON.stringify(b);

function newAcc(): Acc {
  return {
    tri: new Map(),
    priv: new Map(),
    trees: new Map(),
    grew: new Map(),
    privGrew: new Map(),
    unresolved: new Set(),
  };
}

function finish(index: TileBudgetIndex, acc: Acc, changed: number): SessionBudgetDelta {
  const m = index.model;
  const families = new Map(index.tiles.map(t => [t.id, t.families]));
  const newMeshes = (
    tile: string | null,
    grew: Set<TileFamily> | undefined,
    skip?: Set<TileFamily>,
  ) => {
    let n = 0;
    for (const f of grew ?? [])
      if (!skip?.has(f) && !(tile && families.get(tile)?.includes(f[0]!))) n += m.familyMeshes[f];
    return n;
  };
  const keys = new Set([...acc.tri.keys(), ...acc.priv.keys(), ...acc.trees.keys()]);
  const tiles: Record<string, TileDelta> = {};
  let outside: TileDelta = EMPTY_TILE_DELTA;
  for (const tile of keys) {
    const tri = Math.round(acc.tri.get(tile) ?? 0);
    const priv = Math.round(acc.priv.get(tile) ?? 0);
    const trees = Math.round(acc.trees.get(tile) ?? 0);
    const meshes = tri > 0 ? newMeshes(tile, acc.grew.get(tile)) : 0;
    const grew = acc.grew.get(tile);
    const d: TileDelta = {
      triangles: tri,
      bytes: Math.round(tri * m.bytesPerTriangle),
      meshes,
      instancedTrees: trees,
      private: {
        triangles: priv,
        bytes: Math.round(priv * m.bytesPerTriangle),
        meshes: priv > 0 ? newMeshes(tile, acc.privGrew.get(tile), meshes ? grew : undefined) : 0,
      },
    };
    if (!d.triangles && !d.private.triangles && !d.instancedTrees) continue;
    if (tile === null) outside = d;
    else tiles[tile] = d;
  }
  return { tiles, outside, unresolved: [...acc.unresolved].sort(), changed };
}

/**
 * Delta of the unbaked session against the applied baseline (edits.applied.json, or the empty
 * session when the package has none). Each id is priced once: cost(current) − cost(applied).
 */
export function estimateSessionDelta(
  index: TileBudgetIndex,
  current: EditSession,
  applied: EditSession,
  base: BudgetBase = {},
): SessionBudgetDelta {
  const acc = newAcc();
  const pricer = new Pricer(index, base, acc);
  let changed = 0;
  for (const section of SECTIONS) {
    const now = new Map(((current[section] ?? []) as Row[]).map(r => [r.id, r]));
    const then = new Map(((applied[section] ?? []) as Row[]).map(r => [r.id, r]));
    for (const id of new Set([...now.keys(), ...then.keys()])) {
      const a = now.get(id),
        b = then.get(id);
      if (same(a, b)) continue;
      changed++;
      pricer.emit(section, a, 1, b);
      pricer.emit(section, b, -1, b);
    }
  }
  return finish(index, acc, changed);
}

/** Price of one pending change (tool preview before a click): `after` replaces `before`. */
export function estimateChangeDelta<S extends Section>(
  index: TileBudgetIndex,
  section: S,
  before: NonNullable<EditSession[S]>[number] | undefined,
  after: NonNullable<EditSession[S]>[number] | undefined,
  applied?: NonNullable<EditSession[S]>[number],
  base: BudgetBase = {},
): SessionBudgetDelta {
  const acc = newAcc();
  const pricer = new Pricer(index, base, acc);
  if (same(after, before)) return finish(index, acc, 0);
  pricer.emit(section, after as Row | undefined, 1, applied as Row | undefined);
  pricer.emit(section, before as Row | undefined, -1, applied as Row | undefined);
  return finish(index, acc, 1);
}

/** Sum of two deltas (session + pending tool change). */
export function mergeDeltas(a: SessionBudgetDelta, b: SessionBudgetDelta): SessionBudgetDelta {
  const plus = (x: TileDelta = EMPTY_TILE_DELTA, y: TileDelta = EMPTY_TILE_DELTA): TileDelta => ({
    triangles: x.triangles + y.triangles,
    bytes: x.bytes + y.bytes,
    meshes: x.meshes + y.meshes,
    instancedTrees: x.instancedTrees + y.instancedTrees,
    private: {
      triangles: x.private.triangles + y.private.triangles,
      bytes: x.private.bytes + y.private.bytes,
      meshes: x.private.meshes + y.private.meshes,
    },
  });
  const tiles: Record<string, TileDelta> = {};
  for (const id of new Set([...Object.keys(a.tiles), ...Object.keys(b.tiles)]))
    tiles[id] = plus(a.tiles[id], b.tiles[id]);
  return {
    tiles,
    outside: plus(a.outside, b.outside),
    unresolved: [...new Set([...a.unresolved, ...b.unresolved])].sort(),
    changed: a.changed + b.changed,
  };
}
