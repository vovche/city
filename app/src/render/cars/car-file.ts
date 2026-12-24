// Reads a car GLB (public/assets/cars): levels of detail, wheels of its own if it has them, and its
// picture. Pure, runs in the worker.
//
// What a file may hold, all of it flat in the scene: meshes whose names end in «-0», «-1» …, the
// finest first; meshes called «wheel-0», «wheel-1» … hold one wheel around the origin, outer face
// to +x, for all four places of the manifest. COLOR_0 is the tint with baked shade, its alpha the
// part class (car-parts.ts).
import type { IGLTF } from 'babylonjs-gltf2interface';
import type { CarGeometryData } from '../../traffic/car-wheels';

export interface CarFile {
  levels: CarGeometryData[];
  wheels: CarGeometryData[];
  picture: { bytes: Uint8Array<ArrayBuffer>; type: string } | null;
}

const JSON_AT = 20;
const ARRAYS = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
} as const;
const LARGEST: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

const WHEEL_NAME = /^wheel\b/i;
const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** `glb`: with plain buffer views (after `decodeMeshoptGlb`). */
export function readCarFile(glb: ArrayBuffer): CarFile {
  const jsonBytes = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(glb, JSON_AT, jsonBytes)),
  ) as IGLTF;
  const body = JSON_AT + jsonBytes + 8;

  const read = (index: number, size: number): Float32Array<ArrayBuffer> => {
    const accessor = json.accessors![index]!;
    const view = json.bufferViews![accessor.bufferView!]!;
    const Values = ARRAYS[accessor.componentType as keyof typeof ARRAYS];
    const width = WIDTH[accessor.type]!;
    const step = (view.byteStride ?? width * Values.BYTES_PER_ELEMENT) / Values.BYTES_PER_ELEMENT;
    const start = body + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const from = new Values(glb, start, (accessor.count - 1) * step + width);
    const unit = accessor.normalized ? 1 / LARGEST[accessor.componentType]! : 1;
    const out = new Float32Array(accessor.count * size).fill(1);
    for (let v = 0; v < accessor.count; v++)
      for (let k = 0; k < Math.min(size, width); k++)
        out[v * size + k] = from[v * step + k]! * unit;
    return out;
  };

  const found = (json.nodes ?? []).flatMap(node => {
    if (node.mesh === undefined) return [];
    const primitive = json.meshes![node.mesh]!.primitives[0]!;
    const { POSITION, NORMAL, TEXCOORD_0, COLOR_0 } = primitive.attributes;
    if (POSITION === undefined || NORMAL === undefined || primitive.indices === undefined)
      throw new Error(`car mesh «${node.name}» lacks normals or triangles`);
    const positions = read(POSITION, 3);
    const indices = Uint32Array.from(read(primitive.indices, 1));
    // glTF faces are counter-clockwise, the cars of the game clockwise.
    for (let i = 0; i < indices.length; i += 3) {
      const second = indices[i + 1]!;
      indices[i + 1] = indices[i + 2]!;
      indices[i + 2] = second;
    }
    const geometry: CarGeometryData = {
      positions,
      normals: read(NORMAL, 3),
      uvs: TEXCOORD_0 === undefined ? null : read(TEXCOORD_0, 2),
      colours:
        COLOR_0 === undefined
          ? new Uint8Array((positions.length / 3) * 4).fill(255)
          : Uint8Array.from(read(COLOR_0, 4), value => Math.round(value * 255)),
      wheels: null,
      indices,
    };
    return [{ name: node.name ?? '', geometry }];
  });
  if (!found.length) throw new Error('car file has no mesh');
  found.sort(byName);
  const pick = (wheel: boolean): CarGeometryData[] =>
    found.filter(({ name }) => WHEEL_NAME.test(name) === wheel).map(({ geometry }) => geometry);

  const image = json.images?.[0];
  const view = image?.bufferView === undefined ? null : json.bufferViews![image.bufferView]!;
  return {
    levels: pick(false),
    wheels: pick(true),
    picture: view && {
      bytes: new Uint8Array(glb, body + (view.byteOffset ?? 0), view.byteLength),
      type: image!.mimeType ?? 'image/webp',
    },
  };
}
