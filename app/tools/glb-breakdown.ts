// Breaks a GLB down by content: textures / geometry / animations / markup (JSON chunk).
// Pure parser, no dependencies: `bun tools/glb-breakdown.ts [file.glb] [--json]`.
// Draco geometry lives in one bufferView per primitive (KHR_draco_mesh_compression); it is counted as geometry.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface GlbBreakdown {
  totalBytes: number;
  jsonBytes: number;
  binBytes: number;
  textureBytes: number;
  textureCount: number;
  textureMimeBytes: Record<string, number>;
  /** largest few textures, bytes of the encoded image */
  textureTop: { name: string; mime: string; bytes: number; width: number; height: number }[];
  /** sum of width*height over all PNG textures: what the GPU holds uncompressed ×4 bytes */
  texturePixels: number;
  /** images whose encoded bytes are identical to an earlier one */
  duplicateImages: number;
  geometryBytes: number;
  dracoBytes: number;
  rawGeometryBytes: number;
  animationBytes: number;
  otherBytes: number;
  nodes: number;
  meshes: number;
  materials: number;
  images: number;
  animations: number;
  extensionsUsed: string[];
}

interface Gltf {
  bufferViews?: { byteLength: number; byteOffset?: number }[];
  accessors?: { bufferView?: number }[];
  images?: { bufferView?: number; mimeType?: string; name?: string; uri?: string }[];
  meshes?: {
    primitives: {
      attributes: Record<string, number>;
      indices?: number;
      extensions?: Record<string, { bufferView: number }>;
    }[];
  }[];
  animations?: { samplers: { input: number; output: number }[] }[];
  nodes?: unknown[];
  materials?: unknown[];
  extensionsUsed?: string[];
}

export function breakdownGlb(bytes: Uint8Array): GlbBreakdown {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as Gltf;
  const binOffset = 20 + jsonLength;
  const binBytes = binOffset + 8 <= bytes.byteLength ? view.getUint32(binOffset, true) : 0;
  const views = json.bufferViews ?? [];
  const owner = new Map<number, 'texture' | 'draco' | 'geometry' | 'animation'>();
  const textureMimeBytes: Record<string, number> = {};
  const textureTop: GlbBreakdown['textureTop'] = [];
  let texturePixels = 0;
  let duplicateImages = 0;
  const seen = new Set<string>();
  (json.images ?? []).forEach((image, i) => {
    if (image.bufferView === undefined) return;
    owner.set(image.bufferView, 'texture');
    const size = views[image.bufferView]?.byteLength ?? 0;
    const mime = image.mimeType ?? 'unknown';
    textureMimeBytes[mime] = (textureMimeBytes[mime] ?? 0) + size;
    const start = binOffset + 8 + (views[image.bufferView]?.byteOffset ?? 0);
    const data = bytes.subarray(start, start + size);
    // PNG IHDR: width and height are big-endian u32 at bytes 16 and 20
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const png = mime === 'image/png' && size > 24;
    const width = png ? dv.getUint32(16) : 0;
    const height = png ? dv.getUint32(20) : 0;
    texturePixels += width * height;
    const key = new Bun.CryptoHasher('sha1').update(data).digest('hex');
    if (seen.has(key)) duplicateImages++;
    seen.add(key);
    textureTop.push({ name: image.name ?? `image${i}`, mime, bytes: size, width, height });
  });
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives) {
      const draco = prim.extensions?.KHR_draco_mesh_compression;
      if (draco) owner.set(draco.bufferView, 'draco');
      for (const accessor of [...Object.values(prim.attributes), prim.indices]) {
        const v = accessor === undefined ? undefined : json.accessors?.[accessor]?.bufferView;
        if (v !== undefined && !owner.has(v)) owner.set(v, 'geometry');
      }
    }
  }
  for (const anim of json.animations ?? []) {
    for (const s of anim.samplers) {
      for (const accessor of [s.input, s.output]) {
        const v = json.accessors?.[accessor]?.bufferView;
        if (v !== undefined && !owner.has(v)) owner.set(v, 'animation');
      }
    }
  }
  const sum = { texture: 0, draco: 0, geometry: 0, animation: 0 };
  let other = 0;
  views.forEach((v, i) => {
    const kind = owner.get(i);
    if (kind) sum[kind] += v.byteLength;
    else other += v.byteLength;
  });
  textureTop.sort((a, b) => b.bytes - a.bytes);
  return {
    totalBytes: bytes.byteLength,
    jsonBytes: jsonLength,
    binBytes,
    textureBytes: sum.texture,
    textureCount: (json.images ?? []).length,
    textureMimeBytes,
    textureTop: textureTop.slice(0, 5),
    texturePixels,
    duplicateImages,
    geometryBytes: sum.draco + sum.geometry,
    dracoBytes: sum.draco,
    rawGeometryBytes: sum.geometry,
    animationBytes: sum.animation,
    otherBytes: other,
    nodes: (json.nodes ?? []).length,
    meshes: (json.meshes ?? []).length,
    materials: (json.materials ?? []).length,
    images: (json.images ?? []).length,
    animations: (json.animations ?? []).length,
    extensionsUsed: json.extensionsUsed ?? [],
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const file = resolve(args.find(a => !a.startsWith('--')) ?? 'public/okhtyrka/okhtyrka-5_5.glb');
  const result = breakdownGlb(readFileSync(file));
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else console.table(result);
}
