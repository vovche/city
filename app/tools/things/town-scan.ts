// Reads the tiles of a map package the way the game does and answers what lies and stands where:
// kind of ground, height, and what is taken by walls, poles and fences.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { buildGroundTile, isGroundSurface, surfaceHeightAt } from '../../src/drive/surface-arrays';
import {
  drawGroundKinds,
  GROUND_KIND,
  kindAt,
  type GroundKinds,
} from '../../src/render/city/ground-kinds';
import { bucketOf } from '../../src/render/city/page-classify';
import { BUCKET } from '../../src/render/city/page-format';
import { readTile, type SourcePart } from '../../src/render/city/page-source';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { repairTileBuffer } from '../../src/render/tile-repair-buffer';

/** Side of a square that is taken as a whole, m. */
const TAKEN_M = 0.5;
/** Higher than this above the ground nothing is in the way: eaves, wires. */
const OVERHEAD_M = 2.6;

export interface TownScan {
  kindAt(x: number, z: number): number;
  heightAt(x: number, z: number): number | null;
  isTaken(x: number, z: number): boolean;
  /** Middles of the bus shelters the map has already. */
  shelters: [number, number][];
}

interface Chunk {
  glb: string;
  bounds: [number, number, number, number];
}

const boundsHold = ([x0, z0, x1, z1]: Chunk['bounds'], x: number, z: number): boolean =>
  x >= x0 && x < x1 && z >= z0 && z < z1;

/** Middles of groups of triangles whose corners lie within `reach` of each other. */
function groups(parts: SourcePart[], reach: number): [number, number][] {
  const found: { x: number; z: number; n: number }[] = [];
  for (const { positions, indices } of parts)
    for (const i of indices) {
      const x = positions[i * 3]!;
      const z = positions[i * 3 + 2]!;
      const near = found.find(g => Math.hypot(g.x / g.n - x, g.z / g.n - z) < reach);
      if (near) [near.x, near.z, near.n] = [near.x + x, near.z + z, near.n + 1];
      else found.push({ x, z, n: 1 });
    }
  return found.map(({ x, z, n }) => [x / n, z / n]);
}

export async function scanTown(root: string): Promise<TownScan> {
  const { chunks } = JSON.parse(readFileSync(join(root, 'chunks.json'), 'utf8')) as {
    chunks: Chunk[];
  };
  const taken = new Set<number>();
  const keyOf = (x: number, z: number): number =>
    Math.floor(x / TAKEN_M + 40000) * 80000 + Math.floor(z / TAKEN_M + 40000);
  const shelters: SourcePart[] = [];
  const tiles: {
    bounds: Chunk['bounds'];
    kinds: GroundKinds;
    ground: ReturnType<typeof buildGroundTile>;
  }[] = [];
  for (const { glb, bounds } of chunks) {
    const file = readFileSync(join(root, glb));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const { parts } = readTile(
      repairTileBuffer(await decodeMeshoptGlb(bytes as ArrayBuffer, MeshoptDecoder)),
    );
    const flat = parts.filter(({ material }) => bucketOf(material) === BUCKET.ground);
    const kinds = drawGroundKinds(flat, bounds);
    const ground = buildGroundTile(parts.filter(({ material }) => isGroundSurface(material)));
    shelters.push(...parts.filter(({ material }) => material === 'bus_shelter'));
    for (const { material, positions, indices } of parts) {
      const bucket = bucketOf(material);
      if (bucket === BUCKET.ground || bucket === BUCKET.water) continue;
      for (let i = 0; i < indices.length; i += 3) markTriangle(positions, indices, i);
    }
    tiles.push({ bounds, kinds, ground });

    function markTriangle(p: Float32Array, index: ArrayLike<number>, i: number): void {
      const [a, b, c] = [0, 1, 2].map(k => index[i + k]! * 3) as [number, number, number];
      const low = Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!);
      const floor = ground && surfaceHeightAt(ground, p[a]!, p[a + 2]!);
      if (floor !== null && low > floor + OVERHEAD_M) return;
      const size = Math.max(
        Math.hypot(p[b]! - p[a]!, p[b + 2]! - p[a + 2]!),
        Math.hypot(p[c]! - p[a]!, p[c + 2]! - p[a + 2]!),
      );
      const steps = Math.min(200, Math.ceil(size / TAKEN_M) + 1);
      for (let u = 0; u <= steps; u++)
        for (let v = 0; v <= steps - u; v++) {
          const s = u / steps;
          const t = v / steps;
          taken.add(
            keyOf(
              p[a]! + (p[b]! - p[a]!) * s + (p[c]! - p[a]!) * t,
              p[a + 2]! + (p[b + 2]! - p[a + 2]!) * s + (p[c + 2]! - p[a + 2]!) * t,
            ),
          );
        }
    }
  }
  const tileAt = (x: number, z: number) => tiles.find(tile => boundsHold(tile.bounds, x, z));
  return {
    kindAt(x, z) {
      const tile = tileAt(x, z);
      return tile ? kindAt(tile.kinds, x, z) : GROUND_KIND.none;
    },
    heightAt(x, z) {
      const ground = tileAt(x, z)?.ground;
      return ground ? surfaceHeightAt(ground, x, z) : null;
    },
    isTaken: (x, z) => taken.has(keyOf(x, z)),
    shelters: groups(shelters, 4),
  };
}
