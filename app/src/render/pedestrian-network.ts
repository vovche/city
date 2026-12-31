// Pure Okhtyrka sidewalk network: builds walkable lanes from OSM footway/path/
// sidewalk polylines when available and from road-centreline offsets validated
// against every carriageway; samples spawn candidates and local building density.
import { buildCarriagewayIndex } from './carriageway-index';
import {
  collectCarriageways,
  collectWalkways,
  halfWidthForRoad,
  isOnCarriageway,
  isWalkableKind,
  sidewalkOffsetFor,
  wayPoints,
  type CarriagewaySegment,
  type PedestrianSurface,
} from './pedestrian-surface';

export type { PedestrianSurface } from './pedestrian-surface';
export { isCarriagewayPoint } from './pedestrian-surface';

const MIN_PATH_LENGTH_M = 10;
const CANDIDATE_STEP_M = 11;
const DENSITY_RADIUS_M = 300;
const DENSITY_FULL_COUNT = 110;
export const MIN_PEDESTRIANS = 4;
export const MAX_PEDESTRIANS = 32;
export const PEDESTRIAN_HEIGHT_SCALE = 0.92;
/** Road/sidewalk overlay lift over the terrain grid, m (matches city walker). */
export const PEDESTRIAN_GROUND_LIFT_M = 0.12;
/** Sole clearance above the picked rendered surface, m. */
export const PEDESTRIAN_SOLE_LIFT_M = 0.01;

export type GroundWalkability = (x: number, z: number) => boolean;

export interface SidewalkPath {
  /** Flattened [x0,z0,x1,z1,...] lane centre points. */
  xs: number[];
  zs: number[];
  /** Cumulative arc length per point, m. */
  cum: number[];
  total: number;
  kind: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SidewalkNetwork {
  paths: SidewalkPath[];
  carriageways: CarriagewaySegment[];
  buildingX: Float32Array;
  buildingZ: Float32Array;
}

// Tie the index lifetime to the static road array without changing the network's data shape.
type RoadProbe = (x: number, z: number) => boolean;
const roadProbes = new WeakMap<CarriagewaySegment[], RoadProbe>();

export interface SidewalkCandidate {
  pathIndex: number;
  s: number;
  x: number;
  z: number;
  /** Unit tangent along increasing arc length. */
  tx: number;
  tz: number;
  dist: number;
  kind: string;
}

function offsetLane(
  points: number[][],
  side: 1 | -1,
  offset: number,
): { xs: number[]; zs: number[] } | null {
  const count = points.length;
  if (count < 2) return null;
  const xs: number[] = [];
  const zs: number[] = [];
  const normals: number[][] = new Array(count);
  for (let i = 0; i < count - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b[0]! - a[0]!;
    const dz = b[1]! - a[1]!;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) {
      normals[i] = [0, 0];
      continue;
    }
    normals[i] = [-dz / len, dx / len];
  }
  normals[count - 1] = normals[count - 2] ?? [0, 0];
  for (let i = 0; i < count; i++) {
    let nx = 0;
    let nz = 0;
    if (i > 0 && normals[i - 1]) {
      nx += normals[i - 1]![0]!;
      nz += normals[i - 1]![1]!;
    }
    if (i < count - 1 && normals[i]) {
      nx += normals[i]![0]!;
      nz += normals[i]![1]!;
    }
    const len = Math.hypot(nx, nz);
    if (len < 1e-5) continue;
    nx /= len;
    nz /= len;
    const x = points[i]![0]! + nx * side * offset;
    const z = points[i]![1]! + nz * side * offset;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (xs.length > 0) {
      const lx = xs[xs.length - 1]!;
      const lz = zs[zs.length - 1]!;
      if (Math.hypot(x - lx, z - lz) < 0.05) continue;
    }
    xs.push(x);
    zs.push(z);
  }
  if (xs.length < 2) return null;
  return { xs, zs };
}

/** A lane through these points; null when it is too short to walk on. */
export function buildPath(xs: number[], zs: number[], kind: string): SidewalkPath | null {
  const cum: number[] = [0];
  for (let i = 1; i < xs.length; i++) {
    const step = Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!);
    cum.push(cum[i - 1]! + step);
  }
  const total = cum[cum.length - 1]!;
  if (total < MIN_PATH_LENGTH_M) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const z = zs[i]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { xs, zs, cum, total, kind, minX, maxX, minZ, maxZ };
}

/** Splits a polyline at carriageway overlaps and keeps only valid runs. */
function appendValidRuns(
  xs: readonly number[],
  zs: readonly number[],
  kind: string,
  onRoad: RoadProbe,
  paths: SidewalkPath[],
): void {
  let runX: number[] = [];
  let runZ: number[] = [];
  const flush = (): void => {
    if (runX.length >= 2) {
      const path = buildPath(runX, runZ, kind);
      if (path) paths.push(path);
    }
    runX = [];
    runZ = [];
  };
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const z = zs[i]!;
    if (onRoad(x, z)) {
      flush();
      continue;
    }
    if (
      runX.length > 0 &&
      Math.hypot(x - runX[runX.length - 1]!, z - runZ[runZ.length - 1]!) < 0.05
    ) {
      continue;
    }
    runX.push(x);
    runZ.push(z);
  }
  flush();
}

function buildingCentres(surface: PedestrianSurface): { x: Float32Array; z: Float32Array } {
  const rows = [...(surface.buildings ?? []), ...(surface.regionBuildings ?? [])];
  const xs = new Float32Array(rows.length);
  const zs = new Float32Array(rows.length);
  let count = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 8) continue;
    const x0 = row[0],
      z0 = row[1],
      x1 = row[2],
      z1 = row[3];
    const x2 = row[4],
      z2 = row[5],
      x3 = row[6],
      z3 = row[7];
    const x = (x0! + x1! + x2! + x3!) * 0.25;
    const z = (z0! + z1! + z2! + z3!) * 0.25;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    xs[count] = x;
    zs[count] = z;
    count++;
  }
  return { x: xs.subarray(0, count), z: zs.subarray(0, count) };
}

