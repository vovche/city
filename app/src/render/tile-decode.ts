import type { IGLTF } from 'babylonjs-gltf2interface';
import { MAX_PACKET_BYTES } from './tile-binary';
import { makeTilePacket, type Packet } from './tile-pack';

/**
 * Pure GLB transform used by the tile worker: decodes every EXT_meshopt_compression buffer view
 * into plain bytes and drops the extension, so the main-thread glTF loader never runs the
 * (CPU-heavy) meshopt decoder. Textures and everything else are copied untouched.
 */

export const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const EXTENSION = 'EXT_meshopt_compression';
const ALIGN = 4;
const HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;

/** The subset of the meshoptimizer decoder this transform needs. */
export interface MeshoptLike {
  ready?: Promise<void>;
  decodeGltfBuffer(
    target: Uint8Array,
    count: number,
    size: number,
    source: Uint8Array,
    mode: string,
    filter?: string,
  ): void;
}

interface MeshoptView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride: number;
  count: number;
  mode: string;
  filter?: string;
}

interface BufferViewJson {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  extensions?: Record<string, unknown>;
}

interface GltfJson {
  buffers?: { byteLength: number; uri?: string; extensions?: unknown }[];
  bufferViews?: BufferViewJson[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  [key: string]: unknown;
}

function pad(length: number): number {
  return (ALIGN - (length % ALIGN)) % ALIGN;
}

/** Check GLB v2 framing only. Skip chunk payloads, including JSON and unknown extensions. */
export function isCompleteGlb(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < HEADER_BYTES + CHUNK_HEADER_BYTES) return false;
  const view = new DataView(buffer);
  if (
    view.getUint32(0, true) !== GLB_MAGIC ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== buffer.byteLength ||
    view.getUint32(HEADER_BYTES + 4, true) !== CHUNK_JSON ||
    view.getUint32(HEADER_BYTES, true) === 0
  )
    return false;
  let offset = HEADER_BYTES;
  for (let index = 0; offset < buffer.byteLength; index++) {
    if (offset + CHUNK_HEADER_BYTES > buffer.byteLength) return false;
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    if (type === CHUNK_JSON && index !== 0) return false;
    if (type === CHUNK_BIN && index !== 1) return false;
    if (length % ALIGN !== 0) return false;
    offset += CHUNK_HEADER_BYTES + length;
  }
  return offset === buffer.byteLength;
}

/** True when the JSON declares EXT_meshopt_compression, without decoding any binary views. */
export function usesMeshopt(glb: ArrayBuffer): boolean {
  if (!isCompleteGlb(glb)) return false;
  const parsed = splitGlb(glb);
  return !!parsed?.json.extensionsUsed?.includes(EXTENSION);
}

function splitGlb(glb: ArrayBuffer): { json: GltfJson; bin: Uint8Array | null } | null {
  const view = new DataView(glb);
  let offset = HEADER_BYTES;
  let json: GltfJson | null = null;
  let bin: Uint8Array | null = null;
  while (offset + CHUNK_HEADER_BYTES <= glb.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + CHUNK_HEADER_BYTES;
    if (start + length > glb.byteLength) return null;
    if (type === CHUNK_JSON && !json) {
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, start, length))) as GltfJson;
    } else if (type === CHUNK_BIN && !bin) {
      bin = new Uint8Array(glb, start, length);
    }
    offset = start + length + pad(length);
  }
  return json ? { json, bin } : null;
}

/** Allocate the GLB once, before meshopt runs, so its output goes straight into the transfer. */
function glbPacket(json: GltfJson, size: number): Packet {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonSize = text.length + pad(text.length);
  const start = HEADER_BYTES + 2 * CHUNK_HEADER_BYTES + jsonSize;
  const out = new Uint8Array(start + size);
  const header = new DataView(out.buffer);
  header.setUint32(0, GLB_MAGIC, true);
  header.setUint32(4, 2, true);
  header.setUint32(8, out.length, true);
  header.setUint32(12, jsonSize, true);
  header.setUint32(16, CHUNK_JSON, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonSize);
  header.setUint32(20 + jsonSize, size, true);
  header.setUint32(24 + jsonSize, CHUNK_BIN, true);
  return { buffer: out.buffer, body: out.subarray(start) };
}

