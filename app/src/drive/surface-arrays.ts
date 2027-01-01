import { groundFamily } from '../render/ground-family';
import {
  MAX_CELLS,
  MAX_REFS,
  CELL_RANGE,
  surfaceKey,
  surfaceRow,
  surfaceGrid,
} from './surface-grid';
import { SURFACE_KINDS, surfaceKindOf, type SurfaceKind } from './surface-kind';

export const SURFACE_CELL_M = 8;
export const WATER_CELL_M = 32;
// Float32 rounding can separate a T-junction from its long edge by a fraction of a millimetre.
const PAVING_EDGE_M = 0.0005;
// Distinguish road asphalt from the default grip of unclassified faces and yards.
const ROAD_ASPHALT = SURFACE_KINDS.length;
const ROAD_PAVING =
  /^(?:outdoor-batch\/)?(?:\[ground:asphalt-road\]\/)?(?:region_)?road_(?:major|minor|service|concrete|sett)(?:\/|$)/;
const MIN_PROJECTED_AREA_M2 = 1e-7;
const EXTRA_SURFACE =
  /(?:^|\/)(region_road_(?:major|minor|service)|rail_ballast|region_rail|road_concrete|road_sett|path_river_(?:dirt|gravel)|house_path|floor_[a-z_]+__[0-9a-f]{6})(?:\/|$)/;
const WATER = /(^|\/)water($|\/|-)/i;

export function isGroundSurface(name: string, textureLabel = '') {
  return groundFamily(name, textureLabel) !== 'none' || EXTRA_SURFACE.test(name);
}
export function isWaterSurface(name: string, materialName = '') {
  return WATER.test(name) || WATER.test(materialName);
}

export interface SurfaceBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface SurfaceGeometry {
  /** Decoded xyz triples. Omit world for already transformed positions. */
  positions: ArrayLike<number>;
  indices: ArrayLike<number> | null;
  world?: ArrayLike<number>;
  /** Name of the material, for what the ground is made of. */
  material?: string;
}
export interface PreparedSurface {
  kind: 'ground' | 'water';
  bounds: SurfaceBounds;
  triangles: Float32Array | Float64Array;
  /** Sorted cell keys; offsets delimit each row in refs. */
  keys: Float64Array;
  offsets: Uint32Array;
  refs: Uint32Array;
  overflow: Uint32Array;
  /** Ground only: index into `SURFACE_KINDS` or the road asphalt tag per triangle. */
  kinds?: Uint8Array;
}

function emptyBounds(): SurfaceBounds {
  return { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
}
function include(
  b: SurfaceBounds,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
) {
  b.minX = Math.min(b.minX, ax, bx, cx);
  b.maxX = Math.max(b.maxX, ax, bx, cx);
  b.minZ = Math.min(b.minZ, az, bz, cz);
  b.maxZ = Math.max(b.maxZ, az, bz, cz);
}

function extract(meshes: Iterable<SurfaceGeometry>, ground?: SurfaceBounds, kinds?: number[]) {
  const out: number[] = [];
  for (const { positions: p, indices, world: w, material } of meshes) {
    const kind =
      material && ROAD_PAVING.test(material)
        ? ROAD_ASPHALT
        : SURFACE_KINDS.indexOf(surfaceKindOf(material ?? ''));
    if (p.length < 9 || (ground && !indices)) continue;
    const world = ground ? new Float64Array(p.length) : new Float32Array(p.length);
    if (!w) world.set(p);
    else
      for (let i = 0; i + 2 < p.length; i += 3) {
        const x = p[i]!,
          y = p[i + 1]!,
          z = p[i + 2]!;
        for (let j = 0; j < 3; j++)
          world[i + j] = x * w[j]! + y * w[j + 4]! + z * w[j + 8]! + w[j + 12]!;
      }
    for (let i = 0; i + 2 < (indices?.length ?? p.length / 3); i += 3) {
      const a = (indices?.[i] ?? i) * 3,
        b = (indices?.[i + 1] ?? i + 1) * 3,
        c = (indices?.[i + 2] ?? i + 2) * 3;
      if (a + 2 >= p.length || b + 2 >= p.length || c + 2 >= p.length) continue;
      const ax = world[a]!,
        az = world[a + 2]!,
        bx = world[b]!,
        bz = world[b + 2]!,
        cx = world[c]!,
        cz = world[c + 2]!;
      if (ground) {
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < MIN_PROJECTED_AREA_M2) continue;
        include(ground, ax, az, bx, bz, cx, cz);
      }
      kinds?.push(kind);
      out.push(ax, world[a + 1]!, az, bx, world[b + 1]!, bz, cx, world[c + 1]!, cz);
    }
  }
  return out;
}

