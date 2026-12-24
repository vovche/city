// A decoded tile file (GLB) as plain triangle lists in world metres. Pure, runs in the worker.
import type { IGLTF } from 'babylonjs-gltf2interface';
import { HERO_LOD, STANDING } from './heroes/hero-names';
import { finalName } from './heroes/kit-name';
import type { PageLook } from './page-format';

export interface SourcePart {
  /** Name of the node: house sites and hero models are told by it. */
  node: string;
  /** Name that decides the draw class; landmarks carry `STANDING` before it. */
  material: string;
  /** Index into `TileSource.looks`. */
  look: number;
  /** World x, y, z per vertex. */
  positions: Float32Array;
  normals: Float32Array;
  uv: Float32Array | null;
  /** Baked ambient visibility per vertex, 255 = open. */
  ambient: Uint8Array | null;
  /** Flat parts only: what the ribbon of a vertex is (ground/ribbons.ts). */
  ribbon?: Uint8Array;
  indices: Uint16Array | Uint32Array;
}

export interface TileSource {
  parts: SourcePart[];
  looks: PageLook[];
}

const JSON_OFFSET = 20;
const CHUNK_HEADER_BYTES = 8;
const ARRAYS = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
} as const;
const UNIT: Record<number, number> = {
  5120: 1 / 127,
  5121: 1 / 255,
  5122: 1 / 32767,
  5123: 1 / 65535,
};
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

interface Column {
  data: ArrayLike<number>;
  /** Values between two vertices. */
  step: number;
  width: number;
  count: number;
  /** Factor that turns a stored integer into its value. */
  unit: number;
}

function columnReader(glb: ArrayBuffer, json: IGLTF, body: number) {
  return (index: number): Column => {
    const accessor = json.accessors![index]!;
    const view = json.bufferViews![accessor.bufferView!]!;
    if (view.extensions || accessor.sparse) throw new Error('Tile file is not decoded');
    const Values = ARRAYS[accessor.componentType as keyof typeof ARRAYS];
    const width = WIDTH[accessor.type]!;
    const step = (view.byteStride ?? width * Values.BYTES_PER_ELEMENT) / Values.BYTES_PER_ELEMENT;
    const start = body + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return {
      data: new Values(glb, start, (accessor.count - 1) * step + width),
      step,
      width,
      count: accessor.count,
      unit: accessor.normalized ? UNIT[accessor.componentType]! : 1,
    };
  };
}

function readLooks(json: IGLTF): PageLook[] {
  return (json.materials ?? []).map(material => {
    const pbr = material.pbrMetallicRoughness ?? {};
    const texture = json.textures?.[pbr.baseColorTexture?.index ?? -1];
    const webp = texture?.extensions?.['EXT_texture_webp'] as { source?: number } | undefined;
    const image = json.images?.[texture?.source ?? webp?.source ?? -1];
    const strength = material.extensions?.['KHR_materials_emissive_strength'] as
      { emissiveStrength?: number } | undefined;
    const glow = (material.emissiveFactor ?? [0, 0, 0]).map(
      v => v * (strength?.emissiveStrength ?? 1),
    );
    const colour = (pbr.baseColorFactor ?? [1, 1, 1, 1]) as [number, number, number, number];
    return {
      name: finalName({ name: material.name ?? '', colour }),
      colour,
      metal: pbr.metallicFactor ?? 1,
      rough: pbr.roughnessFactor ?? 1,
      glow: glow as [number, number, number],
      image: image?.uri ?? null,
    };
  });
}

function vectors({ data, step, count, unit }: Column, size: number): Float32Array {
  const out = new Float32Array(count * size);
  for (let v = 0, o = 0; v < count; v++)
    for (let k = 0; k < size; k++) out[o++] = data[v * step + k]! * unit;
  return out;
}

/** Reads a GLB whose buffer views are plain (after `decodeMeshoptGlb`). */
export function readTile(glb: ArrayBuffer): TileSource {
  const jsonBytes = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(glb, JSON_OFFSET, jsonBytes)),
  ) as IGLTF;
  const column = columnReader(glb, json, JSON_OFFSET + jsonBytes + CHUNK_HEADER_BYTES);
  const looks = readLooks(json);
  const parts: SourcePart[] = [];
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    // The generator writes every tile flat: a node has a place and one scale, nothing else.
    const scale = node.scale?.[0] ?? 1;
    if (node.matrix || node.rotation || node.children?.length || node.scale?.some(s => s !== scale))
      throw new Error(`Tile node «${node.name}» is turned or nested`);
    const [tx = 0, ty = 0, tz = 0] = node.translation ?? [];
    for (const primitive of json.meshes![node.mesh]!.primitives) {
      const { POSITION, NORMAL, TEXCOORD_0, COLOR_0 } = primitive.attributes;
      if (primitive.indices === undefined || NORMAL === undefined) continue;
      const positions = vectors(column(POSITION!), 3);
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = positions[i]! * scale + tx;
        positions[i + 1] = positions[i + 1]! * scale + ty;
        positions[i + 2] = positions[i + 2]! * scale + tz;
      }
      const shade = COLOR_0 === undefined ? null : vectors(column(COLOR_0), 1);
      const look = primitive.material ?? 0;
      const name = looks[look]?.name ?? '';
      parts.push({
        node: node.name ?? '',
        material: node.name?.startsWith(HERO_LOD) ? STANDING + name : name,
        look,
        positions,
        normals: vectors(column(NORMAL), 3),
        uv: TEXCOORD_0 === undefined ? null : vectors(column(TEXCOORD_0), 2),
        ambient: shade && Uint8Array.from(shade, v => Math.round(v * 255)),
        indices: column(primitive.indices).data as Uint16Array | Uint32Array,
      });
    }
  }
  return { parts, looks };
}
