import { citySurface } from './okh-art/surfaces';
import { cityArt } from './okh-art/textures';
// Babylon boundary for flat, right-handed city geometry. The positions and indices
// remain views into a single worker transfer until the meshes are released.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Geometry } from '@babylonjs/core/Meshes/geometry';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import { MAX_SHORT_VERTICES } from './batch-family';
import { rememberZoneSource } from './surface-match';
import { buildNewMaterials } from './new-materials';
import { bindPreparedBatch } from './prepared-batch';
import { validPreparedBatches, type PreparedBatch } from './tile-batches';
import { readBinaryTile, TileFlag, type TilePart } from './tile-binary';

interface TileSource {
  preparedBatches?: unknown;
  url: string;
  resolve: (uri: string) => Promise<string>;
  shared?: (uri: string, wrapU: number, wrapV: number, mask: boolean) => Texture | undefined;
  /** Runs synchronously after binding, before ownership passes to the caller. */
  finalize?(materials: PBRMaterial[]): void;
}

function bindGeometry(mesh: Mesh, part: TilePart): void {
  const scene = mesh.getScene();
  const geometry = new Geometry(mesh.name, scene);
  const packed = !!(part.flags & TileFlag.packed);
  const count = part.positions.length / (packed ? 4 : 3);
  const add = (
    kind: string,
    data: TilePart['positions'] | TilePart['normals'] | NonNullable<TilePart['uv']>,
    size: number,
    stride: number,
    type: number,
  ) => {
    const v = new VertexBuffer(scene.getEngine(), data, kind, {
      stride,
      size,
      type,
      normalized: type !== VertexBuffer.FLOAT,
      useBytes: true,
    });
    geometry.setVerticesBuffer(v, count);
  };
  try {
    geometry.setIndices(part.indices, count);
    add(
      VertexBuffer.PositionKind,
      part.positions,
      3,
      packed ? 8 : 12,
      packed ? VertexBuffer.SHORT : VertexBuffer.FLOAT,
    );
    add(
      VertexBuffer.NormalKind,
      part.normals,
      3,
      packed ? 4 : 12,
      packed ? VertexBuffer.BYTE : VertexBuffer.FLOAT,
    );
    if (part.uv) {
      const short = !!(part.flags & TileFlag.shortUv);
      add(
        VertexBuffer.UVKind,
        part.uv,
        2,
        short ? 4 : 8,
        short ? VertexBuffer.UNSIGNED_SHORT : VertexBuffer.FLOAT,
      );
    }
    geometry.applyToMesh(mesh);
  } catch (e) {
    geometry.dispose();
    throw e;
  }
}

function applySurface(m: PBRMaterial, part: TilePart): void {
  const v = part.values;
  m.enableSpecularAntiAliasing = true;
  m.albedoColor = Color3.FromArray(v, 6);
  m.metallic = v[10]!;
  m.roughness = v[11]!;
  m.emissiveColor = Color3.FromArray(v, 12);
  m.emissiveIntensity = v[15]!;
  m.metallicReflectanceColor = Color3.FromArray(v, 16);
  if (v[19]! >= 0) {
    m.clearCoat.isEnabled = true;
    m.clearCoat.useRoughnessFromMainTexture = false;
    m.clearCoat.remapF0OnInterfaceChange = false;
    m.clearCoat.intensity = v[19]!;
    m.clearCoat.roughness = v[20]!;
  }
  m.backFaceCulling = !(part.flags & TileFlag.twoSided);
  m.twoSidedLighting = !m.backFaceCulling;
  m.transparencyMode = Material.MATERIAL_OPAQUE;
  if (part.flags & TileFlag.mask) {
    m.transparencyMode = Material.MATERIAL_ALPHATEST;
    m.alpha = v[9]!;
    m.alphaCutOff = v[21]!;
    m.useAlphaFromAlbedoTexture = !!part.image;
  }
}

const wrap = (repeat: number) => (repeat ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE);

async function albedo(
  scene: Scene,
  part: TilePart,
  source: TileSource,
  own: Texture[],
): Promise<Texture> {
  const image = part.image!;
  const mask = !!(part.flags & TileFlag.mask);
  const u = wrap(part.flags & TileFlag.repeatU),
    v = wrap(part.flags & TileFlag.repeatV);
  let bytes: Uint8Array;
  let mime = 'image/jpeg';
  let suffix: string;
  if (typeof image === 'string') {
    if (image.endsWith('.png')) mime = 'image/png';
    if (image.endsWith('.webp')) mime = 'image/webp';
    suffix = image;
    const res = await fetch(await source.resolve(image));
    if (!res.ok) throw Error('HTTP ' + res.status + ' for ' + image);
    bytes = new Uint8Array(await res.arrayBuffer());
  } else {
    suffix = source.url + '#' + image.byteOffset;
    bytes = image;
  }
  if (scene.isDisposed) throw Error('Scene disposed before texture upload');
  let disposal: Observer<Scene> | undefined;
  return new Promise<Texture>((resolve, reject) => {
    disposal = scene.onDisposeObservable.add(() =>
      reject(Error('Scene disposed during texture upload')),
    );
    const texture = new Texture(null, scene, {
      noMipmap: false,
      invertY: false,
      samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      useSRGBBuffer: false,
      mimeType: mime,
      onLoad: () => resolve(texture),
      onError: msg => reject(Error(msg || 'BCT1 texture failed')),
    });
    own.push(texture);
    texture.wrapU = u;
    texture.wrapV = v;
    texture.hasAlpha = mask;
    texture.name = part.material + ' (Base Color)';
    texture.updateURL('data:' + suffix, bytes);
  }).finally(() => disposal?.remove());
}