// In particular, avoid parsing the entire multi-megabyte model graph just to
// discover it uses Draco. The real extension list is checked after this filter.
const token = new TextEncoder().encode(EXTENSION);
function mayUseMeshopt(glb: ArrayBuffer): boolean {
  const len = new DataView(glb).getUint32(HEADER_BYTES, true);
  const data = new Uint8Array(glb, HEADER_BYTES + CHUNK_HEADER_BYTES, len);
  // A GLB may use Unicode escapes in its extension name. Defer to the JSON parser in that case.
  if (data.includes(0x5c)) return true;
  for (let pos = data.indexOf(token[0]!); pos >= 0; pos = data.indexOf(token[0]!, pos + 1)) {
    if (data[pos + 1] !== token[1] || data[pos + 2] !== token[2]) continue;
    let i = 3;
    while (i < token.length && data[pos + i] === token[i]) i++;
    if (i === token.length) return true;
  }
  return false;
}

export async function decodeMeshoptGlb(
  glb: ArrayBuffer,
  decoder: MeshoptLike,
  binary = false,
): Promise<ArrayBuffer> {
  if (!isCompleteGlb(glb) || (!binary && !mayUseMeshopt(glb))) return glb;
  const parsed = splitGlb(glb);
  if (!parsed?.bin) return glb;
  const { json, bin } = parsed;
  const direct = (size: number) => (binary ? makeTilePacket(json as unknown as IGLTF, size) : null);
  if (!json.extensionsUsed?.includes(EXTENSION)) {
    const packet = direct(bin.byteLength);
    if (!packet) return glb;
    packet.body.set(bin);
    return packet.buffer;
  }
  const views = json.bufferViews ?? [];
  let size = 0;
  const rewritten = views.map((view): BufferViewJson => {
    const ext = view.extensions?.[EXTENSION] as MeshoptView | undefined;
    const source = ext ?? view;
    const offset = source.byteOffset ?? 0;
    if (
      source.buffer !== 0 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(source.byteLength) ||
      source.byteLength < 0 ||
      offset + source.byteLength > bin.byteLength
    )
      throw Error('tile view outside the BIN chunk');
    if (
      ext &&
      (!Number.isSafeInteger(ext.count) ||
        ext.count <= 0 ||
        !Number.isSafeInteger(ext.byteStride) ||
        ext.byteStride <= 0)
    )
      throw Error('invalid meshopt count or stride');
    const length = ext ? ext.count * ext.byteStride : view.byteLength;
    if (
      !Number.isSafeInteger(length) ||
      length < 0 ||
      length !== view.byteLength ||
      size + length > MAX_PACKET_BYTES
    )
      throw Error('invalid meshopt output size');
    const result: BufferViewJson = { ...view, buffer: 0, byteOffset: size, byteLength: length };
    size += length + pad(length);
    if (ext) {
      const extensions = { ...view.extensions };
      delete extensions[EXTENSION];
      if (Object.keys(extensions).length) result.extensions = extensions;
      else delete result.extensions;
    }
    return result;
  });
  json.bufferViews = rewritten;
  json.buffers = [{ byteLength: size }];
  for (const key of ['extensionsUsed', 'extensionsRequired'] as const) {
    const other = json[key]?.filter(s => s !== EXTENSION);
    if (other?.length) json[key] = other;
    else delete json[key];
  }
  if (decoder.ready) await decoder.ready;
  const packet = direct(size) ?? glbPacket(json, size);
  for (const [i, view] of views.entries()) {
    const ext = view.extensions?.[EXTENSION] as MeshoptView | undefined;
    const source = ext ?? view;
    const start = source.byteOffset ?? 0;
    const data = bin.subarray(start, start + source.byteLength);
    const out = rewritten[i]!;
    const target = packet.body.subarray(out.byteOffset!, out.byteOffset! + out.byteLength);
    if (ext)
      decoder.decodeGltfBuffer(target, ext.count, ext.byteStride, data, ext.mode, ext.filter);
    else target.set(data);
  }
  return packet.buffer;
}
