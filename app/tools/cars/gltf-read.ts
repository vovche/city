// Reads a downloaded car GLB into plain triangle parts: node transforms applied, one part per
// primitive, the images kept as encoded bytes. The files are untrusted data and are only parsed.
export interface SourcePart {
  material: string;
  /** Index of the base colour image, −1 = none. */
  image: number;
  positions: Float64Array;
  normals: Float64Array;
  uvs: Float64Array;
  indices: Uint32Array;
}

export interface SourceCar {
  parts: SourcePart[];
  images: Uint8Array[];
}

interface Gltf {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: {
    mesh?: number;
    children?: number[];
    matrix?: number[];
    rotation?: number[];
    scale?: number[];
    translation?: number[];
  }[];
  meshes: {
    primitives: { attributes: Record<string, number>; indices?: number; material?: number }[];
  }[];
  materials?: {
    name?: string;
    pbrMetallicRoughness?: { baseColorTexture?: { index: number } };
  }[];
  textures?: { source: number }[];
  images?: { bufferView: number }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}

const HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const FLOAT = 5126;
const BYTES: Record<number, number> = { [FLOAT]: 4, 5125: 4, 5123: 2, 5121: 1 };

type Matrix = readonly number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Matrix, b: Matrix): number[] {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) out[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  return out;
}

function localMatrix(node: Gltf['nodes'][number]): Matrix {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = (node.rotation ?? [0, 0, 0, 1]) as [number, number, number, number];
  const [sx, sy, sz] = (node.scale ?? [1, 1, 1]) as [number, number, number];
  const [tx, ty, tz] = (node.translation ?? [0, 0, 0]) as [number, number, number];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

/** Positions by `m`, normals by its cofactor matrix (right for non-uniform scale and mirrors). */
function transform(m: Matrix, positions: Float64Array, normals: Float64Array): number {
  const at = (i: number): number => m[i]!;
  const cofactor = [
    at(5) * at(10) - at(9) * at(6),
    at(8) * at(6) - at(4) * at(10),
    at(4) * at(9) - at(8) * at(5),
    at(9) * at(2) - at(1) * at(10),
    at(0) * at(10) - at(8) * at(2),
    at(8) * at(1) - at(0) * at(9),
    at(1) * at(6) - at(5) * at(2),
    at(4) * at(2) - at(0) * at(6),
    at(0) * at(5) - at(4) * at(1),
  ];
  const determinant = at(0) * cofactor[0]! + at(1) * cofactor[1]! + at(2) * cofactor[2]!;
  const side = Math.sign(determinant) || 1;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    const [nx, ny, nz] = [normals[i]!, normals[i + 1]!, normals[i + 2]!];
    const n = [0, 1, 2].map(
      r => cofactor[r * 3]! * nx + cofactor[r * 3 + 1]! * ny + cofactor[r * 3 + 2]! * nz,
    );
    const length = (Math.hypot(n[0]!, n[1]!, n[2]!) || 1) * side;
    for (let r = 0; r < 3; r++) {
      positions[i + r] = at(r) * x + at(4 + r) * y + at(8 + r) * z + at(12 + r);
      normals[i + r] = n[r]! / length;
    }
  }
  return determinant;
}

export function readSourceCar(file: Uint8Array): SourceCar {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const jsonStart = HEADER_BYTES + CHUNK_HEADER_BYTES;
  const jsonLength = view.getUint32(HEADER_BYTES, true);
  const gltf = JSON.parse(
    new TextDecoder().decode(file.subarray(jsonStart, jsonStart + jsonLength)),
  ) as Gltf;
  const binary = jsonStart + jsonLength + CHUNK_HEADER_BYTES;

  const accessor = (index: number): Float64Array => {
    const { bufferView, byteOffset = 0, componentType, count, type } = gltf.accessors[index]!;
    const buffer = gltf.bufferViews[bufferView]!;
    const width = COMPONENTS[type]!;
    const size = BYTES[componentType]!;
    const stride = buffer.byteStride ?? width * size;
    const start = binary + (buffer.byteOffset ?? 0) + byteOffset;
    const out = new Float64Array(count * width);
    for (let i = 0; i < count; i++)
      for (let c = 0; c < width; c++) {
        const at = start + i * stride + c * size;
        out[i * width + c] =
          componentType === FLOAT
            ? view.getFloat32(at, true)
            : size === 4
              ? view.getUint32(at, true)
              : size === 2
                ? view.getUint16(at, true)
                : view.getUint8(at);
      }
    return out;
  };

  const parts: SourcePart[] = [];
  const walk = (index: number, parent: Matrix): void => {
    const node = gltf.nodes[index]!;
    const world = multiply(parent, localMatrix(node));
    for (const primitive of node.mesh === undefined ? [] : gltf.meshes[node.mesh]!.primitives) {
      const { attributes, indices: indexed } = primitive;
      const positions = accessor(attributes.POSITION!);
      const count = positions.length / 3;
      const normals = accessor(attributes.NORMAL!);
      const uvs =
        attributes.TEXCOORD_0 === undefined
          ? new Float64Array(count * 2)
          : accessor(attributes.TEXCOORD_0);
      const indices =
        indexed === undefined
          ? Uint32Array.from({ length: count }, (_, i) => i)
          : Uint32Array.from(accessor(indexed));
      if (transform(world, positions, normals) < 0)
        for (let t = 0; t < indices.length; t += 3)
          [indices[t + 1], indices[t + 2]] = [indices[t + 2]!, indices[t + 1]!];
      const material = gltf.materials?.[primitive.material ?? -1];
      const texture = material?.pbrMetallicRoughness?.baseColorTexture?.index;
      const image = texture === undefined ? -1 : gltf.textures![texture]!.source;
      parts.push({ material: material?.name ?? '', image, positions, normals, uvs, indices });
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of gltf.scenes[gltf.scene ?? 0]!.nodes) walk(root, IDENTITY);
  const images = (gltf.images ?? []).map(({ bufferView }) => {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[bufferView]!;
    return file.subarray(binary + byteOffset, binary + byteOffset + byteLength);
  });
  return { parts, images };
}
