import { SITE_PREFIX } from './okh-art/names';
import { copyPacked } from './batch-arrays';
import { batchKey, batchLayer, exporterTile, fallbackTile, parkedPart } from './batch-family';
import { groundFamily } from './ground-family';
import type { MeshLayerId } from './layer-families';
import { MAX_PACKET_BYTES, TileFlag, type TilePart } from './tile-binary';

interface Group {
  rows: number[];
  key: string;
  tile: string;
  layer: MeshLayerId;
}
export interface PreparedBatch extends Group {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

export function midpoint(p: TilePart['positions'], axis: number) {
  if (p instanceof Float32Array) {
    let min = Infinity,
      max = -Infinity;
    for (let i = axis; i < p.length; i += 3) {
      min = Math.min(min, p[i]!);
      max = Math.max(max, p[i]!);
    }
    return (min + max) * 0.5;
  }
  let min = 32767,
    max = -32768;
  for (let i = axis; i < p.length; i += 4) {
    min = Math.min(min, p[i]!);
    max = Math.max(max, p[i]!);
  }
  const normalized = (n: number) => Math.fround(Math.max(-1, n / 32767));
  return (normalized(min) + normalized(max)) * 0.5;
}

const layers = new Set<MeshLayerId>(['buildings', 'roads', 'fences', 'rail', 'props']);
function safe(part: TilePart) {
  const { name, material, values: v } = part;
  return (
    name === 'static/okhtyrka/' + material &&
    /^[a-z0-9_-]+$/.test(material) &&
    !(material in Object.prototype) &&
    // Legacy tree visibility matches region_tree anywhere, including without a trailing underscore.
    !/(tree_|region_tree|foliage|grass|hero_lod_|roof_flat|^car_|^water)/.test(material) &&
    part.positions instanceof Int16Array &&
    part.normals instanceof Int8Array &&
    (part.flags & ~TileFlag.twoSided) === TileFlag.packed &&
    v[3]! > 0 &&
    v[3] === v[4] &&
    v[3] === v[5] &&
    v[9] === 1 &&
    v[12] === 0 &&
    v[13] === 0 &&
    v[14] === 0 &&
    v.subarray(6, 9).every(c => c >= 0 && c <= 1) &&
    v.subarray(0, 3).every(t => Number.isFinite(Math.fround(Math.abs(t) + v[3]!)))
  );
}

// Inputs have passed readBinaryTile (including surface consistency and index bounds).
function groups(parts: readonly TilePart[]) {
  const result = new Map<string, Group>();
  for (const [row, part] of parts.entries()) {
    const { name, material, positions, values: v } = part;
    // Only skip rows outright if mergeable() rejects them or their key necessarily differs.
    if (
      part.uv ||
      part.image ||
      part.flags & TileFlag.mask ||
      parkedPart(name) ||
      name.startsWith('hero_lod_') ||
      name.startsWith(SITE_PREFIX) ||
      /^roof_flat$/i.test(material) ||
      groundFamily(material, '') !== 'none'
    )
      continue;
    const layer = batchLayer(name, material, false);
    if (!layers.has(layer)) continue;
    const tile =
      exporterTile(name) ??
      fallbackTile(midpoint(positions, 0) * v[3]! + v[0]!, midpoint(positions, 2) * v[5]! + v[2]!);
    const twoSidedLighting = !!(part.flags & TileFlag.twoSided);
    const key = batchKey({
      tile,
      layer,
      parked: false,
      canopy: false,
      ground: 'none',
      diffuseKey: '-',
      bumpKey: '-',
      transparencyMode: 0,
      zOffset: 0,
      zOffsetUnits: 0,
      alphaCutOff: 0.4,
      backFaceCulling: !twoSidedLighting,
      twoSidedLighting,
      useAlphaFromDiffuseTexture: false,
      hasUv: false,
      hasUv2: false,
      hasColors: false,
      sideOrientation: 1,
    });
    const group = result.get(key);
    if (group) group.rows.push(row);
    else result.set(key, { key, tile, layer, rows: [row] });
  }
  let remaining = MAX_PACKET_BYTES;
  return [...result.values()].filter(g => {
    if (g.rows.length < 2 || !g.rows.every(i => safe(parts[i]!))) return false;
    // Ten floats per vertex and one uint32 per index, bounded across the whole tile.
    const bytes = g.rows.reduce(
      (sum, i) => sum + (parts[i]!.positions.length / 4) * 40 + parts[i]!.indices.length * 4,
      0,
    );
    if (bytes > remaining) return false;
    remaining -= bytes;
    return true;
  });
}

export function planTileBatches(parts: readonly TilePart[]): PreparedBatch[] {
  return groups(parts).map(group => {
    const count = group.rows.reduce((n, i) => n + parts[i]!.positions.length / 4, 0);
    const size = group.rows.reduce((n, i) => n + parts[i]!.indices.length, 0);
    const positions = new Float32Array(count * 3),
      normals = new Float32Array(count * 3),
      colors = new Float32Array(count * 4),
      indices = new Uint32Array(size);
    let vertex = 0,
      index = 0;
    for (const row of group.rows) {
      const part = parts[row]!,
        v = part.values;
      const gamma = (n: number) => Math.pow(n, 1 / 2.2);
      copyPacked(
        { positions: part.positions as Int16Array, normals: part.normals as Int8Array },
        [v[3]!, v[0]!, v[1]!, v[2]!],
        vertex,
        positions,
        normals,
        colors,
        { r: gamma(v[6]!), g: gamma(v[7]!), b: gamma(v[8]!) },
      );
      for (const i of part.indices) indices[index++] = i + vertex;
      vertex += part.positions.length / 4;
    }
    return { ...group, positions, normals, colors, indices };
  });
}

/** Only pass planner outputs here. Packet views are never stored on a batch. */
export function preparedBatchBuffers(batches: readonly PreparedBatch[]): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  for (const b of batches) {
    for (const view of [b.positions, b.normals, b.colors, b.indices]) {
      if (view.buffer instanceof ArrayBuffer) buffers.add(view.buffer);
    }
  }
  return [...buffers];
}

