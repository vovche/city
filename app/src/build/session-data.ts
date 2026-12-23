// Shared types and canonical forms of the v1/v2 session.
// Contract: map/edits.md. E1: move, rotate, remove; E2: size, colours, new buildings,
// fences, trees. Everything that reaches the file goes through `normalise`, so the same session
// always gives the same bytes.
import { FENCES, ROOFS, TREES, WALLS } from './palette';
import { canonicalRoad, canonicalZone, type RoadEdit, type ZoneEdit, type TreeArea } from './plan';
import { isEdited } from './geometry';

export const EDITS_FORMAT = 'bell-okhtyrka.edits';
export const EDITS_VERSION = 1;
/** Decimals kept in the file; 1 mm is far below anything an outline needs. */
const DECIMALS = 3;

/** One change to an existing building; absent fields mean "unchanged". */
export interface BuildingEdit {
  id: string;
  /** centre shift, metres; absent = unchanged */
  dx?: number;
  dz?: number;
  /** extra rotation, radians, counter-clockwise seen from above; absent = unchanged */
  yaw?: number;
  /** multipliers of the outline's own long (`length`) and short (`width`) side, 0.5..2 */
  length?: number;
  width?: number;
  /** palette materials; absent = the world's own */
  wall?: string;
  roof?: string;
  remove?: true;
}

/** A building that exists only in the session; id `edit/<n>`. */
export interface AddedBuilding {
  id: string;
  /** centre, metres */
  x: number;
  z: number;
  /** long axis, radians, counter-clockwise seen from above; 0 = east */
  yaw: number;
  /** metres */
  length: number;
  width: number;
  /** storeys, 1..12 */
  levels: number;
  wall?: string;
  roof?: string;
}

/** A fence run on the ground; id `f/<n>`. */
export interface Fence {
  id: string;
  /** at least two [x, z] points in order */
  pts: Pt[];
  type: string;
  /** metres, 0.5..3 */
  height: number;
}

/** A planted tree; id `t/<n>`. */
export interface TreeEdit {
  id: string;
  op: 'add';
  x: number;
  z: number;
  kind: string;
}

export interface EditSession {
  buildings: BuildingEdit[];
  added: AddedBuilding[];
  fences: Fence[];
  trees: TreeEdit[];
  /** These fields are omitted entirely for a v1 session. */
  roads?: RoadEdit[];
  zones?: ZoneEdit[];
  treeAreas?: TreeArea[];
}

export const EMPTY_SESSION: EditSession = { buildings: [], added: [], fences: [], trees: [] };

/** Limits of the generator (`build_data.py`, WT-112 block). */
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 2.0;
export const ADDED_MIN_M = 4;
export const ADDED_MAX_M = 80;
export const LEVELS_MAX = 12;
export const FENCE_HEIGHT_MIN = 0.5;
export const FENCE_HEIGHT_MAX = 3.0;
export const FENCE_PTS_MAX = 400;

/** Picks of the placing tools (toolbar + property panel). */
export interface ToolOptions {
  /** new building: size in metres, storeys, colours, and the turn of a plain click */
  length: number;
  width: number;
  levels: number;
  wall: string;
  roof: string;
  yaw: number;
  /** fence tool: type and height in metres */
  fence: string;
  fenceHeight: number;
  /** tree tool */
  tree: string;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** `prefix/<n>`: the lowest free number, so deleting one never renumbers the others. */
export function nextId(taken: readonly string[], prefix: string): string {
  const numbers = new Set<number>();
  for (const id of taken) {
    if (!id.startsWith(`${prefix}/`)) continue;
    const n = Number(id.slice(prefix.length + 1));
    if (Number.isInteger(n) && n > 0) numbers.add(n);
  }
  let n = 1;
  while (numbers.has(n)) n++;
  return `${prefix}/${n}`;
}

export type Pt = readonly [number, number];
export interface Road {
  kind: string;
  pts: readonly Pt[];
}

/** `[kind, [[x, z], …]]` rows from drive.json `roads`; malformed rows are dropped. */
export function parseRoads(value: unknown): Road[] {
  if (!Array.isArray(value)) return [];
  const roads: Road[] = [];
  for (const row of value) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !Array.isArray(row[1])) continue;
    const pts: [number, number][] = [];
    for (const p of row[1]) {
      if (Array.isArray(p) && isNum(p[0]) && isNum(p[1])) pts.push([p[0], p[1]]);
    }
    if (pts.length >= 2) roads.push({ kind: row[0], pts });
  }
  return roads;
}

