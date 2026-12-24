// Loads the licensed car GLBs (public/assets/cars) and hands out meshes that share one material and
// WebP atlas per model. A file holds the levels of detail, finest first; the turning wheels are
// added here. Every consumer gets its own Mesh, so thin instances stay per mesh.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import '../render/babylon-side-effects';
import { CAR_MANIFEST_URL, findCarSpec, parseCarManifest, type CarModelSpec } from './car-catalog';
import { createCarMaterial } from './car-paint-plugin';
import { WHEEL_ATTRIBUTE } from './car-parts';
import { withWheels, type CarGeometryData } from './car-wheels';

interface CarAsset {
  spec: CarModelSpec;
  levels: CarGeometryData[];
  material: Material;
}

export interface CarLibrary {
  /** Loaded models (manifest order, failed GLBs omitted). */
  readonly specs: readonly CarModelSpec[];
  spec(id: string): CarModelSpec | null;
  /** Levels of detail of a model; a library without this has one. */
  levels?(id: string): number;
  /** Builds a fresh Mesh sharing this model's material/atlas; caller owns the mesh. */
  createMesh(id: string, name: string, level?: number): Mesh | null;
  dispose(): void;
}

export interface CarLibraryDeps {
  /** Directory holding manifest.json and the GLBs (default `/assets/cars`). */
  baseUrl?: string;
  /** Test seam: returns the parsed manifest instead of fetching it. */
  fetchManifest?: (url: string) => Promise<unknown>;
  /** Test seam: loads one GLB and returns its meshes, finest first. */
  importMesh?: (url: string, scene: Scene) => Promise<Mesh | Mesh[]>;
  /** Non-fatal per-model problems (missing/broken GLB). */
  onProblem?: (message: string) => void;
}

function baseUrlOf(deps: CarLibraryDeps): string {
  const url = deps.baseUrl ?? CAR_MANIFEST_URL.replace(/\/manifest\.json$/, '');
  return url.replace(/\/+$/, '');
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`car manifest: HTTP ${response.status}`);
  return response.json();
}

/** Default GLB importer: keeps the meshes in file order and drops their wrapper nodes. */
async function importCarGlb(url: string, scene: Scene): Promise<Mesh[]> {
  const result = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
  const meshes = result.meshes.filter(mesh => mesh.getTotalVertices() > 0) as Mesh[];
  for (const mesh of meshes) mesh.parent = null;
  // Not recursively: the loader's root node would take the meshes along.
  for (const item of result.meshes) if (!meshes.includes(item as Mesh)) item.dispose(true, false);
  for (const node of result.transformNodes) node.dispose(true);
  for (const group of result.animationGroups) group.dispose();
  if (meshes.length === 0) throw new Error(`car GLB ${url} has no mesh`);
  return meshes.sort((a, b) => a.name.localeCompare(b.name));
}

/** Converts the glTF PBR material to the city's sRGB StandardMaterial, keeping its atlas. */
function carMaterial(scene: Scene, name: string, source: Material | null): Material {
  if (source instanceof StandardMaterial) return source;
  const material = createCarMaterial(scene, name);
  let texture = null;
  if (source instanceof PBRMaterial) {
    texture = source.albedoTexture;
    source.albedoTexture = null;
  } else if (source) {
    const bag = source as unknown as { albedoTexture?: unknown; diffuseTexture?: unknown };
    const candidate = bag.albedoTexture ?? bag.diffuseTexture;
    if (candidate && typeof candidate === 'object') {
      const t = candidate as StandardMaterial['diffuseTexture'];
      if (t && typeof t.dispose === 'function') texture = t;
    }
  }
  if (texture) {
    // Match classic-look.ts: the city lights sRGB numbers directly in its grading space.
    texture.gammaSpace = false;
    material.diffuseTexture = texture;
  }
  // Drop the glTF PBR wrapper but keep its atlas texture: forceDisposeTextures must stay false
  // or the StandardMaterial ends up sampling a disposed texture (black bodies).
  source?.dispose(false, false);
  return material;
}

