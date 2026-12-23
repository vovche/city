// Hides a single parked car inside the tile GLB it is baked into. The generator merges all parked
// cars of one paint into one mesh per tile (car_white, car_glass, ...), and outdoor batching
// merges those part meshes once more into one per-tile parked-cars batch (vertex-coloured, with
// per-part vertex ranges in `metadata.parkedParts`), so a taken car cannot be toggled by node:
// its triangles inside the car's oriented footprint are collapsed to zero area and the position
// buffer is replaced once. The mask persists across tile unload/reload.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CAR_DIMENSIONS, CAR_PAINTS } from '../traffic/car-model';
import type { ParkedCarInfo } from './city-collision';

export const PARKED_PAINT_PARTS = [
  'car_white',
  'car_silver',
  'car_dark',
  'car_red',
  'car_blue',
  'car_green',
  'car_beige',
  'car_brown',
] as const;
const PARKED_PARTS = [
  ...PARKED_PAINT_PARTS,
  'car_glass',
  'car_tyre',
  'car_light',
  'car_light_red',
] as const;

const PARKED_BATCH_NAME = 'static/okhtyrka/parked-parts';

function partOf(mesh: AbstractMesh): string | null {
  for (const part of PARKED_PARTS) {
    const pattern = new RegExp(`(^|/)${part}$`);
    if (pattern.test(mesh.name ?? '') || pattern.test(mesh.material?.name ?? '')) return part;
  }
  return null;
}

/** True for a tile mesh that only contains baked generator parked-car boxes. */
export function isBakedParkedMesh(mesh: AbstractMesh): boolean {
  const name = mesh.name ?? '';
  if (name === PARKED_BATCH_NAME || name.endsWith('/parked-parts')) return true;
  if (partOf(mesh) !== null) return true;
  return parkedMeta(mesh) !== null;
}

/**
 * Hides every baked parked-car mesh of a freshly loaded tile once the licensed parked cars
 * take over the same footprints. No position buffer is rewritten: the whole parked batch and
 * any unbatched car parts are disabled, so the new thin instances are the only parked cars.
 */
export function hideBakedParkedCars(meshes: readonly AbstractMesh[]): number {
  let hidden = 0;
  for (const mesh of meshes) {
    if (!isBakedParkedMesh(mesh)) continue;
    mesh.isVisible = false;
    mesh.setEnabled(false);
    hidden++;
  }
  return hidden;
}

interface ParkedVertexPart {
  part: string;
  start: number;
  count: number;
}

/** Vertex ranges of each parked-car part inside a merged per-tile parked-cars batch. */
function parkedMeta(mesh: AbstractMesh): ParkedVertexPart[] | null {
  const raw = (mesh.metadata as { parkedParts?: unknown } | null | undefined)?.parkedParts;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const parts: ParkedVertexPart[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const { part, start, count } = row as Record<string, unknown>;
    if (
      typeof part !== 'string' ||
      typeof start !== 'number' ||
      typeof count !== 'number' ||
      start < 0 ||
      count <= 0
    )
      continue;
    parts.push({ part, start, count });
  }
  return parts.length > 0 ? parts : null;
}

const PAINT_INDEX: ReadonlyMap<string, number> = new Map(
  PARKED_PAINT_PARTS.map((part, index) => [part, index]),
);

function paintAtVertex(parts: readonly ParkedVertexPart[], vertex: number): number {
  for (const entry of parts) {
    if (vertex >= entry.start && vertex < entry.start + entry.count)
      return PAINT_INDEX.get(entry.part) ?? -1;
  }
  return -1;
}

export interface HideResult {
  paint: number | null;
  triangles: number;
}

/**
 * Collapses the triangles of the car's parts that fall inside its footprint, and reports which
 * paint mesh owned the body (`null` when the tile has no baked cars, e.g. the far variant).
 */
