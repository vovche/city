import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';

import type { PackedPair } from './batch-arrays';
export { copyPacked, type PackedPair, type UniformTransform } from './batch-arrays';

const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
function packedView<T extends Int16Array | Int8Array>(
  buffer: VertexBuffer | null,
  count: number,
  type: number,
  View: { BYTES_PER_ELEMENT: number; new (buffer: ArrayBuffer, offset: number, length: number): T },
): T | undefined {
  const size = View.BYTES_PER_ELEMENT;
  if (
    !buffer ||
    buffer.type !== type ||
    buffer.normalized !== true ||
    buffer.getSize() !== 3 ||
    buffer.getIsInstanced() !== false ||
    buffer.byteStride !== 4 * size
  )
    return;
  const data = buffer.getData();
  if (!data || Array.isArray(data)) return;
  const backing = ArrayBuffer.isView(data) ? data.buffer : data;
  if (!(backing instanceof ArrayBuffer)) return;
  const offset = buffer.byteOffset;
  const start = (ArrayBuffer.isView(data) ? data.byteOffset : 0) + offset;
  // The final triple may omit its padding. Stay within the supplied view, even for shared GLB storage.
  const length = count * 4 - 1;
  if (
    !Number.isSafeInteger(length) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    start % size !== 0 ||
    length * size > data.byteLength - offset
  )
    return;
  return new View(backing, start, length);
}

export function packedPair(mesh: Mesh, count: number): PackedPair | undefined {
  if (
    !littleEndian ||
    !Number.isSafeInteger(count) ||
    count <= 0 ||
    mesh.isAnInstance ||
    mesh.hasInstances ||
    mesh.hasThinInstances
  )
    return;
  const kinds = mesh.getVerticesDataKinds();
  if (
    kinds.length !== 2 ||
    !kinds.includes(VertexBuffer.PositionKind) ||
    !kinds.includes(VertexBuffer.NormalKind)
  )
    return;
  const positions = packedView(
    mesh.getVertexBuffer(VertexBuffer.PositionKind),
    count,
    VertexBuffer.SHORT,
    Int16Array,
  );
  if (!positions) return;
  const normals = packedView(
    mesh.getVertexBuffer(VertexBuffer.NormalKind),
    count,
    VertexBuffer.BYTE,
    Int8Array,
  );
  if (normals) return { positions, normals };
}
