import { isGroundSurface } from '../drive/surface-arrays';
import { batchLayer, exporterTile, fallbackTile } from './batch-family';
import { groundFamily } from './ground-family';
import { midpoint } from './tile-batches';
import { TileFlag, type TilePart } from './tile-binary';

interface ZoneGroup {
  ground: 'zone' | 'asphalt-road' | 'none';
  tile: string;
  rows: number[];
}

const allowed =
  TileFlag.packed | TileFlag.shortUv | TileFlag.repeatU | TileFlag.repeatV | TileFlag.twoSided;

function canonical(p: TilePart, ground: ZoneGroup['ground']) {
  const { name, material, flags, positions, values: v } = p;
  const bucket = exporterTile(name);
  const storage =
    ground === 'none'
      ? isGroundSurface(material) &&
        !(flags & ~TileFlag.twoSided) &&
        positions instanceof Float32Array &&
        p.normals instanceof Float32Array
      : !!(flags & TileFlag.packed) &&
        !(flags & ~allowed) &&
        positions instanceof Int16Array &&
        p.normals instanceof Int8Array &&
        !!(flags & TileFlag.shortUv) === p.uv instanceof Uint16Array;
  return (
    storage &&
    name === 'static/okhtyrka/' + (bucket ? bucket + '/' : '') + material &&
    /^[a-z0-9_-]+$/.test(material) &&
    !/tree_|region_tree|foliage|grass/.test(material) &&
    v[9] === 1 &&
    v[12] === 0 &&
    v[13] === 0 &&
    v[14] === 0 &&
    v[3]! > 0 &&
    v[3] === v[4] &&
    v[3] === v[5] &&
    v.subarray(0, 3).every(t => Number.isFinite(Math.fround(Math.abs(t) + v[3]!)))
  );
}

// The page still verifies texture identity, visibility and the actual merge
// before publishing the surface.
export function zoneGroups(parts: readonly TilePart[], consumed: ReadonlySet<number>) {
  const groups = new Map<string, ZoneGroup>();
  for (const [row, p] of parts.entries()) {
    if (consumed.has(row)) continue;
    const { name, material, image, flags, positions, values: v } = p;
    const ground = groundFamily(material, '');
    if (ground !== 'zone' && ground !== 'asphalt-road' && ground !== 'none') continue;
    if (flags & TileFlag.mask) continue;
    if (ground === 'none') {
      // Include non-surface peers until validation: they may share the late key.
      if (image !== null || p.uv !== null) continue;
    } else if (
      typeof image !== 'string' ||
      !/^atlases\/[0-9a-f]{16}\.(?:jpg|jpeg|webp|png)$/.test(image) ||
      !p.uv
    )
      continue;
    const bucket = exporterTile(name);
    const layer = batchLayer(name, material, false);
    if (layer !== (ground === 'zone' ? 'ground' : 'roads')) continue;
    const tile =
      bucket ??
      fallbackTile(midpoint(positions, 0) * v[3]! + v[0]!, midpoint(positions, 2) * v[5]! + v[2]!);
    // Vertex storage differs independently of the late material key. Validate
    // the whole group so an unsupported peer cannot yield a partial prediction.
    const state =
      flags &
      (ground === 'none'
        ? TileFlag.twoSided
        : TileFlag.repeatU | TileFlag.repeatV | TileFlag.twoSided);
    const key = [tile, layer, ground, image, state].join('|');
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { tile, ground, rows: [row] });
  }
  return [...groups.values()].filter(({ rows, ground }) => {
    if (rows.length < 2) return false;
    const names = new Set<string>();
    const flags = parts[rows[0]!]!.flags;
    for (const row of rows) {
      const part = parts[row]!;
      if (part.flags !== flags || !canonical(part, ground) || names.has(part.name)) return false;
      names.add(part.name);
    }
    return true;
  });
}
