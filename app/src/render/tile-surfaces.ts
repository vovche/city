import {
  buildGroundTile,
  buildWaterTile,
  isGroundSurface,
  isWaterSurface,
  surfaceBuffers,
  waterTriangles,
  type PreparedSurface,
  type SurfaceGeometry,
} from '../drive/surface-arrays';
import type { PreparedBatch } from './tile-batches';
import type { TilePart } from './tile-binary';
import { zoneGroups } from './zone-groups';

interface Member {
  /** For ordinary ground merges only, material is a prefix and rows are in merge order. */
  zoneRows?: number[];
  /** Raw mesh name or the prepared batch name prefix, before its late ordinal. */
  name: string;
  material: string;
  batchTile: string | null;
  vertices: number;
  indices: number;
  world: number[];
}
interface Signature {
  members: Member[];
  triangleCount: number;
}
export interface PreparedTileSurfaces {
  ground: PreparedSurface | null;
  water: PreparedSurface | null;
  groundSignature: Signature;
  waterSignature: Signature;
}

function matrix(values?: Float32Array) {
  const [x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1] = values ?? [];
  return [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, y, z, 1];
}

function decode(p: TilePart['positions']) {
  if (p instanceof Float32Array) return p;
  const xyz = new Float32Array((p.length / 4) * 3);
  for (let i = 0, j = 0; i < p.length; i += 4) {
    for (let axis = 0; axis < 3; axis++) xyz[j++] = Math.fround(Math.max(-1, p[i + axis]! / 32767));
  }
  return xyz;
}

// Bound expansion independently of packet bytes (many indices may reuse three vertices).
// Decline oversized optional preparation before allocating decoded positions or triangle lists.
const MAX_SURFACE_VERTICES = 1_000_000;
const MAX_SURFACE_INDICES = 3_000_000;

/** Inputs are validated BCT1 rows and approved groups from planTileBatches.
 * The final merge appends retained batches after all surviving raw meshes. */
export function planTileSurfaces(
  parts: readonly TilePart[],
  batches: readonly PreparedBatch[],
): PreparedTileSurfaces {
  const consumed = new Set<number>();
  for (const batch of batches) for (const row of batch.rows) consumed.add(row);
  const groundMembers: Member[] = [],
    waterMembers: Member[] = [];
  const groundGeometry: SurfaceGeometry[] = [],
    waterGeometry: SurfaceGeometry[] = [];
  let verticesLeft = MAX_SURFACE_VERTICES,
    indicesLeft = MAX_SURFACE_INDICES;
  function reserve(vertices: number, indices: number) {
    verticesLeft -= vertices;
    indicesLeft -= indices;
    if (verticesLeft < 0 || indicesLeft < 0) throw new RangeError('Surface preparation limit');
  }
  function add(part: TilePart, batch?: PreparedBatch) {
    const name = batch ? `outdoor/batch/${batch.tile}/` : part.name;
    const material = batch
      ? `outdoor-batch/${part.material}/${batch.key}`
      : part.material === 'region_water'
        ? 'water'
        : part.material;
    const ground = isGroundSurface(material),
      water = isWaterSurface(name, material);
    if (!ground && !water) return;
    const { positions, indices } = batch ?? part;
    const vertices = positions.length / (positions instanceof Int16Array ? 4 : 3);
    reserve(vertices, indices.length);
    const world = matrix(batch ? undefined : part.values);
    const member = {
      name,
      material,
      batchTile: batch?.tile ?? null,
      vertices,
      indices: indices.length,
      world,
    };
    const geometry = { positions: decode(positions), indices, world, material };
    if (ground) {
      groundMembers.push(member);
      groundGeometry.push(geometry);
    }
    if (water) {
      waterMembers.push(member);
      waterGeometry.push(geometry);
    }
  }
  const zones = zoneGroups(parts, consumed);
  for (const zone of zones) for (const row of zone.rows) consumed.add(row);
  for (const [row, part] of parts.entries()) if (!consumed.has(row)) add(part);
  // Retained representatives and ordinary merges share the same insertion order.
  const groups: (PreparedBatch | (typeof zones)[number])[] = [...batches, ...zones];
  for (const group of groups.sort((a, b) => a.rows[0]! - b.rows[0]!)) {
    const first = parts[group.rows[0]!]!;
    if ('positions' in group) {
      add(first, group);
      continue;
    }
    const { tile, rows, ground: family } = group;
    const marker = family === 'none' ? '' : `[ground:${family}]/`;
    const member: Member = {
      name: `outdoor/batch/${tile}/`,
      material: `outdoor-batch/${marker}${first.material}/`,
      batchTile: tile,
      zoneRows: rows,
      vertices: 0,
      indices: 0,
      world: matrix(),
    };
    for (const row of rows) {
      const { positions, indices, values: v } = parts[row]!;
      const vertices = positions.length / (positions instanceof Int16Array ? 4 : 3);
      reserve(vertices, indices.length);
      member.vertices += vertices;
      member.indices += indices.length;
      // The merge writes Float32 world coordinates before projection. Keep
      // each source's local indices, avoiding another concatenated array.
      const xyz = positions instanceof Float32Array ? positions.slice() : decode(positions);
      for (let i = 0; i < xyz.length; i++) xyz[i] = xyz[i]! * v[3]! + v[i % 3]!;
      groundGeometry.push({ positions: xyz, indices, material: marker });
    }
    groundMembers.push(member);
  }
  const ground = buildGroundTile(groundGeometry);
  const water = buildWaterTile(waterTriangles(waterGeometry));
  return {
    ground,
    water,
    groundSignature: { members: groundMembers, triangleCount: (ground?.triangles.length ?? 0) / 9 },
    waterSignature: { members: waterMembers, triangleCount: (water?.triangles.length ?? 0) / 9 },
  };
}

export function tileSurfaceBuffers(plan: PreparedTileSurfaces): ArrayBuffer[] {
  return surfaceBuffers(plan.ground, plan.water);
}
