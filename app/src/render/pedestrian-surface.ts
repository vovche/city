// Pure road/way surface model for city pedestrians: parses drive.json roads and
// optional footways/paths/sidewalks, derives carriageway widths (metadata or
// OSM-class defaults) and answers whether a point is on the carriageway.
import type { DriveSurface } from '../drive/drive';

/** Optional road metadata carried as row[2] when a package exports widths/lanes. */
export interface PedestrianRoadMeta {
  /** Total carriageway width, metres. */
  widthM?: number;
  /** Lane count, used when widthM is absent. */
  lanes?: number;
  /** Optional sidewalk/footway centre offset from the kerb, metres. */
  sidewalkSetbackM?: number;
}

/** `[kind, [[x, z], …], metadata?]` way row shared by roads and walkway arrays. */
export type PedestrianWayRow = [string, number[][], PedestrianRoadMeta?] | [string, number[][]];

export type PedestrianSurface = Omit<DriveSurface, 'roads' | 'regionRoads'> & {
  roads?: PedestrianWayRow[];
  regionRoads?: PedestrianWayRow[];
  /** Explicit OSM walkable ways when the package exports them. */
  footways?: PedestrianWayRow[];
  footpaths?: PedestrianWayRow[];
  paths?: PedestrianWayRow[];
  sidewalks?: PedestrianWayRow[];
  pedestrianWays?: PedestrianWayRow[];
};

export interface CarriagewaySegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
  kind: string;
}

/** Half road width by OSM class, m (centreline -> kerb). */
export const ROAD_HALF_WIDTH_M: Record<string, number> = {
  primary: 8.4,
  secondary: 6.6,
  tertiary: 4.5,
  residential: 3.0,
  unclassified: 3.2,
  living_street: 3.0,
  service: 2.5,
  track: 2.0,
};
const DEFAULT_HALF_WIDTH_M = 4.0;
export const DEFAULT_LANE_WIDTH_M = 3.25;
/** Footway centre sits this far beyond the kerb, m (brief: 1.0–2.0 m). */
export const SIDEWALK_SETBACK_M = 1.5;
/** OSM highway classes that are themselves walkable (no kerb offset). */
const WALKABLE_ROAD_KINDS = new Set([
  'pedestrian',
  'footway',
  'footpath',
  'path',
  'steps',
  'sidewalk',
]);
const WAY_ARRAY_KEYS = ['footways', 'footpaths', 'paths', 'sidewalks', 'pedestrianWays'] as const;

function asRow(value: unknown): [string, number[][], PedestrianRoadMeta?] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const kind = String(value[0] ?? 'unclassified');
  const raw = value[1];
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const points: number[][] = [];
  for (const point of raw) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const x = Number(point[0]);
    const z = Number(point[1]);
    if (Number.isFinite(x) && Number.isFinite(z)) points.push([x, z]);
  }
  if (points.length < 2) return null;
  const extra = value[2];
  const meta =
    extra && typeof extra === 'object' && !Array.isArray(extra)
      ? (extra as PedestrianRoadMeta)
      : undefined;
  return [kind, points, meta];
}

export function wayPoints(
  value: unknown,
): { kind: string; points: number[][]; meta?: PedestrianRoadMeta } | null {
  const row = asRow(value);
  if (!row) return null;
  return { kind: row[0], points: row[1], meta: row[2] };
}

/** Carriageway half width from explicit width/lane metadata or OSM class defaults. */
export function halfWidthForRoad(kind: string, meta?: PedestrianRoadMeta): number {
  const width = Number(meta?.widthM);
  if (Number.isFinite(width) && width > 0) return width / 2;
  const lanes = Number(meta?.lanes);
  if (Number.isFinite(lanes) && lanes > 0) return (lanes * DEFAULT_LANE_WIDTH_M) / 2;
  return ROAD_HALF_WIDTH_M[kind] ?? DEFAULT_HALF_WIDTH_M;
}

/** Sidewalk offset: road half width plus kerb setback, m. */
export function sidewalkOffsetFor(kind: string, meta?: PedestrianRoadMeta): number {
  const setback = Number(meta?.sidewalkSetbackM);
  return (
    halfWidthForRoad(kind, meta) +
    (Number.isFinite(setback) && setback >= 1 && setback <= 2 ? setback : SIDEWALK_SETBACK_M)
  );
}

export function isWalkableKind(kind: string): boolean {
  return WALKABLE_ROAD_KINDS.has(kind);
}

/** Carriageway segments for both city and region roads (walkable ways excluded). */
export function collectCarriageways(surface: PedestrianSurface): CarriagewaySegment[] {
  const segments: CarriagewaySegment[] = [];
  for (const rows of [surface.roads ?? [], surface.regionRoads ?? []]) {
    for (const raw of rows) {
      const way = wayPoints(raw);
      if (!way || isWalkableKind(way.kind)) continue;
      const halfWidth = halfWidthForRoad(way.kind, way.meta);
      for (let i = 0; i < way.points.length - 1; i++) {
        const a = way.points[i]!;
        const b = way.points[i + 1]!;
        segments.push({
          ax: a[0]!,
          az: a[1]!,
          bx: b[0]!,
          bz: b[1]!,
          halfWidth,
          kind: way.kind,
        });
      }
    }
  }
  return segments;
}

/** Explicit walkable polylines: direct OSM walkable roads and optional footway arrays. */
export function collectWalkways(
  surface: PedestrianSurface,
): { kind: string; points: number[][] }[] {
  const out: { kind: string; points: number[][] }[] = [];
  for (const rows of [surface.roads ?? [], surface.regionRoads ?? []]) {
    for (const raw of rows) {
      const way = wayPoints(raw);
      if (way && isWalkableKind(way.kind)) out.push({ kind: way.kind, points: way.points });
    }
  }
  for (const key of WAY_ARRAY_KEYS) {
    const rows = surface[key];
    if (!Array.isArray(rows)) continue;
    for (const raw of rows) {
      const way = wayPoints(raw);
      if (way) out.push({ kind: way.kind || key.slice(0, -1), points: way.points });
    }
  }
  return out;
}

function segmentDistance(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  x: number,
  z: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 <= 1e-12) return Math.hypot(x - ax, z - az);
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

/** True when (x, z) lies on a carriageway (within half width + clearance). */
export function isOnCarriageway(
  segments: readonly CarriagewaySegment[],
  x: number,
  z: number,
  clearanceM = 0,
): boolean {
  for (const seg of segments) {
    const pad = seg.halfWidth + clearanceM;
    if (
      x < Math.min(seg.ax, seg.bx) - pad ||
      x > Math.max(seg.ax, seg.bx) + pad ||
      z < Math.min(seg.az, seg.bz) - pad ||
      z > Math.max(seg.az, seg.bz) + pad
    ) {
      continue;
    }
    if (segmentDistance(seg.ax, seg.az, seg.bx, seg.bz, x, z) <= pad) return true;
  }
  return false;
}

/** Convenience pure test: is (x, z) on any carriageway of the surface? */
export function isCarriagewayPoint(
  surface: PedestrianSurface,
  x: number,
  z: number,
  clearanceM = 0,
): boolean {
  return isOnCarriageway(collectCarriageways(surface), x, z, clearanceM);
}
