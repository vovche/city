// Reads single vertices of a mesh in place. Tiles store normals and colours as packed bytes, and
// `getVerticesData` unpacks all of a merged mesh, tens of thousands of vertices, to give one.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VertexColumn } from './shards';

type View = new (buffer: ArrayBufferLike, offset: number, length: number) => ArrayLike<number>;

/** Storage of a vertex buffer: typed array, bytes per entry, largest value of a normalized one. */
const STORAGE = new Map<number, { View: View; bytes: number; max: number }>([
  [VertexBuffer.BYTE, { View: Int8Array, bytes: 1, max: 127 }],
  [VertexBuffer.UNSIGNED_BYTE, { View: Uint8Array, bytes: 1, max: 255 }],
  [VertexBuffer.SHORT, { View: Int16Array, bytes: 2, max: 32767 }],
  [VertexBuffer.UNSIGNED_SHORT, { View: Uint16Array, bytes: 2, max: 65535 }],
  [VertexBuffer.FLOAT, { View: Float32Array, bytes: 4, max: 1 }],
]);

/** The stored numbers themselves; null when they do not lie in line with their type. */
function inPlace(buffer: VertexBuffer): VertexColumn | null {
  const data = buffer.getData();
  const storage = STORAGE.get(buffer.type);
  if (!data || Array.isArray(data) || !storage) return null;
  const { View, bytes, max } = storage;
  const { byteOffset, byteStride } = buffer;
  const isView = ArrayBuffer.isView(data);
  const start = (isView ? data.byteOffset : 0) + byteOffset;
  if (start % bytes !== 0 || byteStride % bytes !== 0) return null;
  const length = Math.floor((data.byteLength - byteOffset) / bytes);
  return {
    data: new View(isView ? data.buffer : data, start, length),
    size: buffer.getSize(),
    stride: byteStride / bytes,
    scale: buffer.normalized ? 1 / max : 1,
  };
}

/** One attribute of a mesh; null when the mesh does not have it. */
export function vertexColumn(mesh: Mesh, kind: string): VertexColumn | null {
  const buffer = mesh.getVertexBuffer(kind);
  if (!buffer) return null;
  const column = inPlace(buffer);
  if (column) return column;
  const data = mesh.getVerticesData(kind);
  const size = buffer.getSize();
  return data && { data, size, stride: size, scale: 1 };
}
