// Which water is a river, a lake or a pond, by its shape: every connected plate of a tile gets one
// number, which travels to the shader in the byte that holds baked shade elsewhere. Pure, worker.
import type { SourcePart } from '../page-source';

export const WATER_KIND = { river: 0, lake: 1, pond: 2 } as const;
export type WaterKind = (typeof WATER_KIND)[keyof typeof WATER_KIND];

const WELD_M = 0.02;
/** A strip of water is this many times as long as it is wide, or longer. */
const STRIP = 7;
/** Wider water is a lake even when it is long, m. */
const RIVER_WIDTH_M = 32;
const POND_AREA_M2 = 5000;

/** From the area and the length of the shore of a plate. */
export function kindOfWater(area: number, shore: number): WaterKind {
  const width = (2 * area) / Math.max(shore, 1);
  if (width < RIVER_WIDTH_M && area > STRIP * width * width) return WATER_KIND.river;
  return area < POND_AREA_M2 ? WATER_KIND.pond : WATER_KIND.lake;
}

/** The kind of the water every vertex of a part belongs to. */
export function waterKinds({ positions: p, indices }: SourcePart): Uint8Array {
  const count = p.length / 3;
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const corners = new Map<string, number>();
  for (let v = 0; v < count; v++) {
    const key = `${Math.round(p[v * 3]! / WELD_M)},${Math.round(p[v * 3 + 2]! / WELD_M)}`;
    const same = corners.get(key);
    if (same === undefined) corners.set(key, v);
    else parent[find(v)] = find(same);
  }
  const area = new Float64Array(count);
  const shore = new Float64Array(count);
  const edges = new Set<string>();
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
  }
  for (let t = 0; t < indices.length; t += 3) {
    const at = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    const body = find(at[0]!);
    const [x, z] = [(k: number) => p[at[k]! * 3]!, (k: number) => p[at[k]! * 3 + 2]!];
    area[body] =
      area[body]! + Math.abs((x(1) - x(0)) * (z(2) - z(0)) - (x(2) - x(0)) * (z(1) - z(0))) / 2;
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3;
      const length = Math.hypot(x(m) - x(k), z(m) - z(k));
      const key = `${Math.round((x(k) + x(m)) / WELD_M)},${Math.round((z(k) + z(m)) / WELD_M)}`;
      // An edge between two triangles comes twice and is no shore.
      if (edges.delete(key)) shore[body] = shore[body]! - length;
      else {
        edges.add(key);
        shore[body] = shore[body]! + length;
      }
    }
  }
  return Uint8Array.from({ length: count }, (_, v) => {
    const body = find(v);
    return kindOfWater(area[body]!, shore[body]!);
  });
}

/** Writes the kinds where the shader finds them and turns the water face up. */
export function markWater(part: SourcePart, kinds: Uint8Array): void {
  part.ambient = kinds;
  part.normals = new Float32Array(part.positions.length);
  for (let v = 1; v < part.normals.length; v += 3) part.normals[v] = 1;
}
