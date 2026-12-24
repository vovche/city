// Finds the geometry that tile-repair.ts mends inside a decoded tile: a plain GLB or a BCT1
// packet. The repair happens in place, so the buffer that reaches the main thread is the same.
import type { IGLTF } from 'babylonjs-gltf2interface';
import { isBinaryTile, readBinaryTile } from './tile-binary';
import { GLB_MAGIC } from './tile-decode';
import { needsRepair, repairTile, type RepairPart } from './tile-repair';

const JSON_OFFSET = 20;
const CHUNK_HEADER_BYTES = 8;
const INT8 = 5120,
  INT16 = 5122,
  UINT16 = 5123,
  UINT32 = 5125,
  FLOAT = 5126;

/** Quantized vectors: four components, the last one padding. */
interface PackedView<T> {
  type: number;
  stride: number;
  Array: new (buffer: ArrayBuffer, offset: number, length: number) => T;
}
const PACKED_POSITION: PackedView<Int16Array> = { type: INT16, stride: 8, Array: Int16Array };
const PACKED_NORMAL: PackedView<Int8Array> = { type: INT8, stride: 4, Array: Int8Array };

/** The parts to mend in a GLB with uncompressed buffer views. */
export function glbRepairParts(glb: ArrayBuffer): RepairPart[] {
  const header = new DataView(glb);
  if (glb.byteLength < JSON_OFFSET || header.getUint32(0, true) !== GLB_MAGIC) return [];
  const jsonBytes = header.getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(glb, JSON_OFFSET, jsonBytes)),
  ) as IGLTF;
  if (!json.materials?.some(m => needsRepair(m.name ?? ''))) return [];
  const body = JSON_OFFSET + jsonBytes + CHUNK_HEADER_BYTES;

  /** A view of an accessor; null when it is compressed, sparse or packed another way. */
  const locate = (index: number | undefined) => {
    const accessor = json.accessors?.[index ?? -1];
    const source = json.bufferViews?.[accessor?.bufferView ?? -1];
    if (!accessor || !source || source.extensions || accessor.sparse || source.buffer !== 0)
      return null;
    return {
      start: body + (source.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
      type: accessor.componentType as number,
      stride: source.byteStride,
      count: accessor.count,
    };
  };
  const indexView = (index: number | undefined) => {
    const at = locate(index);
    if (at?.type === UINT16) return new Uint16Array(glb, at.start, at.count);
    return at?.type === UINT32 ? new Uint32Array(glb, at.start, at.count) : null;
  };
  const vectorView = <T>(index: number | undefined, packed: PackedView<T>) => {
    const at = locate(index);
    if (at?.type === FLOAT && (at.stride ?? 12) === 12)
      return new Float32Array(glb, at.start, at.count * 3);
    if (at?.type !== packed.type || at.stride !== packed.stride) return null;
    return new packed.Array(glb, at.start, at.count * 4);
  };

  const parts: RepairPart[] = [];
  const seen = new Set<number>();
  for (const node of json.nodes ?? []) {
    // A mirrored or sheared node would change which side is out.
    if (node.mesh === undefined || node.matrix || node.scale?.some(s => s <= 0)) continue;
    for (const primitive of json.meshes?.[node.mesh]?.primitives ?? []) {
      const material = json.materials[primitive.material ?? -1]?.name ?? '';
      const normal = primitive.attributes.NORMAL;
      if (!needsRepair(material) || normal === undefined || seen.has(normal)) continue;
      seen.add(normal);
      const positions = vectorView(primitive.attributes.POSITION, PACKED_POSITION);
      const normals = vectorView(normal, PACKED_NORMAL);
      const indices = indexView(primitive.indices);
      if (!positions || !normals || !indices) continue;
      parts.push({
        material,
        positions,
        normals,
        indices,
        values: [...(node.translation ?? [0, 0, 0]), ...(node.scale ?? [1, 1, 1])],
      });
    }
  }
  return parts;
}

/** Mends a tile in place. Optional: a tile that cannot be read is left as it is. */
export function repairTileBuffer(buffer: ArrayBuffer): ArrayBuffer {
  try {
    repairTile(isBinaryTile(buffer) ? readBinaryTile(buffer) : glbRepairParts(buffer));
  } catch {
    // The loader reports a broken tile better than this step can.
  }
  return buffer;
}
