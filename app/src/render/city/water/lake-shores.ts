// Lakes of the map are flat plates that end in the air above the lawn. Here a plate grows outwards
// until the ground rises through it, so that its shore is a line of the ground. Pure, worker.
import type { SourcePart } from '../page-source';
import { outlineOf } from './shore-outline';
import { WATER_KIND } from './water-kinds';

/** The shore is tested, and grows, in pieces of at most this length, m. */
const PIECE_M = 6;
/** A plate grows this far at most, m; lower ground beyond is a dam, not a shore. */
const REACH_M = 18;
const STEP_M = 1;
/** It goes on under the ground a little, so that no gap opens, m. */
const UNDER_M = 1;
/** Corners turn at most this much of the way out to a spike. */
const LEAST_TURN = 0.45;
/** Growth where the ground belongs to the next tile and is not known here, m. */
const BLIND_M = 8;
const WELD_M = 0.02;

type GroundAt = (x: number, z: number) => number;

interface Station {
  x: number;
  z: number;
  /** Direction away from the water. */
  nx: number;
  nz: number;
  reach: number;
}

/** Metres outwards to where the ground is higher than the water; 0 where it never is, a guess where nobody knows. */
function reachOf({ x, z, nx, nz }: Omit<Station, 'reach'>, level: number, at: GroundAt): number {
  let known = false;
  for (let d = 0; d <= REACH_M; d += STEP_M) {
    const ground = at(x + nx * d, z + nz * d);
    if (ground > level) return d + UNDER_M;
    if (ground <= level) known = true;
  }
  return known ? 0 : BLIND_M;
}

/** Triangles of the plates as they are, 9 floats each, of still water only. */
function flatTriangles({ positions: p, indices }: SourcePart, kinds: Uint8Array): Float32Array {
  const out: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const at = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    if (kinds[at[0]!] === WATER_KIND.river) continue;
    for (const v of at) out.push(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!);
  }
  return Float32Array.from(out);
}

export interface GrownWater {
  positions: Float32Array;
  indices: Uint32Array;
  kinds: Uint8Array;
}

/** The part with a rim around its lakes and ponds, or null when it has none. */
export function growLakes(
  part: SourcePart,
  kinds: Uint8Array,
  groundAt: GroundAt,
): GrownWater | null {
  const triangles = flatTriangles(part, kinds);
  if (!triangles.length) return null;
  const outline = outlineOf(triangles);
  const key = (x: number, z: number): string =>
    `${Math.round(x / WELD_M)},${Math.round(z / WELD_M)}`;
  const levels = new Map<string, [number, number]>();
  for (let v = 0; v < part.positions.length / 3; v++)
    if (kinds[v] !== WATER_KIND.river)
      levels.set(key(part.positions[v * 3]!, part.positions[v * 3 + 2]!), [
        part.positions[v * 3 + 1]!,
        kinds[v]!,
      ]);
  const turns = new Map<string, [number, number]>();
  for (let e = 0; e < outline.length; e += 6)
    for (const c of [e, e + 2]) {
      const at = key(outline[c]!, outline[c + 1]!);
      const sum = turns.get(at) ?? [0, 0];
      turns.set(at, [sum[0] + outline[e + 4]!, sum[1] + outline[e + 5]!]);
    }

  const positions = [...part.positions];
  const indices = [...part.indices];
  const grown = [...kinds];
  for (let e = 0; e < outline.length; e += 6) {
    const [ax, az, bx, bz, nx, nz] = outline.subarray(e, e + 6) as unknown as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const [level, kind] = levels.get(key(ax, az)) ?? [NaN, 0];
    if (level !== level) continue;
    /** Both edges of a corner move it the same way. */
    const corner = (x: number, z: number): [number, number] => {
      const [sx, sz] = turns.get(key(x, z))!;
      const length = Math.hypot(sx, sz) || 1;
      const turn = Math.max((sx * nx + sz * nz) / length, LEAST_TURN);
      return [sx / length / turn, sz / length / turn];
    };
    const from = corner(ax, az);
    const to = corner(bx, bz);
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / PIECE_M);
    const stations = Array.from({ length: count + 1 }, (_, i): Station => {
      const f = i / count;
      const station = {
        x: ax + (bx - ax) * f,
        z: az + (bz - az) * f,
        nx: i === 0 ? from[0] : i === count ? to[0] : nx,
        nz: i === 0 ? from[1] : i === count ? to[1] : nz,
      };
      return { ...station, reach: reachOf(station, level, groundAt) };
    });
    const first = positions.length / 3;
    for (const { x, z, nx: outX, nz: outZ, reach } of stations) {
      positions.push(x, level, z, x + outX * reach, level, z + outZ * reach);
      grown.push(kind, kind);
    }
    for (let i = 0; i < count; i++) {
      const v = first + i * 2;
      indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  return {
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
    kinds: Uint8Array.from(grown),
  };
}