export function isNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function roundValue(value: number): number {
  const rounded = Number(value.toFixed(DECIMALS));
  // A tiny negative shift must not leak into the file as "-0.001" or "-0".
  return Math.abs(rounded) < 10 ** -DECIMALS ? 0 : rounded;
}

/** The edit as the file keeps it: only non-zero fields (or `remove`); null when nothing is left. */
export function canonical(edit: BuildingEdit): BuildingEdit | null {
  if (edit.remove === true) return { id: edit.id, remove: true };
  const dx = roundValue(edit.dx ?? 0);
  const dz = roundValue(edit.dz ?? 0);
  const yaw = roundValue(edit.yaw ?? 0);
  const length = roundValue(clamp(edit.length ?? 1, SCALE_MIN, SCALE_MAX));
  const width = roundValue(clamp(edit.width ?? 1, SCALE_MIN, SCALE_MAX));
  const wall = WALLS.some(s => s.name === edit.wall) ? edit.wall : undefined;
  const roof = ROOFS.some(s => s.name === edit.roof) ? edit.roof : undefined;
  if (!isEdited({ dx, dz, yaw }) && length === 1 && width === 1 && !wall && !roof) return null;
  const out: BuildingEdit = { id: edit.id };
  if (dx !== 0) out.dx = dx;
  if (dz !== 0) out.dz = dz;
  if (yaw !== 0) out.yaw = yaw;
  if (length !== 1) out.length = length;
  if (width !== 1) out.width = width;
  if (wall) out.wall = wall;
  if (roof) out.roof = roof;
  return out;
}

export function byId(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function inPalette(list: readonly { name: string }[], name: unknown): name is string {
  return typeof name === 'string' && list.some(s => s.name === name);
}

/** An added building with the generator's limits applied; null when it cannot be one at all. */
export function cleanAdded(raw: AddedBuilding): AddedBuilding | null {
  const size = (value: number): number => roundValue(clamp(value, ADDED_MIN_M, ADDED_MAX_M));
  if (
    (raw.wall !== undefined && !inPalette(WALLS, raw.wall)) ||
    (raw.roof !== undefined && !inPalette(ROOFS, raw.roof))
  )
    return null;
  const levels = Math.round(raw.levels);
  if (!Number.isFinite(levels) || levels < 1) return null;
  return {
    id: raw.id,
    x: roundValue(raw.x),
    z: roundValue(raw.z),
    yaw: roundValue(raw.yaw),
    length: size(raw.length),
    width: size(raw.width),
    levels: clamp(levels, 1, LEVELS_MAX),
    wall: raw.wall,
    roof: raw.roof,
  };
}

/** A fence with the generator's limits applied; null when it has fewer than two points. */
export function cleanFence(raw: Fence): Fence | null {
  if (!inPalette(FENCES, raw.type)) return null;
  const pts = raw.pts.slice(0, FENCE_PTS_MAX).map(([x, z]) => [roundValue(x), roundValue(z)] as Pt);
  if (pts.length < 2) return null;
  const height = roundValue(clamp(raw.height, FENCE_HEIGHT_MIN, FENCE_HEIGHT_MAX));
  return { id: raw.id, pts, type: raw.type, height };
}

export function cleanTree(raw: TreeEdit): TreeEdit | null {
  if (raw.op !== 'add' || !inPalette(TREES, raw.kind)) return null;
  return { id: raw.id, op: 'add', x: roundValue(raw.x), z: roundValue(raw.z), kind: raw.kind };
}

export function normalise(session: EditSession): EditSession {
  return {
    ...(session.roads?.length ? { roads: session.roads.map(canonicalRoad).sort(byId) } : {}),
    ...(session.zones?.length
      ? {
          zones: session.zones.map(canonicalZone).sort(byId),
        }
      : {}),
    ...(session.treeAreas?.length
      ? { treeAreas: structuredClone(session.treeAreas).sort(byId) }
      : {}),
    buildings: session.buildings
      .map(canonical)
      .filter((b): b is BuildingEdit => b !== null)
      .sort(byId),
    added: session.added
      .map(cleanAdded)
      .filter((a): a is AddedBuilding => a !== null)
      .sort(byId),
    fences: session.fences
      .map(cleanFence)
      .filter((f): f is Fence => f !== null)
      .sort(byId),
    trees: session.trees
      .map(cleanTree)
      .filter((t): t is TreeEdit => t !== null)
      .sort(byId),
  };
}
