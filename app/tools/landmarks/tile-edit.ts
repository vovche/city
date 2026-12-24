// Takes the old building out of a decoded map tile and puts the light version of a new one in, as
// the generator would: a node `hero_lod_<id>` with its place baked into the corners.
import type { IAccessor, IGLTF, IMeshPrimitive } from 'babylonjs-gltf2interface';
import { connectedBodies, type Bodies } from '../../src/render/city/heroes/connected';
import { HERO_LOD } from '../../src/render/city/heroes/hero-names';
import { placePart, type HeroPlace } from '../../src/render/city/heroes/hero-build';
import { bucketOf } from '../../src/render/city/page-classify';
import { BUCKET } from '../../src/render/city/page-format';
import { readTile, type SourcePart } from '../../src/render/city/page-source';
import { distanceTo, type Point } from './footprint';

export interface NewLandmark {
  id: string;
  place: HeroPlace;
  outline: readonly Point[];
  /** Decoded GLB of the light version. */
  light: ArrayBuffer;
}

const HEADER = 20;
const FLOAT = 5126;
const UINT = 5125;
const UBYTE = 5121;
/** Things of the street that may stand close to a wall. */
const STREET = /^(wire|pole_|lamp_|traffic_|sign_|bus_|bench_|bin_|street_|bump_|fence_|gate_)/;
/** Eaves, steps and signs of the old building reach this far over its outline, m. */
const OVERHANG_M = 2.5;
/** Share of the corners of a body that decides whose it is. */
const MOST = 0.7;

interface Glb {
  json: IGLTF;
  body: Uint8Array;
}

function split(glb: ArrayBuffer): Glb {
  const length = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, HEADER, length))) as IGLTF;
  return { json, body: new Uint8Array(glb, HEADER + length + 8) };
}

function join(json: IGLTF, chunks: readonly Uint8Array[]): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonSize = Math.ceil(text.length / 4) * 4;
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(HEADER + jsonSize + 8 + size);
  const view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, jsonSize, 0x4e4f534a].forEach((v, i) =>
    view.setUint32(i * 4, v, true),
  );
  out.fill(0x20, HEADER, HEADER + jsonSize);
  out.set(text, HEADER);
  view.setUint32(HEADER + jsonSize, size, true);
  view.setUint32(HEADER + jsonSize + 4, 0x004e4942, true);
  let at = HEADER + jsonSize + 8;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Which bodies stood on one of the outlines: most of their corners lie on it or close to it. */
function oldBodies(
  { of, count }: Bodies,
  { positions, indices }: SourcePart,
  landmarks: readonly NewLandmark[],
): boolean[] {
  const corners = new Uint32Array(count);
  const near = landmarks.map(() => new Uint32Array(count));
  for (let i = 0; i < indices.length; i++) {
    const body = of[Math.floor(i / 3)]!;
    const x = positions[indices[i]! * 3]!;
    const z = positions[indices[i]! * 3 + 2]!;
    corners[body]!++;
    landmarks.forEach(({ outline }, l) => {
      if (distanceTo(outline, x, z) <= OVERHANG_M) near[l]![body]!++;
    });
  }
  return Array.from({ length: count }, (_, body) =>
    near.some(hits => hits[body]! >= corners[body]! * MOST),
  );
}

export interface EditedTile {
  glb: Uint8Array;
  removed: number;
  added: number;
}

/** `tile`: a decoded GLB (`decodeMeshoptGlb`). */
export function editTile(tile: ArrayBuffer, landmarks: readonly NewLandmark[]): EditedTile {
  const { json, body } = split(tile);
  const { parts } = readTile(tile);
  const chunks: Uint8Array[] = [body];
  let size = body.length;
  let [removed, added] = [0, 0];

  const store = (
    data: Float32Array | Uint32Array | Uint8Array,
    accessor: Partial<IAccessor> & Pick<IAccessor, 'type' | 'componentType' | 'count'>,
    stride?: number,
  ): number => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    padded.set(bytes);
    json.bufferViews!.push({
      buffer: 0,
      byteOffset: size,
      byteLength: bytes.length,
      ...(stride && { byteStride: stride }),
    });
    chunks.push(padded);
    size += padded.length;
    return json.accessors!.push({ bufferView: json.bufferViews!.length - 1, ...accessor }) - 1;
  };

  // The parts come in the order of nodes and primitives, as `readTile` walks them.
  let next = 0;
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const mesh = json.meshes![node.mesh]!;
    mesh.primitives = mesh.primitives.filter((primitive: IMeshPrimitive) => {
      if (primitive.indices === undefined || primitive.attributes.NORMAL === undefined) return true;
      const part = parts[next++]!;
      const { material, positions, indices, node: name } = part;
      const bucket = bucketOf(material);
      if (bucket !== BUCKET.solid && bucket !== BUCKET.detail) return true;
      if (STREET.test(material) || name.startsWith(HERO_LOD)) return true;
      const bodies = connectedBodies(positions, indices);
      const gone = oldBodies(bodies, part, landmarks);
      if (!gone.includes(true)) return true;
      const kept: number[] = [];
      bodies.of.forEach((b, t) => {
        if (gone[b]) removed++;
        else kept.push(indices[t * 3]!, indices[t * 3 + 1]!, indices[t * 3 + 2]!);
      });
      if (!kept.length) return false;
      primitive.indices = store(Uint32Array.from(kept), {
        type: 'SCALAR' as IAccessor['type'],
        componentType: UINT,
        count: kept.length,
      });
      return true;
    });
  }
  // A mesh without primitives is no valid glTF: the node goes.
  json.nodes = json.nodes!.map(node =>
    node.mesh !== undefined && !json.meshes![node.mesh]!.primitives.length
      ? { name: node.name! }
      : node,
  );

  for (const { id, place, light } of landmarks) {
    const model = readTile(light);
    const first = json.materials!.length;
    const materials = split(light).json.materials!;
    json.materials!.push(...materials);
    const primitives = model.parts.map((part): IMeshPrimitive => {
      placePart(part, place);
      const count = part.positions.length / 3;
      const vector = (width: number) => ({
        type: `VEC${width}` as IAccessor['type'],
        componentType: FLOAT,
        count,
      });
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      part.positions.forEach((v, i) => {
        lo[i % 3] = Math.min(lo[i % 3]!, v);
        hi[i % 3] = Math.max(hi[i % 3]!, v);
      });
      const shade = new Uint8Array(count * 4);
      for (let i = 0; i < count; i++) shade.fill(part.ambient?.[i] ?? 255, i * 4, i * 4 + 3);
      added += part.indices.length / 3;
      return {
        attributes: {
          POSITION: store(part.positions, { ...vector(3), min: lo, max: hi }),
          NORMAL: store(part.normals, vector(3)),
          ...(part.uv && { TEXCOORD_0: store(part.uv, vector(2)) }),
          COLOR_0: store(
            shade,
            { type: 'VEC3' as IAccessor['type'], componentType: UBYTE, normalized: true, count },
            4,
          ),
        },
        indices: store(Uint32Array.from(part.indices), {
          type: 'SCALAR' as IAccessor['type'],
          componentType: UINT,
          count: part.indices.length,
        }),
        material: first + part.look,
      };
    });
    const mesh = json.meshes!.push({ name: HERO_LOD + id, primitives }) - 1;
    const node = json.nodes.push({ name: HERO_LOD + id, mesh }) - 1;
    json.scenes![json.scene ?? 0]!.nodes.push(node);
  }
  json.buffers![0]!.byteLength = size;
  return { glb: join(json, chunks), removed, added };
}