/** glTF faces are counter-clockwise; materials made in this right-handed scene want the other. */
function clockwise(indices: ArrayLike<number>): Uint32Array {
  const out = Uint32Array.from(indices);
  for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2]!, out[i + 1]!];
  return out;
}

function readGeometry(mesh: Mesh): CarGeometryData {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!positions || !indices || positions.length < 9 || indices.length < 3)
    throw new Error(`mesh ${mesh.name} has no triangles`);
  let normals: ArrayLike<number> | null = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (!normals) VertexData.ComputeNormals(positions, indices, (normals = [] as number[]));
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  const colours = mesh.getVerticesData(VertexBuffer.ColorKind);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: uvs ? new Float32Array(uvs) : null,
    colours: colours
      ? Uint8Array.from(colours, value => Math.round(value * 255))
      : new Uint8Array((positions.length / 3) * 4).fill(255),
    wheels: null,
    indices: clockwise(indices),
  };
}

function applyGeometry(mesh: Mesh, geometry: CarGeometryData): void {
  const { positions, normals, uvs, colours, wheels, indices } = geometry;
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  if (uvs) data.uvs = uvs;
  data.applyToMesh(mesh);
  const engine = mesh.getScene().getEngine();
  // Bytes instead of floats: the colours are a quarter of the size.
  mesh.setVerticesBuffer(
    new VertexBuffer(engine, colours, VertexBuffer.ColorKind, {
      size: 4,
      type: VertexBuffer.UNSIGNED_BYTE,
      normalized: true,
    }),
  );
  if (wheels)
    mesh.setVerticesBuffer(
      new VertexBuffer(engine, wheels, WHEEL_ATTRIBUTE, { size: 4, updatable: false }),
    );
}

/**
 * Loads the manifest and every model it lists. Rejects when the manifest itself is missing or
 * malformed; a broken individual GLB is skipped and reported through `onProblem`.
 */
export async function loadCarLibrary(scene: Scene, deps: CarLibraryDeps = {}): Promise<CarLibrary> {
  const base = baseUrlOf(deps);
  const raw = await (deps.fetchManifest
    ? deps.fetchManifest(`${base}/manifest.json`)
    : fetchJson(`${base}/manifest.json`));
  const manifest = parseCarManifest(raw);
  if (!manifest) throw new Error('car manifest is malformed');
  const importMesh = deps.importMesh ?? importCarGlb;
  const results = await Promise.allSettled(
    manifest.map(async spec => {
      const meshes = [await importMesh(`${base}/${spec.file}`, scene)].flat();
      const [mesh] = meshes;
      try {
        if (!mesh) throw new Error('no mesh');
        const levels = meshes
          .map(readGeometry)
          .map((geometry, level) =>
            spec.wheels ? withWheels(geometry, spec.wheels, level) : geometry,
          );
        const material = carMaterial(
          scene,
          `cars/${spec.id}`,
          (mesh.material as Material | null) ?? null,
        );
        return { spec, levels, material };
      } finally {
        for (const item of meshes) item.dispose(false, false);
      }
    }),
  );
  const assets = new Map<string, CarAsset>();
  for (let i = 0; i < results.length; i++) {
    const result = results[i]!;
    if (result.status === 'fulfilled') {
      assets.set(result.value.spec.id, result.value);
    } else {
      const error = result.reason as unknown;
      const spec = manifest[i]!;
      deps.onProblem?.(`car ${spec.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (assets.size === 0) throw new Error('no car models loaded');
  const specs = manifest.filter(spec => assets.has(spec.id));
  return {
    specs,
    spec: id => findCarSpec(specs, id),
    levels: id => assets.get(id)?.levels.length ?? 0,
    createMesh(id, name, level = 0) {
      const asset = assets.get(id);
      const geometry = asset?.levels[level];
      if (!asset || !geometry) return null;
      const mesh = new Mesh(name, scene);
      applyGeometry(mesh, geometry);
      mesh.material = asset.material;
      mesh.isPickable = false;
      return mesh;
    },
    dispose() {
      for (const asset of assets.values()) {
        asset.material.dispose(true, true);
      }
      assets.clear();
    },
  };
}
