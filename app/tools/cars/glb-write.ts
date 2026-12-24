// Writes a car as a compressed GLB: one mesh per level of detail over shared vertex streams
// (EXT_meshopt_compression, KHR_mesh_quantization) and one WebP picture.
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import type { CarMesh } from './mesh';

const POSITION_BITS = 15;
const NORMAL_BITS = 8;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_BYTE = 5121;
const BYTE = 5120;
const ARRAY_BUFFER = 34962;
const ELEMENT_BUFFER = 34963;

export function writeCarGlb(id: string, mesh: CarMesh, webp: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  let plainLength = 0;
  const append = (bytes: Uint8Array): number => {
    const offset = length;
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    padded.set(bytes);
    chunks.push(padded);
    length += padded.length;
    return offset;
  };
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const compressed = (
    encoded: Uint8Array,
    count: number,
    byteStride: number,
    mode: 'ATTRIBUTES' | 'TRIANGLES',
    filter?: string,
  ): number => {
    const attributes = mode === 'ATTRIBUTES';
    const byteLength = count * byteStride;
    bufferViews.push({
      buffer: 1,
      byteOffset: plainLength,
      byteLength,
      ...(attributes ? { byteStride } : {}),
      target: attributes ? ARRAY_BUFFER : ELEMENT_BUFFER,
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteOffset: append(encoded),
          byteLength: encoded.length,
          byteStride,
          count,
          mode,
          ...(filter ? { filter } : {}),
        },
      },
    });
    plainLength += Math.ceil(byteLength / 4) * 4;
    return bufferViews.length - 1;
  };
  const accessor = (value: object): number => accessors.push(value) - 1;

  const count = mesh.positions.length / 3;
  const encode = (bytes: Uint8Array, stride: number): Uint8Array =>
    MeshoptEncoder.encodeVertexBuffer(bytes, count, stride);
  const wide = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) wide.set(mesh.normals.subarray(i * 3, i * 3 + 3), i * 4);
  const uvs = Uint16Array.from(mesh.uvs, v => Math.round(Math.min(1, Math.max(0, v)) * 65535));
  const views = {
    POSITION: compressed(
      encode(MeshoptEncoder.encodeFilterExp(mesh.positions, count, 12, POSITION_BITS), 12),
      count,
      12,
      'ATTRIBUTES',
      'EXPONENTIAL',
    ),
    NORMAL: compressed(
      encode(MeshoptEncoder.encodeFilterOct(wide, count, 4, NORMAL_BITS), 4),
      count,
      4,
      'ATTRIBUTES',
      'OCTAHEDRAL',
    ),
    TEXCOORD_0: compressed(encode(new Uint8Array(uvs.buffer), 4), count, 4, 'ATTRIBUTES'),
    COLOR_0: compressed(encode(mesh.colours, 4), count, 4, 'ATTRIBUTES'),
  };
  const meshes = mesh.levels.map(({ indices, vertices }, level) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < vertices * 3; i++) {
      min[i % 3] = Math.min(min[i % 3]!, mesh.positions[i]!);
      max[i % 3] = Math.max(max[i % 3]!, mesh.positions[i]!);
    }
    const shared = { byteOffset: 0, count: vertices };
    const attributes = {
      POSITION: accessor({
        ...shared,
        bufferView: views.POSITION,
        componentType: FLOAT,
        type: 'VEC3',
        min,
        max,
      }),
      NORMAL: accessor({
        ...shared,
        bufferView: views.NORMAL,
        componentType: BYTE,
        normalized: true,
        type: 'VEC3',
      }),
      TEXCOORD_0: accessor({
        ...shared,
        bufferView: views.TEXCOORD_0,
        componentType: UNSIGNED_SHORT,
        normalized: true,
        type: 'VEC2',
      }),
      COLOR_0: accessor({
        ...shared,
        bufferView: views.COLOR_0,
        componentType: UNSIGNED_BYTE,
        normalized: true,
        type: 'VEC4',
      }),
    };
    const short = Uint16Array.from(indices);
    const view = compressed(
      MeshoptEncoder.encodeIndexBuffer(new Uint8Array(short.buffer), short.length, 2),
      short.length,
      2,
      'TRIANGLES',
    );
    const triangles = accessor({
      bufferView: view,
      componentType: UNSIGNED_SHORT,
      count: short.length,
      type: 'SCALAR',
    });
    return {
      name: `${id}-${level}`,
      primitives: [{ attributes, indices: triangles, material: 0 }],
    };
  });
  bufferViews.push({ buffer: 0, byteOffset: append(webp), byteLength: webp.length });

  const extensions = ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'];
  const json = new TextEncoder().encode(
    JSON.stringify({
      asset: { version: '2.0', generator: 'app/tools/cars' },
      extensionsUsed: extensions,
      extensionsRequired: extensions,
      scene: 0,
      scenes: [{ nodes: meshes.map((_, i) => i) }],
      nodes: meshes.map(({ name }, i) => ({ name, mesh: i })),
      meshes,
      materials: [
        {
          name: id,
          pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 },
        },
      ],
      textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }],
      images: [{ bufferView: bufferViews.length - 1, mimeType: 'image/webp' }],
      accessors,
      bufferViews,
      buffers: [
        { byteLength: length },
        { byteLength: plainLength, extensions: { EXT_meshopt_compression: { fallback: true } } },
      ],
    }),
  );
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const out = new Uint8Array(28 + jsonLength + length);
  const view = new DataView(out.buffer);
  const header = [0x46546c67, 2, out.length, jsonLength, 0x4e4f534a];
  header.forEach((value, i) => view.setUint32(i * 4, value, true));
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(json, 20);
  view.setUint32(20 + jsonLength, length, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true);
  let offset = 28 + jsonLength;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}
