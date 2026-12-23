// Reads the JSON chunk of a GLB (first 20 bytes + header) and counts triangles and primitives.
import { open } from 'node:fs/promises';
import type { TileFamily } from '../src/build/tile-budget-types';

const GLB_MAGIC = 0x46546c67; // 'glTF'
const JSON_CHUNK = 0x4e4f534a; // 'JSON'
const GLB_PREAMBLE_BYTES = 20;
const MODE_TRIANGLES = 4;
const MODE_STRIP = 5;
const MODE_FAN = 6;

// Material (= mesh) name families of the Okhtyrka generator; heroes and landmarks stay "other".
const BUILDING =
  /^(house_|roof_|chimney_|window_|facade_trim|foundation|door_|balcony_|brick_|panel_|siding_|block_plinth|metal_antenna|gas_pipe|ac_white|awning_|grille|kit_atlas|building_)/;
const ROAD = /^(road_|sidewalk|shoulder_|path$|bump_|asphalt_plain|yard_asphalt)/;
const FENCE = /^(fence_|gate_)/;

export function familyOf(meshName: string): TileFamily | null {
  const name = meshName.split('/').at(-1) ?? '';
  if (BUILDING.test(name)) return 'building';
  if (ROAD.test(name)) return 'road';
  if (FENCE.test(name)) return 'fence';
  return null;
}

export interface GlbStats {
  bytes: number;
  triangles: number;
  meshes: number;
  imageBytes: number;
  family: Record<TileFamily, number>;
  familyMeshes: Record<TileFamily, number>;
}

interface Gltf {
  meshes?: {
    name?: string;
    primitives: { mode?: number; indices?: number; attributes: { POSITION?: number } }[];
  }[];
  accessors?: { count: number }[];
  images?: { bufferView?: number }[];
  bufferViews?: { byteLength: number }[];
}

export async function glbHeaderStats(path: string, bytes: number): Promise<GlbStats> {
  const file = await open(path, 'r');
  try {
    const head = Buffer.alloc(GLB_PREAMBLE_BYTES);
    await file.read(head, 0, GLB_PREAMBLE_BYTES, 0);
    if (head.readUInt32LE(0) !== GLB_MAGIC || head.readUInt32LE(16) !== JSON_CHUNK)
      throw Error(`${path}: not a GLB`);
    const body = Buffer.alloc(head.readUInt32LE(12));
    await file.read(body, 0, body.length, GLB_PREAMBLE_BYTES);
    const gltf = JSON.parse(body.toString('utf8')) as Gltf;
    const stats: GlbStats = {
      bytes,
      triangles: 0,
      meshes: 0,
      imageBytes: 0,
      family: { building: 0, road: 0, fence: 0 },
      familyMeshes: { building: 0, road: 0, fence: 0 },
    };
    for (const mesh of gltf.meshes ?? []) {
      const family = familyOf(mesh.name ?? '');
      for (const p of mesh.primitives) {
        const accessor = p.indices ?? p.attributes.POSITION;
        const count = accessor === undefined ? 0 : (gltf.accessors?.[accessor]?.count ?? 0);
        const mode = p.mode ?? MODE_TRIANGLES;
        const tri =
          mode === MODE_TRIANGLES
            ? Math.floor(count / 3)
            : mode === MODE_STRIP || mode === MODE_FAN
              ? Math.max(0, count - 2)
              : 0;
        stats.triangles += tri;
        stats.meshes++;
        if (family) {
          stats.family[family] += tri;
          stats.familyMeshes[family]++;
        }
      }
    }
    for (const image of gltf.images ?? [])
      if (image.bufferView !== undefined)
        stats.imageBytes += gltf.bufferViews?.[image.bufferView]?.byteLength ?? 0;
    return stats;
  } finally {
    await file.close();
  }
}
