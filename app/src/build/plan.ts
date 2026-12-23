// WT-136 v2 data. The planner uses the layout width (ROAD_WIDTH), independent of a
// particular rendering's lanes or the conservative building clearance gate.
import type { Pt } from './geometry';
import { FENCES, treeSwatch } from './palette';
import { polygonProblem, polygonsOverlap } from './polygon';

export const ROAD_KINDS = {
  residential: 'Житлова',
  tertiary: 'Третинна',
  service: 'Службова',
  track: 'Ґрунтівка',
  footway: 'Стежка',
  unclassified: 'Місцева',
  living_street: 'Житлова зона',
  pedestrian: 'Пішохідна',
} as const;
export const ROAD_WIDTH: Readonly<Record<string, number>> = {
  motorway: 22,
  trunk: 21,
  primary: 18,
  secondary: 15,
  tertiary: 11,
  residential: 7,
  unclassified: 7,
  service: 6,
  living_street: 7,
  pedestrian: 6,
  footway: 3,
  track: 4,
  path: 2.6,
  cycleway: 3.2,
  steps: 3,
};
export const SURFACES = {
  road_major: 'Магістральний асфальт',
  road_minor: 'Асфальт',
  road_service: 'Службовий асфальт',
  road_concrete: 'Бетон',
  road_gravel: 'Гравій',
  road_dirt: 'Ґрунт',
  path: 'Стежка',
} as const;
export const ZONE_KINDS = {
  none: 'Не будувати',
  parking: 'Парковка',
  square: 'Площа',
  park: 'Сквер',
  private: 'Садиби',
} as const;
export const ZONE_COLOUR = {
  none: '#e56a52',
  parking: '#5796ed',
  square: '#edac38',
  park: '#22ac78',
  private: '#b062aa',
} as const;
export const ROAD_FENCES = FENCES.filter(f => !['fence_green', 'fence_sheet'].includes(f.name));
export const MAX_PLAN_ID = 100_000;
export const MAX_ROAD_POINTS = 400;
export const MIN_ROAD_STEP_M = 1;
export const ROAD_NAME_LIMIT = 80;
export type RoadKind = keyof typeof ROAD_KINDS;
export type Surface = keyof typeof SURFACES;
export type ZoneKind = keyof typeof ZONE_KINDS;
export type FenceMix = Record<string, number>;
export interface RoadPolicy {
  kind?: RoadKind;
  surface?: Surface;
  fences?: FenceMix;
}
export interface RoadEdit extends RoadPolicy {
  id: string;
  pts?: Pt[];
  name?: string;
  remove?: true;
}
export const PRIVATE_DEFAULTS = { plot: 22, gableShare: 0.3 } as const;
export interface PrivatePolicy {
  plot?: number;
  gableShare?: number;
  fences?: FenceMix;
}
export interface ZoneEdit extends PrivatePolicy {
  id: string;
  kind: ZoneKind;
  poly: Pt[];
}
export type TreeArea =
  | { id: string; op: 'scatter'; poly: Pt[]; kind: string; perHa: number }
  | { id: string; op: 'clear'; poly: Pt[] };

export function roadLabel(kind: string): string {
  if (Object.hasOwn(ROAD_KINDS, kind)) return ROAD_KINDS[kind as RoadKind];
  return kind === 'primary' ? 'Головна' : kind === 'secondary' ? 'Другорядна' : kind;
}

export function isPlanId(id: string, prefix: 'r' | 'z'): boolean {
  return (
    id.startsWith(prefix + '/') &&
    /^[1-9][0-9]{0,5}$/.test(id.slice(2)) &&
    Number(id.slice(2)) <= MAX_PLAN_ID
  );
}

export const osmId = (id: string): boolean => /^osm\/(?:0|-?[1-9][0-9]*)$/.test(id);
export function planId(
  prefix: 'r' | 'z',
  entries: readonly { id: string | null }[],
): string | null {
  const used = new Set(entries.map(r => r.id));
  for (let n = 1; n <= MAX_PLAN_ID; n++) if (!used.has(prefix + '/' + n)) return prefix + '/' + n;
  return null;
}

export const tooClose = (pts: readonly Pt[]): boolean =>
  pts.some(
    ([x, z], i) => i > 0 && Math.hypot(x - pts[i - 1]![0], z - pts[i - 1]![1]) < MIN_ROAD_STEP_M,
  );

