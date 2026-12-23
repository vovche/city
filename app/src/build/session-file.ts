// Both file versions use the original v1 key order for their common sections.
import {
  EDITS_FORMAT,
  EDITS_VERSION,
  normalise,
  isNum,
  byId,
  type EditSession,
  type BuildingEdit,
  type AddedBuilding,
  type Fence,
  type TreeEdit,
  type Pt,
} from './session-data';
import { parsePlan, validJsonKeys } from './session-validation';
import { fenceSwatch } from './palette';

const ordered = <T extends { id: string }>(list: readonly T[]): T[] => [...list].sort(byId);

/** A building edit as the file keeps it (only the changed fields). */
function fileBuilding(b: BuildingEdit): Record<string, number | string | true> {
  if (b.remove === true) return { id: b.id, remove: true };
  const out: Record<string, number | string> = { id: b.id };
  if (b.dx) out.dx = b.dx;
  if (b.dz) out.dz = b.dz;
  if (b.yaw) out.yaw = b.yaw;
  if (b.length && b.length !== 1) out.length = b.length;
  if (b.width && b.width !== 1) out.width = b.width;
  if (b.wall) out.wall = b.wall;
  if (b.roof) out.roof = b.roof;
  return out;
}

/** The file text: fixed key order, sorted by id, no timestamps — same session, same bytes. */
export function serialize(session: EditSession, worldHash: string): string {
  const clean = normalise(session);
  const v2 = !!(clean.roads?.length || clean.zones?.length || clean.treeAreas?.length);
  const file = {
    format: EDITS_FORMAT,
    version: v2 ? 2 : EDITS_VERSION,
    base: { worldHash },
    buildings: clean.buildings.map(fileBuilding),
    added: ordered(clean.added).map(a => ({
      id: a.id,
      x: a.x,
      z: a.z,
      yaw: a.yaw,
      length: a.length,
      width: a.width,
      levels: a.levels,
      wall: a.wall,
      roof: a.roof,
    })),
    fences: ordered(clean.fences).map(f => ({
      id: f.id,
      pts: f.pts,
      type: f.type,
      height: f.height,
    })),
    trees: ordered([...clean.trees, ...(clean.treeAreas ?? [])]),
    ...(v2 ? { roads: clean.roads ?? [], zones: clean.zones ?? [] } : {}),
  };
  return JSON.stringify(file, null, 1) + '\n';
}

export interface ParsedEdits {
  session: EditSession;
  /** `base.worldHash` of the file; null when absent. */
  worldHash: string | null;
}

function listOf(file: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const value = file[key];
  return Array.isArray(value)
    ? (value.filter(v => v && typeof v === 'object') as Record<string, unknown>[])
    : [];
}

function pointOf(value: unknown): Pt | null {
  if (!Array.isArray(value) || !isNum(value[0]) || !isNum(value[1])) return null;
  return [value[0], value[1]];
}

/**
 * Keep the legacy reader for v1. Import a mixed v2 overlay atomically.
 */
export function parseEdits(text: string, strictLegacy = false): ParsedEdits | null {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return null;
  }
  if (!root || typeof root !== 'object') return null;
  const file = root as Record<string, unknown>;
  if (
    file.format !== EDITS_FORMAT ||
    (file.version !== EDITS_VERSION && file.version !== 2) ||
    !validJsonKeys(text)
  )
    return null;
  if (file.version === 1 && ('roads' in file || 'zones' in file)) return null;
  const plan = file.version === 2 || strictLegacy ? parsePlan(file) : {};
  if (!plan) return null;
  const buildings: BuildingEdit[] = [];
  for (const raw of listOf(file, 'buildings')) {
    if (typeof raw.id !== 'string' || !raw.id) continue;
    if (raw.remove !== undefined && raw.remove !== true) continue;
    const next: BuildingEdit = { id: raw.id, dx: 0, dz: 0, yaw: 0 };
    let valid = true;
    for (const key of ['dx', 'dz', 'yaw', 'length', 'width'] as const) {
      const v = raw[key];
      if (v === undefined) continue;
      if (!isNum(v)) valid = false;
      else next[key] = v;
    }
    if (!valid) continue;
    for (const key of ['wall', 'roof'] as const) {
      if (typeof raw[key] === 'string') next[key] = raw[key];
    }
    if (raw.remove === true) next.remove = true;
    buildings.push(next);
  }
  const added: AddedBuilding[] = [];
  for (const raw of listOf(file, 'added')) {
    if (typeof raw.id !== 'string' || !raw.id) continue;
    // Both versions permit default materials. A session can become v1 again when
    // its final v2-only road or parcel is removed.
    const values = [raw.x, raw.z, raw.length, raw.width].map(v => (isNum(v) ? v : NaN));
    if (values.some(v => !Number.isFinite(v))) continue;
    added.push({
      id: raw.id,
      x: values[0]!,
      z: values[1]!,
      yaw: isNum(raw.yaw) ? raw.yaw : 0,
      length: values[2]!,
      width: values[3]!,
      levels: isNum(raw.levels) ? raw.levels : 1,
      wall: raw.wall as string,
      roof: raw.roof as string,
    });
  }
  const fences: Fence[] = [];
  for (const raw of listOf(file, 'fences')) {
    if (typeof raw.id !== 'string' || !raw.id) continue;
    const pts = (Array.isArray(raw.pts) ? raw.pts : [])
      .map(pointOf)
      .filter((p): p is Pt => p !== null);
    fences.push({
      id: raw.id,
      pts,
      type: raw.type as string,
      height: isNum(raw.height) ? raw.height : (fenceSwatch(raw.type as string)?.height ?? NaN),
    });
  }
  const trees: TreeEdit[] = [];
  for (const raw of listOf(file, 'trees')) {
    if (typeof raw.id !== 'string' || !raw.id || !isNum(raw.x) || !isNum(raw.z)) continue;
    trees.push({ id: raw.id, op: raw.op as 'add', x: raw.x, z: raw.z, kind: raw.kind as string });
  }
  const base = file.base as { worldHash?: unknown } | undefined;
  return {
    session: normalise({ buildings, added, fences, trees, ...plan }),
    worldHash: typeof base?.worldHash === 'string' ? base.worldHash : null,
  };
}

/** True when the file was made on another package (`base.worldHash` differs). */
export function hashMismatch(parsed: ParsedEdits, worldHash: string | null): boolean {
  return parsed.worldHash !== null && worldHash !== null && parsed.worldHash !== worldHash;
}

/**
 * The ids a package does not know (the generator may reject those records):
 * a base building that is not in `known`, or an `edit/<n>` change with no such added building.
 */
export function unknownIds(session: EditSession, known: ReadonlySet<string>): string[] {
  const placed = new Set(session.added.map(a => a.id));
  return session.buildings.filter(b => !known.has(b.id) && !placed.has(b.id)).map(b => b.id);
}