/** Builds walkable lanes from footway/sidewalk ways and validated road offsets. */
export function buildSidewalkNetwork(surface: PedestrianSurface): SidewalkNetwork {
  const carriageways = collectCarriageways(surface);
  const onRoad = buildCarriagewayIndex(carriageways);
  roadProbes.set(carriageways, onRoad);
  const paths: SidewalkPath[] = [];
  for (const way of collectWalkways(surface)) {
    appendValidRuns(
      way.points.map(p => p[0]!),
      way.points.map(p => p[1]!),
      way.kind,
      onRoad,
      paths,
    );
  }
  const roadSets = [surface.roads ?? [], surface.regionRoads ?? []];
  for (const roads of roadSets) {
    for (const raw of roads) {
      const way = wayPoints(raw);
      if (!way || isWalkableKind(way.kind)) continue;
      const half = halfWidthForRoad(way.kind, way.meta);
      if (!(half > 0)) continue;
      const offset = sidewalkOffsetFor(way.kind, way.meta);
      for (const side of [-1, 1] as const) {
        const lane = offsetLane(way.points, side, offset);
        if (!lane) continue;
        appendValidRuns(lane.xs, lane.zs, way.kind, onRoad, paths);
      }
    }
  }
  const centers = buildingCentres(surface);
  return { paths, carriageways, buildingX: centers.x, buildingZ: centers.z };
}

/**
 * True when (x, z) is a usable sidewalk point: off every carriageway and, when
 * a live ground probe is supplied, actually on a sidewalk/footway/path surface.
 */
export function isSidewalkPoint(
  network: SidewalkNetwork,
  x: number,
  z: number,
  isWalkableGround?: GroundWalkability,
): boolean {
  const onRoad = roadProbes.get(network.carriageways);
  if (onRoad ? onRoad(x, z) : isOnCarriageway(network.carriageways, x, z)) return false;
  if (isWalkableGround && !isWalkableGround(x, z)) return false;
  return true;
}

/** Number of building footprints whose centre lies within 300 m of (x, z). */
export function densityNear(network: SidewalkNetwork, x: number, z: number): number {
  const xs = network.buildingX;
  const zs = network.buildingZ;
  const r2 = DENSITY_RADIUS_M * DENSITY_RADIUS_M;
  let count = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i]! - x;
    const dz = zs[i]! - z;
    if (dx * dx + dz * dz <= r2) count++;
  }
  return count;
}

/** District density -> number of active pedestrians: 4 in villages, `most` in the dense centre. */
export function targetPedestrianCount(buildingCount: number, most = MAX_PEDESTRIANS): number {
  const ratio = Math.min(1, Math.max(0, buildingCount / DENSITY_FULL_COUNT));
  return Math.round(MIN_PEDESTRIANS + (most - MIN_PEDESTRIANS) * ratio);
}

/** Samples a point and unit tangent at arc length `s` along a path. */
export function samplePath(path: SidewalkPath, s: number): [number, number, number, number] {
  const clamped = Math.min(path.total, Math.max(0, s));
  const cum = path.cum;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid]! <= clamped) lo = mid;
    else hi = mid;
  }
  const segLen = cum[hi]! - cum[lo]!;
  const alpha = segLen > 1e-6 ? (clamped - cum[lo]!) / segLen : 0;
  const ax = path.xs[lo]!;
  const az = path.zs[lo]!;
  const bx = path.xs[hi]!;
  const bz = path.zs[hi]!;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  return [ax + dx * alpha, az + dz * alpha, dx / len, dz / len];
}

export function samplePathAt(
  path: SidewalkPath,
  s: number,
  out: { x: number; z: number; tx: number; tz: number },
): void {
  const [x, z, tx, tz] = samplePath(path, s);
  out.x = x;
  out.z = z;
  out.tx = tx;
  out.tz = tz;
}

/** Sidewalk points within the annulus [minR, maxR] around (px, pz). */
export function sidewalkCandidates(
  network: SidewalkNetwork,
  px: number,
  pz: number,
  minR: number,
  maxR: number,
): SidewalkCandidate[] {
  const out: SidewalkCandidate[] = [];
  const minR2 = minR * minR;
  const maxR2 = maxR * maxR;
  for (let pathIndex = 0; pathIndex < network.paths.length; pathIndex++) {
    const path = network.paths[pathIndex]!;
    const cx = Math.min(Math.max(px, path.minX), path.maxX);
    const cz = Math.min(Math.max(pz, path.minZ), path.maxZ);
    const dx = cx - px;
    const dz = cz - pz;
    if (dx * dx + dz * dz > maxR2) continue;
    const margin = Math.min(4, path.total * 0.1);
    for (let s = margin; s <= path.total - margin; s += CANDIDATE_STEP_M) {
      const [x, z, tx, tz] = samplePath(path, s);
      const ddx = x - px;
      const ddz = z - pz;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 < minR2 || d2 > maxR2) continue;
      out.push({
        pathIndex,
        s,
        x,
        z,
        tx,
        tz,
        dist: Math.sqrt(d2),
        kind: path.kind,
      });
    }
  }
  return out;
}

/** Ground height on the city walkable surface (terrain + overlay lift). */
export function pedestrianGroundY(
  heightAt: (x: number, z: number) => number,
  x: number,
  z: number,
): number {
  return heightAt(x, z) + PEDESTRIAN_GROUND_LIFT_M;
}