export function validMix(mix: unknown): mix is FenceMix {
  if (!mix || typeof mix !== 'object' || Array.isArray(mix)) return false;
  const entries = Object.entries(mix);
  return (
    entries.every(
      ([key, n]) =>
        ROAD_FENCES.some(f => f.name === key) &&
        typeof n === 'number' &&
        Number.isFinite(n) &&
        n >= 0,
    ) && entries.some(([, n]) => n > 0)
  );
}

export function validRoad(r: RoadEdit): boolean {
  if (typeof r.id !== 'string') return false;
  const fresh = isPlanId(r.id, 'r');
  if (!fresh && !osmId(r.id)) return false;
  if (r.remove !== undefined) return !fresh && r.remove === true && Object.keys(r).length === 2;
  if (r.kind !== undefined && (typeof r.kind !== 'string' || !Object.hasOwn(ROAD_KINDS, r.kind)))
    return false;
  if (
    r.surface !== undefined &&
    (typeof r.surface !== 'string' || !Object.hasOwn(SURFACES, r.surface))
  )
    return false;
  if (r.fences !== undefined && !validMix(r.fences)) return false;
  if (!fresh)
    return r.pts === undefined && r.name === undefined && !!(r.kind || r.surface || r.fences);
  if (r.name !== undefined && (typeof r.name !== 'string' || [...r.name].length > ROAD_NAME_LIMIT))
    return false;
  return !!r.kind && validPoints(r.pts, 2, MAX_ROAD_POINTS) && !tooClose(r.pts);
}

export function validPoints(rows: unknown, min: number, max: number): rows is Pt[] {
  return (
    Array.isArray(rows) &&
    rows.length >= min &&
    rows.length <= max &&
    rows.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
  );
}

export function validTreeArea(area: TreeArea): boolean {
  if (
    typeof area.id !== 'string' ||
    !area.id ||
    !validPoints(area.poly, 3, 200) ||
    polygonProblem(area.poly)
  )
    return false;
  if (area.op === 'clear') return Object.keys(area).length === 3;
  return (
    area.op === 'scatter' &&
    Object.keys(area).length === 5 &&
    typeof area.kind === 'string' &&
    !!treeSwatch(area.kind) &&
    Number.isInteger(area.perHa) &&
    area.perHa >= 10 &&
    area.perHa <= 400
  );
}

export function validPrivate({ plot, gableShare, fences }: PrivatePolicy): boolean {
  return (
    (plot === undefined || (Number.isFinite(plot) && plot >= 18 && plot <= 30)) &&
    (gableShare === undefined ||
      (Number.isFinite(gableShare) && gableShare >= 0 && gableShare <= 1)) &&
    (fences === undefined || validMix(fences))
  );
}

export function validZones(rows: readonly ZoneEdit[]): boolean {
  return rows.every(
    (z, i) =>
      typeof z.id === 'string' &&
      isPlanId(z.id, 'z') &&
      typeof z.kind === 'string' &&
      Object.hasOwn(ZONE_KINDS, z.kind) &&
      (z.kind === 'private'
        ? validPrivate(z)
        : z.plot === undefined && z.gableShare === undefined && z.fences === undefined) &&
      validPoints(z.poly, 3, 200) &&
      !polygonProblem(z.poly) &&
      !rows.some((other, j) => j < i && polygonsOverlap(z.poly, other.poly)),
  );
}

function sortedMix(mix: FenceMix): FenceMix {
  return Object.fromEntries(
    Object.keys(mix)
      .sort()
      .map(k => [k, mix[k]!]),
  );
}

export function privatePolicy(z: PrivatePolicy): PrivatePolicy {
  const policy: PrivatePolicy = {};
  if (z.plot !== undefined) policy.plot = z.plot;
  if (z.gableShare !== undefined) policy.gableShare = z.gableShare;
  if (z.fences) policy.fences = sortedMix(z.fences);
  return policy;
}

export function canonicalZone(z: ZoneEdit): ZoneEdit {
  return { id: z.id, kind: z.kind, poly: structuredClone(z.poly), ...privatePolicy(z) };
}

/** Stable property order even when an imported object arrived with different key order. */
export function canonicalRoad(r: RoadEdit): RoadEdit {
  if (r.remove) return { id: r.id, remove: true };
  const row: RoadEdit = { id: r.id };
  if (r.kind) row.kind = r.kind;
  if (r.pts) row.pts = r.pts.map(([x, z]) => [x, z]);
  if (r.surface) row.surface = r.surface;
  if (r.name !== undefined) row.name = r.name;
  if (r.fences) row.fences = sortedMix(r.fences);
  return row;
}