function cachedAtlas(source: TileSource, part: TilePart): Texture | undefined {
  return typeof part.image === 'string'
    ? source.shared?.(
        part.image,
        wrap(part.flags & TileFlag.repeatU),
        wrap(part.flags & TileFlag.repeatV),
        !!(part.flags & TileFlag.mask),
      )
    : undefined;
}

function preparedRows(scene: Scene, parts: TilePart[], value: unknown) {
  if (!validPreparedBatches(parts, value)) return;
  const rows = new Map<number, PreparedBatch>();
  // A worker cannot know whether this scene installed the art catalog. Replay
  // affected rows through classic conversion and its semantic merge key.
  const art = cityArt(scene);
  const shortOnly = !scene.getEngine().getCaps().uintIndices;
  for (const batch of value) {
    // The worker does not know which index types the browser accepts.
    if (shortOnly && batch.positions.length > MAX_SHORT_VERTICES * 3) continue;
    if (art && batch.rows.some(i => citySurface(parts[i]!.material))) continue;
    for (const row of batch.rows) rows.set(row, batch);
  }
  return rows;
}

type ImportedTile<M extends Material> = { meshes: Mesh[]; materials: M[]; roots: Mesh[] };

export function importBinaryTile(
  scene: Scene,
  buffer: ArrayBuffer,
  source: TileSource & { preparedBatches?: never },
): Promise<ImportedTile<PBRMaterial>>;
export function importBinaryTile(
  scene: Scene,
  buffer: ArrayBuffer,
  source: TileSource,
): Promise<ImportedTile<PBRMaterial | StandardMaterial>>;
/** Never expose a half-imported tile. Failed uploads release the resources this call owns. */
export async function importBinaryTile(scene: Scene, buffer: ArrayBuffer, source: TileSource) {
  if (!scene.useRightHandedSystem) throw Error('BCT1 requires a right-handed scene');
  const parts = readBinaryTile(buffer);
  const rows =
    source.preparedBatches === undefined
      ? undefined
      : preparedRows(scene, parts, source.preparedBatches);
  const prepared: StandardMaterial[] = [];
  const textures: Texture[] = [];
  const meshes: Mesh[] = [];
  const materials: PBRMaterial[] = [];
  try {
    const survivors = rows ? parts.filter((_, i) => !rows.has(i)) : parts;
    const surfaces = new Map(survivors.map(part => [part.surface, part]));
    const loaded = new Map<number, Texture>();
    const pending = [...surfaces.values()].filter(p => p.image);
    const upload = async (part: TilePart) =>
      loaded.set(part.surface, await albedo(scene, part, source, textures));
    // The last live owner of an atlas can leave while an image is loading. Borrow
    // only in the final synchronous section; if one disappeared, upload that one
    // and recheck all other loans. Each extra pass owns at least one more texture.
    let missing = pending.filter(p => !cachedAtlas(source, p));
    do {
      const results = await Promise.allSettled(missing.map(upload));
      for (const result of results) if (result.status === 'rejected') throw result.reason;
      if (scene.isDisposed) throw Error('Scene disposed during tile import');
      missing = pending.filter(p => !loaded.has(p.surface) && !cachedAtlas(source, p));
    } while (missing.length);
    const bySurface = new Map<number, PBRMaterial>();
    buildNewMaterials(scene, () => {
      for (const part of surfaces.values()) {
        const m = new PBRMaterial(part.material, scene);
        materials.push(m);
        applySurface(m, part);
        if (part.image) {
          const tex = loaded.get(part.surface) ?? cachedAtlas(source, part);
          if (!tex) throw Error('Unresolved BCT1 atlas');
          m.albedoTexture = tex;
        }
        bySurface.set(part.surface, m);
      }
    });
    const root = new Mesh('__root__', scene);
    meshes.push(root);
    root.rotationQuaternion = Quaternion.Identity();
    let zoneImport: symbol | undefined;
    for (const [row, part] of parts.entries()) {
      const batch = rows?.get(row);
      if (batch) {
        if (row === batch.rows[0]) bindPreparedBatch(scene, batch, part, meshes, prepared, parts);
        continue;
      }
      const m = bySurface.get(part.surface)!;
      const mesh = new Mesh(part.name, scene);
      meshes.push(mesh);
      mesh.parent = root;
      mesh.position = Vector3.FromArray(part.values, 0);
      mesh.scaling = Vector3.FromArray(part.values, 3);
      mesh.rotationQuaternion = Quaternion.Identity();
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      mesh.material = m;
      bindGeometry(mesh, part);
      if (
        rows &&
        ((part.image === null && !part.uv && !(part.flags & TileFlag.packed)) ||
          (typeof part.image === 'string' && part.uv && part.flags & TileFlag.packed))
      )
        rememberZoneSource(
          mesh,
          part,
          row,
          (zoneImport ??= Symbol()),
          m.albedoTexture as Texture | null,
        );
    }
    source.finalize?.(materials);
    return {
      meshes,
      materials: prepared.length ? [...materials, ...prepared] : materials,
      roots: [root],
    };
  } catch (error) {
    for (const m of meshes) if (!m.isDisposed()) m.dispose(false, false);
    for (const m of prepared) m.dispose(false, false);
    for (const m of materials) m.dispose(false, false);
    for (const t of textures) t.dispose();
    throw error;
  }
}
