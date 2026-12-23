// Read the package parallel arrays before dropping bad rows. Unidentified roads remain
// visible and participate in routing but cannot acquire a guessed edit target.
import { sha256Hex } from '../app/sha256';
import type { DriveSurface } from '../drive/drive';
import type { Pt } from './geometry';
import index from './okhtyrka-index.json';
import { isPlanId, osmId, validPoints, type RoadEdit, type RoadPolicy } from './plan';
import type { Road } from './session-data';

export interface Street extends Road {
  id: string | null;
  name: string;
}

export const noInfill = index.noInfill as unknown as readonly (readonly Pt[])[];

function legacyIds(drive: DriveSurface, worldHash: string | null): string[] | null {
  if (
    worldHash !== index.world ||
    !Array.isArray(drive.roads) ||
    drive.roads.length !== index.ids.length
  )
    return null;
  // world.json alone does not identify drive.json. The class, order and geometry of
  // every way must still match the audited extract.
  return sha256Hex(new TextEncoder().encode(JSON.stringify(drive.roads))) === index.shapes
    ? index.ids
    : null;
}

const endpoints = (pts: readonly Pt[]) => pts[0] + ';' + pts.at(-1);

/** Named polylines in drive.streets are simplified, with the original endpoints. Never
 * label a parallel road by proximity. Ambiguous names/paths cannot be bulk edited. */
export function packageRoads(drive: DriveSurface, worldHash: string | null): Street[] {
  const raw = drive.roads;
  if (!Array.isArray(raw)) return [];
  const ids = drive.roadIds === undefined ? legacyIds(drive, worldHash) : drive.roadIds;
  const aligned = Array.isArray(ids) && ids.length === raw.length ? ids : [];
  const seen = new Set<string>(),
    repeated = new Set<string>();
  for (const id of aligned)
    if (typeof id === 'string') {
      if (seen.has(id)) repeated.add(id);
      seen.add(id);
    }
  const names = new Map<string, string>();
  if (Array.isArray(drive.streets))
    for (const row of drive.streets) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !validPoints(row[1], 2, Infinity))
        continue;
      const key = endpoints(row[1]);
      names.set(key, names.has(key) ? '' : row[0].trim());
    }
  const out: Street[] = [];
  const used = new Map<string, Street>();
  for (const [i, row] of raw.entries()) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !validPoints(row[1], 2, Infinity))
      continue;
    const rawId = aligned[i];
    const id =
      typeof rawId === 'string' && !repeated.has(rawId) && (osmId(rawId) || isPlanId(rawId, 'r'))
        ? rawId
        : null;
    const pts = row[1];
    const key = endpoints(pts);
    const other = used.get(key);
    if (other) other.name = '';
    const road = { kind: row[0], pts, id, name: other ? '' : (names.get(key) ?? '') };
    used.set(key, road);
    out.push(road);
  }
  return out;
}

/** A baked r/n is managed by the full session, including when it was deleted since baking. */
export function effectiveRoads(
  base: readonly Street[],
  edits: readonly RoadEdit[],
  applied: readonly RoadEdit[] = [],
): Street[] {
  const byId = new Map(edits.map(r => [r.id, r]));
  const baked = new Set(applied.filter(r => r.pts).map(r => r.id));
  const result: Street[] = [];
  for (const road of base) {
    // Never interpret a missing sidecar as permission to replace a package road.
    if (road.id && isPlanId(road.id, 'r') && !baked.has(road.id)) {
      result.push({ ...road, id: null });
      continue;
    }
    const edit = road.id ? byId.get(road.id) : undefined;
    if (edit?.remove || edit?.pts || (road.id && baked.has(road.id))) continue;
    result.push(edit?.kind ? { ...road, kind: edit.kind } : road);
  }
  for (const r of edits) {
    if (r.pts && r.kind) result.push({ id: r.id, kind: r.kind, pts: r.pts, name: r.name ?? '' });
  }
  return result;
}

/** One action on all named OSM ways of a street. Existing overrides for other fields
 * remain per-way. A blank option restores inheritance from the generator. */
export function streetChange(
  rows: readonly RoadEdit[],
  ids: readonly string[],
  patch: RoadPolicy | 'remove' | 'reset',
): RoadEdit[] {
  const result = new Map(rows.map(r => [r.id, r]));
  for (const id of ids) {
    const previous = result.get(id);
    if (patch === 'remove') {
      if (osmId(id)) result.set(id, { id, remove: true });
      else result.delete(id);
    } else if (patch === 'reset') {
      if (!previous?.pts) result.delete(id);
    } else {
      const next: RoadEdit = { ...previous, id, ...patch };
      delete next.remove;
      if (!next.pts && !next.kind && !next.surface && !next.fences) result.delete(id);
      else result.set(id, next);
    }
  }
  return [...result.values()];
}