export function hideParkedCarInMeshes(
  meshes: readonly AbstractMesh[],
  car: ParkedCarInfo,
  baseY: number,
): HideResult {
  // Front direction is the model's nose (−z local); right is +x local.
  const fx = -Math.sin(car.yaw);
  const fz = -Math.cos(car.yaw);
  const rx = Math.cos(car.yaw);
  const rz = -Math.sin(car.yaw);
  const size = CAR_DIMENSIONS[car.kind];
  const hu = Math.max(car.length / 2, size.length / 2) + 0.12;
  const hv = Math.max(car.width / 2, size.width / 2) + 0.12;
  const low = baseY - 0.4;
  const high = baseY + Math.max(size.height, 2.1) + 0.4;
  let paint: number | null = null;
  let triangles = 0;
  for (const mesh of meshes) {
    const part = partOf(mesh);
    const meta = parkedMeta(mesh);
    if (!part && !meta) continue;
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    const indices = mesh.getIndices();
    if (!positions || !indices || indices.length < 3) continue;
    const raw = positions as Float32Array;
    const world = mesh.computeWorldMatrix(true).m;
    const vertCount = raw.length / 3;
    const wx = new Float32Array(vertCount);
    const wy = new Float32Array(vertCount);
    const wz = new Float32Array(vertCount);
    for (let i = 0; i < vertCount; i++) {
      const x = raw[i * 3]!;
      const y = raw[i * 3 + 1]!;
      const z = raw[i * 3 + 2]!;
      wx[i] = x * world[0]! + y * world[4]! + z * world[8]! + world[12]!;
      wy[i] = x * world[1]! + y * world[5]! + z * world[9]! + world[13]!;
      wz[i] = x * world[2]! + y * world[6]! + z * world[10]! + world[14]!;
    }
    const namedPaint = part ? (PAINT_INDEX.get(part) ?? -1) : -1;
    let collapsed = 0;
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const ia = indices[i]!;
      const ib = indices[i + 1]!;
      const ic = indices[i + 2]!;
      // Centroid test keeps a triangle whose corners straddle the box; vertices are tiny.
      const cxw = (wx[ia]! + wx[ib]! + wx[ic]!) / 3;
      const czw = (wz[ia]! + wz[ib]! + wz[ic]!) / 3;
      const cyw = (wy[ia]! + wy[ib]! + wy[ic]!) / 3;
      if (cyw < low || cyw > high) continue;
      const dx = cxw - car.x;
      const dz = czw - car.z;
      if (Math.abs(dx * fx + dz * fz) > hu || Math.abs(dx * rx + dz * rz) > hv) continue;
      if (paint === null) {
        const paintIndex = namedPaint >= 0 ? namedPaint : meta ? paintAtVertex(meta, ia) : -1;
        if (paintIndex >= 0) paint = paintIndex;
      }
      raw[ib * 3] = raw[ia * 3]!;
      raw[ib * 3 + 1] = raw[ia * 3 + 1]!;
      raw[ib * 3 + 2] = raw[ia * 3 + 2]!;
      raw[ic * 3] = raw[ia * 3]!;
      raw[ic * 3 + 1] = raw[ia * 3 + 1]!;
      raw[ic * 3 + 2] = raw[ia * 3 + 2]!;
      collapsed++;
    }
    if (collapsed === 0) continue;
    triangles += collapsed;
    // GLB position buffers are not updatable: replace the buffer with the collapsed copy.
    mesh.setVerticesData(VertexBuffer.PositionKind, raw, false);
  }
  return { paint, triangles };
}

interface MaskedCar {
  index: number;
  tileId: string;
  car: ParkedCarInfo;
  baseY: number;
  /** Mesh list already masked, so re-registering the same loaded tile is a no-op. */
  applied: readonly AbstractMesh[] | null;
  paint: number | null;
}

export interface ParkedMask {
  /**
   * Marks a package parked car as taken: hides its baked instance in the loaded near tile and
   * remembers it so a later tile reload hides it again. Returns the paint detected in the tile.
   */
  hide(index: number, car: ParkedCarInfo): HideResult;
  /** Re-applies every hidden car whose tile just (re)loaded. */
  applyTile(tileId: string): void;
  /** Number of masked cars (session). */
  count(): number;
  /** Total triangles collapsed so far (evidence/telemetry). */
  collapsedTriangles(): number;
}

export interface ParkedMaskOptions {
  /** Tile id containing a world point (nearest published chunk centre). */
  tileIdFor(x: number, z: number): string;
  /** Live meshes of one loaded tile. */
  meshesOf(tileId: string): readonly AbstractMesh[] | undefined;
  /** Terrain height (DEM) used to place the baked car's base, m. */
  baseHeight(x: number, z: number): number;
}

export function createParkedMask(options: ParkedMaskOptions): ParkedMask {
  const entries = new Map<number, MaskedCar>();
  let triangles = 0;
  const apply = (entry: MaskedCar): HideResult => {
    const meshes = options.meshesOf(entry.tileId);
    if (!meshes || meshes.length === 0 || entry.applied === meshes)
      return { paint: entry.paint, triangles: 0 };
    entry.applied = meshes;
    const result = hideParkedCarInMeshes(meshes, entry.car, entry.baseY);
    if (result.paint !== null) entry.paint = result.paint;
    triangles += result.triangles;
    return result;
  };
  return {
    hide(index, car) {
      const tileId = options.tileIdFor(car.x, car.z);
      const baseY = options.baseHeight(car.x, car.z) + 0.02;
      const entry: MaskedCar = {
        index,
        tileId,
        car,
        baseY,
        applied: null,
        paint: null,
      };
      entries.set(index, entry);
      return apply(entry);
    },
    applyTile(tileId) {
      for (const entry of entries.values()) {
        if (entry.tileId === tileId) apply(entry);
      }
    },
    count: () => entries.size,
    collapsedTriangles: () => triangles,
  };
}

/** Fallback paint when the tile with the baked car is not in near detail yet. */
export function fallbackParkedPaint(x: number, z: number): number {
  const hash = Math.abs(Math.floor(x * 73856093) ^ Math.floor(z * 19349663));
  return hash % CAR_PAINTS.length;
}