/** Validate ownership and complete row membership against decoded BCT1. Recomputes
 * local bounds but doesn't rebuild or verify numeric payloads from the trusted worker. */
export function validPreparedBatches(
  parts: readonly TilePart[],
  value: unknown,
): value is PreparedBatch[] {
  if (!Array.isArray(value) || value.length > parts.length / 2) return false;
  const expected = groups(parts);
  if (value.length !== expected.length) return false;
  const seen = new Set<ArrayBufferLike>();
  for (const p of parts) {
    for (const view of [p.positions, p.normals, p.indices, p.values, p.uv, p.image]) {
      if (view && typeof view !== 'string') seen.add(view.buffer);
    }
  }
  return expected.every(({ rows, key, tile, layer }, i) => {
    const b = value[i];
    if (
      !b ||
      b.key !== key ||
      b.tile !== tile ||
      b.layer !== layer ||
      !Array.isArray(b.rows) ||
      b.rows.length !== rows.length ||
      !rows.every((r, j) => r === b.rows[j])
    )
      return false;
    const count = rows.reduce((n, r) => n + parts[r]!.positions.length / 4, 0);
    const size = rows.reduce((n, r) => n + parts[r]!.indices.length, 0);
    if (!(
      b.positions instanceof Float32Array &&
      b.positions.length === count * 3 &&
      b.normals instanceof Float32Array &&
      b.normals.length === count * 3 &&
      b.colors instanceof Float32Array &&
      b.colors.length === count * 4 &&
      b.indices instanceof Uint32Array &&
      b.indices.length === size
    ))
      return false;
    for (const view of [b.positions, b.normals, b.colors, b.indices]) {
      if (
        !(view.buffer instanceof ArrayBuffer) ||
        view.byteLength !== view.buffer.byteLength ||
        seen.has(view.buffer)
      )
        return false;
      seen.add(view.buffer);
    }
    return true;
  });
}
