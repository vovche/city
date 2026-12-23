// Worker-only compatibility adapter. Unknown input is left to the GLB loader.
// The file exporter may use the same layout without shipping this adapter.
import type { IGLTF, IMaterial } from 'babylonjs-gltf2interface';
import {
  HEADER_WORDS,
  MAX_MESHES,
  MAX_PACKET_BYTES,
  ROW_FIELDS,
  MAX_NAME_BYTES,
  ROW_WORDS,
  TILE_MAGIC,
  TileFlag,
} from './tile-binary';

const encoder = new TextEncoder();
const FLOAT = 5126,
  SHORT = 5122,
  UNSIGNED_SHORT = 5123,
  BYTE = 5120;
const EXTENSIONS = new Set([
  'KHR_mesh_quantization',
  'EXT_texture_webp',
  'KHR_materials_specular',
  'KHR_materials_clearcoat',
  'KHR_materials_emissive_strength',
]);
const wraps = new Set([10497, 33071]); // repeat, clamp
const only = (obj: object, allowed: string[]) =>
  Object.keys(obj).every(key => allowed.includes(key));
const vector = (v: number[] | undefined, defaults: number[]) => (v === undefined ? defaults : v);
const ZERO = [0, 0, 0],
  ONE = [1, 1, 1],
  WHITE = [1, 1, 1, 1];

function surface(m: IMaterial) {
  const pbr = m.pbrMetallicRoughness;
  if (
    !m.name ||
    !pbr ||
    !only(m, [
      'name',
      'pbrMetallicRoughness',
      'doubleSided',
      'alphaMode',
      'alphaCutoff',
      'extensions',
      'emissiveFactor',
    ]) ||
    !only(pbr, ['baseColorTexture', 'baseColorFactor', 'metallicFactor', 'roughnessFactor']) ||
    (m.alphaMode && m.alphaMode !== 'OPAQUE' && m.alphaMode !== 'MASK')
  )
    return;
  const ext = m.extensions ?? {};
  const spec = ext.KHR_materials_specular;
  const clear = ext.KHR_materials_clearcoat;
  const glow = ext.KHR_materials_emissive_strength;
  if (
    !only(ext, [
      'KHR_materials_specular',
      'KHR_materials_clearcoat',
      'KHR_materials_emissive_strength',
    ]) ||
    (spec && !only(spec, ['specularColorFactor'])) ||
    (clear && !only(clear, ['clearcoatFactor', 'clearcoatRoughnessFactor'])) ||
    (glow && !only(glow, ['emissiveStrength']))
  )
    return;
  const values = [
    ...vector(pbr.baseColorFactor, WHITE),
    pbr.metallicFactor ?? 1,
    pbr.roughnessFactor ?? 1,
    ...vector(m.emissiveFactor, ZERO),
    glow?.emissiveStrength ?? 1,
    ...vector(spec?.specularColorFactor, ONE),
    clear ? (clear.clearcoatFactor ?? 0) : -1,
    clear?.clearcoatRoughnessFactor ?? 0,
    m.alphaCutoff ?? 0.5,
  ];
  return {
    values,
    texture: pbr.baseColorTexture,
    name: m.name,
    flags: (m.doubleSided ? TileFlag.twoSided : 0) | (m.alphaMode === 'MASK' ? TileFlag.mask : 0),
  };
}

