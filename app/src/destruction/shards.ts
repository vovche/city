// Triangles cut out of a tile, ready to fly: interleaved vertices that can be sliced into planks.

/** position 3, normal 3, uv 2, colour 4 */
export const VERTEX = 12;
const TRIANGLE = VERTEX * 3;

/** One attribute as the mesh stores it; a value is the stored number times `scale`, −1 or more. */
export interface VertexColumn {
  data: ArrayLike<number>;
  /** Numbers per vertex, and entries of `data` from one vertex to the next. */
  size: number;
  stride: number;
  scale: number;
}

export interface ShardSource {
  /** In the world. */
  positions: ArrayLike<number>;
  /** In mesh axes; `matrix` turns them into the world. */
  normals: VertexColumn | null;
  /** World matrix of the mesh. */
  matrix: ArrayLike<number>;
  uvs: ArrayLike<number> | null;
  colors: VertexColumn | null;
  indices: ArrayLike<number>;
}

const valueAt = ({ data, stride, scale }: VertexColumn, v: number, i: number): number =>
  Math.max(data[v * stride + i]! * scale, -1);

/** Appends the normal of vertex `v` in world axes. */
function pushNormal({ normals, matrix: m }: ShardSource, v: number, out: number[]): void {
  const x = normals ? valueAt(normals, v, 0) : 0;
  const y = normals ? valueAt(normals, v, 1) : 0;
  const z = normals ? valueAt(normals, v, 2) : 0;
  const nx = x * m[0]! + y * m[4]! + z * m[8]!;
  const ny = x * m[1]! + y * m[5]! + z * m[9]!;
  const nz = x * m[2]! + y * m[6]! + z * m[10]!;
  const length = Math.hypot(nx, ny, nz) || 1;
  out.push(nx / length, ny / length, nz / length);
}

/** Copies triangles in world axes. Only their vertices are read: a tile has 36 000 of them. */
export function readShard(source: ShardSource, triangles: readonly number[]): number[] {
  const out: number[] = [];
  for (const t of triangles)
    for (let c = t * 3; c < t * 3 + 3; c++) {
      const v = source.indices[c]!;
      for (let i = 0; i < 3; i++) out.push(source.positions[v * 3 + i]!);
      pushNormal(source, v, out);
      for (let i = 0; i < 2; i++) out.push(source.uvs?.[v * 2 + i] ?? 0);
      for (let i = 0; i < 4; i++)
        out.push(source.colors && i < source.colors.size ? valueAt(source.colors, v, i) : 1);
    }
  return out;
}

/** Part of a convex polygon on one side of the line u = `at`, where u runs along (ux, uz). */
function clip(polygon: number[][], ux: number, uz: number, at: number, side: 1 | -1): number[][] {
  const out: number[][] = [];
  const inside = (v: number[]): number => side * (v[0]! * ux + v[2]! * uz - at);
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const da = inside(a);
    const db = inside(b);
    if (da >= 0) out.push(a);
    if (da >= 0 === db >= 0) continue;
    const t = da / (da - db);
    out.push(a.map((value, k) => value + (b[k]! - value) * t));
  }
  return out;
}

/** Cuts a shard across (ux, uz) at the ascending places `cuts`: one more shard than cuts. */
export function sliceShard(
  shard: readonly number[],
  ux: number,
  uz: number,
  cuts: readonly number[],
): number[][] {
  const slices: number[][] = Array.from({ length: cuts.length + 1 }, () => []);
  for (let t = 0; t < shard.length; t += TRIANGLE) {
    const triangle = [0, 1, 2].map(c => shard.slice(t + c * VERTEX, t + (c + 1) * VERTEX));
    slices.forEach((slice, i) => {
      let polygon = triangle;
      if (i > 0) polygon = clip(polygon, ux, uz, cuts[i - 1]!, 1);
      if (i < cuts.length && polygon.length) polygon = clip(polygon, ux, uz, cuts[i]!, -1);
      for (let k = 2; k < polygon.length; k++)
        slice.push(...polygon[0]!, ...polygon[k - 1]!, ...polygon[k]!);
    });
  }
  return slices;
}

export interface LocalShards {
  x: number;
  y: number;
  z: number;
  half: [number, number, number];
}

/**
 * Moves shards of one body from world axes into its own: x along (ux, uz), the middle at 0.
 * Returns the middle and the half sizes.
 */
export function localise(shards: readonly number[][], ux: number, uz: number): LocalShards | null {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const shard of shards)
    for (let v = 0; v < shard.length; v += VERTEX) {
      for (const at of [v, v + 3]) {
        const x = shard[at]!;
        const z = shard[at + 2]!;
        shard[at] = x * ux + z * uz;
        shard[at + 2] = z * ux - x * uz;
      }
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, shard[v + i]!);
        max[i] = Math.max(max[i]!, shard[v + i]!);
      }
    }
  if (min[0] === Infinity) return null;
  const middle = min.map((low, i) => (low + max[i]!) / 2);
  for (const shard of shards)
    for (let v = 0; v < shard.length; v += VERTEX)
      for (let i = 0; i < 3; i++) shard[v + i] = shard[v + i]! - middle[i]!;
  const [u, y, w] = middle as [number, number, number];
  return {
    x: u * ux - w * uz,
    y,
    z: u * uz + w * ux,
    half: min.map((low, i) => (max[i]! - low) / 2) as [number, number, number],
  };
}