// Survey roads can be 80 km from the origin. Keep their centimetre grid exact:
// Float32 rounding at a bridge end can land a wheel on the lower of two decks.
export function buildGroundTile(meshes: Iterable<SurfaceGeometry>, precise = false) {
  const bounds = emptyBounds();
  const kinds: number[] = [];
  const data = extract(meshes, bounds, kinds);
  const tile = build(precise ? Float64Array.from(data) : Float32Array.from(data), bounds);
  if (tile) tile.kinds = Uint8Array.from(kinds);
  return tile;
}
export function waterTriangles(meshes: Iterable<SurfaceGeometry>) {
  return Float32Array.from(extract(meshes));
}
export function buildWaterTile(triangles: Float32Array) {
  return build(
    triangles.length % 9 === 0
      ? triangles
      : triangles.slice(0, triangles.length - (triangles.length % 9)),
  );
}

// Faces spanning too many cells are tested directly.
const MAX_FACE_CELLS = 16384;
function build(
  triangles: PreparedSurface['triangles'],
  ground?: SurfaceBounds,
): PreparedSurface | null {
  if (!triangles.length) return null;
  const bounds = ground ?? emptyBounds();
  const size = ground ? SURFACE_CELL_M : WATER_CELL_M;
  const cells = surfaceGrid(ground, size, triangles.length / 9);
  const extra: number[] = [];
  let count = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    for (let j = i; j < i + 9; j++)
      if (!Number.isFinite(triangles[j])) throw new RangeError('Nonfinite surface');
    const ax = triangles[i]!,
      az = triangles[i + 2]!,
      bx = triangles[i + 3]!,
      bz = triangles[i + 5]!,
      cx = triangles[i + 6]!,
      cz = triangles[i + 8]!;
    if (!ground) include(bounds, ax, az, bx, bz, cx, cz);
    const x0 = Math.floor(Math.min(ax, bx, cx) / size),
      x1 = Math.floor(Math.max(ax, bx, cx) / size);
    const z0 = Math.floor(Math.min(az, bz, cz) / size),
      z1 = Math.floor(Math.max(az, bz, cz) / size);
    const n = (x1 - x0 + 1) * (z1 - z0 + 1);
    if (
      Math.min(x0, z0) < -CELL_RANGE ||
      Math.max(x1, z1) >= CELL_RANGE ||
      n > MAX_FACE_CELLS ||
      cells.size + n > MAX_CELLS ||
      count + n > MAX_REFS
    ) {
      extra.push(i / 9);
      continue;
    }
    count += n;
    cells.add(i / 9, x0, x1, z0, z1);
  }
  return {
    kind: ground ? 'ground' : 'water',
    bounds,
    triangles,
    ...cells.pack(count),
    overflow: Uint32Array.from(extra),
  };
}

export function surfaceBuffers(...tiles: (PreparedSurface | null)[]): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  for (const t of tiles)
    if (t)
      for (const a of [t.triangles, t.keys, t.offsets, t.refs, t.overflow, t.kinds]) {
        if (!a) continue;
        if (!(a.buffer instanceof ArrayBuffer)) throw new TypeError('Nontransferable surface');
        buffers.add(a.buffer);
      }
  return [...buffers];
}

/** Check grid structure at the worker boundary without rescanning geometry. */
export function isPreparedSurface(
  value: unknown,
  kind: PreparedSurface['kind'],
): value is PreparedSurface {
  if (!value || typeof value !== 'object') return false;
  const t = value as PreparedSurface;
  const { keys, offsets, refs, overflow, triangles, bounds: b } = t;
  if (
    t.kind !== kind ||
    !b ||
    ![b.minX, b.minZ, b.maxX, b.maxZ].every(Number.isFinite) ||
    b.minX > b.maxX ||
    b.minZ > b.maxZ ||
    !(
      triangles instanceof Float32Array ||
      (kind === 'ground' && triangles instanceof Float64Array)
    ) ||
    !triangles.length ||
    triangles.length % 9 ||
    !(keys instanceof Float64Array) ||
    keys.length > MAX_CELLS ||
    !(offsets instanceof Uint32Array) ||
    offsets.length !== keys.length + 1 ||
    offsets[0] !== 0 ||
    !(refs instanceof Uint32Array) ||
    refs.length > MAX_REFS ||
    offsets[keys.length] !== refs.length ||
    !(overflow instanceof Uint32Array)
  )
    return false;
  const count = triangles.length / 9;
  const indexed = count - overflow.length;
  if (indexed < 0 || refs.length < indexed || (!indexed && refs.length)) return false;

  // One bit per triangle. A face may span many rows, but never both grid and overflow.
  const seen = new Uint32Array(indexed ? Math.ceil(count / 32) : 0);
  let distinct = 0;
  for (let i = 0; i < keys.length; i++) {
    const start = offsets[i]!,
      end = offsets[i + 1]!;
    if (
      !Number.isSafeInteger(keys[i]) ||
      (i && keys[i]! <= keys[i - 1]!) ||
      start >= end ||
      end > refs.length ||
      end - start > indexed
    )
      return false;
    let previous = -1;
    for (let j = start; j < end; j++) {
      const ref = refs[j]!;
      if (ref <= previous || ref >= count) return false;
      previous = ref;
      const word = ref >>> 5,
        bit = 1 << (ref & 31);
      if (!(seen[word]! & bit)) {
        seen[word] = seen[word]! | bit;
        distinct++;
      }
    }
  }
  if (distinct !== indexed) return false;
  let previous = -1;
  for (let i = 0; i < overflow.length; i++) {
    const ref = overflow[i]!;
    if (ref <= previous || ref >= count || (indexed && seen[ref >>> 5]! & (1 << (ref & 31))))
      return false;
    previous = ref;
  }
  return true;
}