export interface Packet {
  buffer: ArrayBuffer;
  body: Uint8Array;
}
export function makeTilePacket(gltf: IGLTF, bodyBytes: number): Packet | null {
  const { nodes, materials, meshes, bufferViews: views, accessors } = gltf;
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  if (
    !Number.isSafeInteger(bodyBytes) ||
    bodyBytes < 1 ||
    bodyBytes > MAX_PACKET_BYTES ||
    !nodes ||
    !nodes.length ||
    nodes.length > MAX_MESHES ||
    !materials ||
    materials.length > MAX_MESHES ||
    !meshes ||
    !views ||
    !accessors ||
    gltf.buffers?.length !== 1 ||
    gltf.buffers[0]?.uri ||
    gltf.animations?.length ||
    gltf.skins?.length ||
    gltf.cameras?.length ||
    gltf.extensions ||
    gltf.scenes?.length !== 1 ||
    scene?.nodes?.length !== nodes.length ||
    scene.nodes.some((v, i) => v !== i) ||
    gltf.extensionsUsed?.some(e => !EXTENSIONS.has(e)) ||
    gltf.extensionsRequired?.some(e => !EXTENSIONS.has(e))
  )
    return null;
  const entries = new ArrayBuffer((HEADER_WORDS + nodes.length * ROW_WORDS) * 4);
  const strings: Uint8Array[] = [];
  let cursor = entries.byteLength;
  const text = (s: string) => {
    const start = cursor;
    const b = encoder.encode(s);
    if (!b.length || b.length > MAX_NAME_BYTES || b.includes(0)) return 0;
    strings.push(b);
    cursor += b.length + 1;
    return start;
  };
  function attribute(
    i: number | undefined,
    kind: string,
    component: number,
    stride: number,
    normalized = false,
  ) {
    const a = i === undefined ? undefined : accessors?.[i];
    const v = a?.bufferView === undefined ? undefined : views?.[a.bufferView];
    if (
      !a ||
      !v ||
      v.buffer !== 0 ||
      v.extensions ||
      a.type !== kind ||
      a.componentType !== component ||
      !!a.normalized !== normalized ||
      a.sparse ||
      a.extensions ||
      (v.byteStride ?? (normalized && kind === 'VEC3' ? 0 : stride)) !== stride ||
      a.count < 1 ||
      !Number.isInteger(a.count)
    )
      return;
    const sub = a.byteOffset ?? 0,
      offset = (v.byteOffset ?? 0) + sub;
    if (
      sub < 0 ||
      offset < 0 ||
      sub + stride * a.count > v.byteLength ||
      offset + stride * a.count > bodyBytes ||
      !Number.isSafeInteger(offset) ||
      offset % (kind === 'SCALAR' ? 2 : 4)
    )
      return;
    return { offset, count: a.count };
  }
  for (const [i, node] of nodes.entries()) {
    const mesh = node.mesh === undefined ? undefined : meshes[node.mesh];
    const p = mesh?.primitives[0];
    if (
      !node.name ||
      !only(node, ['name', 'mesh', 'translation', 'scale']) ||
      !p ||
      mesh!.primitives.length !== 1 ||
      !only(mesh!, ['name', 'primitives']) ||
      !only(p, ['attributes', 'mode', 'indices', 'material']) ||
      (p.mode ?? 4) !== 4 ||
      p.material === undefined ||
      !only(p.attributes, ['POSITION', 'NORMAL', 'TEXCOORD_0'])
    )
      return null;
    const a = p.attributes;
    const packed = a.POSITION !== undefined && accessors[a.POSITION]?.componentType === SHORT;
    const pos = attribute(a.POSITION, 'VEC3', packed ? SHORT : FLOAT, packed ? 8 : 12, packed);
    const normal = attribute(a.NORMAL, 'VEC3', packed ? BYTE : FLOAT, packed ? 4 : 12, packed);
    const shortUv =
      a.TEXCOORD_0 !== undefined && accessors[a.TEXCOORD_0]?.componentType === UNSIGNED_SHORT;
    const uv = attribute(
      a.TEXCOORD_0,
      'VEC2',
      shortUv ? UNSIGNED_SHORT : FLOAT,
      shortUv ? 4 : 8,
      shortUv,
    );
    const indices = attribute(p.indices, 'SCALAR', UNSIGNED_SHORT, 2);
    const m = materials[p.material];
    const mat = m && surface(m);
    if (
      !pos ||
      pos.count > 65536 ||
      !normal ||
      pos.count !== normal.count ||
      !indices ||
      indices.count % 3 ||
      !mat ||
      (a.TEXCOORD_0 !== undefined && uv?.count !== pos.count)
    )
      return null;
    const base = (HEADER_WORDS + i * ROW_WORDS) * 4;
    const row = new Uint32Array(entries, base, ROW_FIELDS);
    let flags = mat.flags | (packed ? TileFlag.packed : 0) | (shortUv ? TileFlag.shortUv : 0);
    let image = 0,
      bytes = 0;
    if (mat.texture) {
      // A legacy hospital mesh has an albedo but no UV accessor. Keep the
      // absence of UVs exactly as Babylon sees it, without synthesising data.
      if (!only(mat.texture, ['index', 'texCoord']) || (mat.texture.texCoord ?? 0) !== 0)
        return null;
      const t = gltf.textures?.[mat.texture.index];
      const sampler = t?.sampler === undefined ? undefined : gltf.samplers?.[t.sampler];
      const index = t?.extensions?.EXT_texture_webp?.source ?? t?.source;
      const img = index === undefined ? undefined : gltf.images?.[index];
      if (
        !t ||
        !sampler ||
        !img ||
        sampler.magFilter !== 9729 ||
        sampler.minFilter !== 9987 ||
        !wraps.has(sampler.wrapS ?? 10497) ||
        !wraps.has(sampler.wrapT ?? 10497) ||
        (t.extensions && !only(t.extensions, ['EXT_texture_webp']))
      )
        return null;
      if ((sampler.wrapS ?? 10497) === 10497) flags |= TileFlag.repeatU;
      if ((sampler.wrapT ?? 10497) === 10497) flags |= TileFlag.repeatV;
      if (img.uri) {
        if (!/^atlases\/[0-9a-f]{16}\.(jpg|jpeg|png|webp)$/.test(img.uri)) return null;
        image = text(img.uri);
      } else {
        const v = img.bufferView === undefined ? undefined : views[img.bufferView];
        if (
          !v ||
          v.buffer !== 0 ||
          img.mimeType !== 'image/jpeg' ||
          v.byteLength <= 0 ||
          (v.byteOffset ?? 0) + v.byteLength > bodyBytes
        )
          return null;
        image = v.byteOffset ?? 0;
        bytes = v.byteLength;
      }
    }
    const name = text(node.name),
      material = text(mat.name);
    if (!name || !material) return null;
    row.set([
      name,
      material,
      pos.count,
      indices.count,
      pos.offset,
      normal.offset,
      uv?.offset ?? 0,
      indices.offset,
      flags,
      image,
      bytes,
      p.material,
    ]);
    const floats = [...vector(node.translation, ZERO), ...vector(node.scale, ONE), ...mat.values];
    if (floats.length !== ROW_WORDS - ROW_FIELDS || !floats.every(Number.isFinite)) return null;
    new Float32Array(entries, base + ROW_FIELDS * 4, ROW_WORDS - ROW_FIELDS).set(floats);
    // A zero offset can also mean that UVs are absent.
    if (uv) row[6] = uv.offset + 1;
  }
  const start = Math.ceil(cursor / 4) * 4;
  if (start + bodyBytes > MAX_PACKET_BYTES) return null;
  const data = new Uint8Array(start + bodyBytes);
  const u32 = new Uint32Array(entries);
  u32.set([TILE_MAGIC, data.length, nodes.length, start]);
  for (let i = HEADER_WORDS; i < u32.length; i += ROW_WORDS) {
    for (const field of [4, 5, 7]) u32[i + field] = u32[i + field]! + start;
    if (u32[i + 6]) u32[i + 6] = u32[i + 6]! + start - 1;
    if (u32[i + 10]) u32[i + 9] = u32[i + 9]! + start;
  }
  data.set(new Uint8Array(entries));
  cursor = entries.byteLength;
  for (const b of strings) {
    data.set(b, cursor);
    cursor += b.length + 1;
  }
  return { buffer: data.buffer, body: data.subarray(start) };
}