/** The topmost ground triangle at (x, z): its height and what it is made of. */
export function surfaceTopAt(
  tile: PreparedSurface,
  x: number,
  z: number,
): { y: number; kind: SurfaceKind } | null {
  const hit = { index: -1 };
  const y = surfaceHeightAt(tile, x, z, hit);
  if (y === null) return null;
  const tag = tile.kinds?.[hit.index];
  return {
    y,
    kind: tag === undefined || tag === ROAD_ASPHALT ? 'asphalt' : (SURFACE_KINDS[tag] ?? 'asphalt'),
  };
}

export function surfaceHeightAt(
  tile: PreparedSurface,
  x: number,
  z: number,
  hit?: { index: number },
  /** Nothing above this height counts. */
  limit = Infinity,
): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const { bounds: b, keys, offsets, refs, overflow, triangles } = tile;
  const ground = tile.kind === 'ground';
  if (ground && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) return null;
  const size = ground ? SURFACE_CELL_M : WATER_CELL_M;
  const row = surfaceRow(keys, surfaceKey(Math.floor(x / size), Math.floor(z / size)));
  const start = row < 0 ? 0 : offsets[row]!;
  const end = row < 0 ? 0 : offsets[row + 1]!;
  let best: number | null = null;
  for (let i = start; i < end + overflow.length; i++) {
    const o = (i < end ? refs[i]! : overflow[i - end]!) * 9;
    if (o >= triangles.length) continue;
    if (ground) {
      const x0 = triangles[o]!;
      const y0 = triangles[o + 1]!;
      const z0 = triangles[o + 2]!;
      const v0x = triangles[o + 3]! - x0;
      const v0z = triangles[o + 5]! - z0;
      const v1x = triangles[o + 6]! - x0;
      const v1z = triangles[o + 8]! - z0;
      const den = v0x * v1z - v1x * v0z;
      if (Math.abs(den) < 1e-12) continue;
      const px = x - x0;
      const pz = z - z0;
      let u = (px * v1z - v1x * pz) / den;
      let v = (v0x * pz - px * v0z) / den;
      if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) {
        if (
          triangles instanceof Float64Array ||
          u < -0.01 ||
          v < -0.01 ||
          u + v > 1.01 ||
          tile.kinds?.[o / 9] !== ROAD_ASPHALT
        )
          continue;
        // Clamp onto the actual face, then bound the correction in metres, not barycentric units.
        const sum = Math.max(1, Math.max(0, u) + Math.max(0, v));
        u = Math.max(0, u) / sum;
        v = Math.max(0, v) / sum;
        if (Math.hypot(px - u * v0x - v * v1x, pz - u * v0z - v * v1z) > PAVING_EDGE_M) continue;
      }
      const y = y0 + u * (triangles[o + 4]! - y0) + v * (triangles[o + 7]! - y0);
      if (!Number.isFinite(y) || y > limit) continue;
      if (best === null || y > best) {
        best = y;
        if (hit) hit.index = o / 9;
      }
    } else {
      const t = triangles;
      const ax = t[o]!;
      const ay = t[o + 1]!;
      const az = t[o + 2]!;
      const bx = t[o + 3]!;
      const by = t[o + 4]!;
      const bz = t[o + 5]!;
      const cx = t[o + 6]!;
      const cy = t[o + 7]!;
      const cz = t[o + 8]!;
      const denom = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(denom) < 1e-9) continue;
      const wa = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / denom;
      const wb = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / denom;
      const wc = 1 - wa - wb;
      if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
      const y = wa * ay + wb * by + wc * cy;
      if (!Number.isFinite(y)) continue;
      if (best === null || y > best) best = y;
    }
  }
  return best;
}
