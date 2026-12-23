// Loads the optimised licensed car GLBs (public/assets/cars) and hands out meshes that share
// one StandardMaterial + WebP atlas per model. Every consumer (traffic, parked cars, drivable
// fleet) builds its own Mesh from the stored vertex data, so thin instances stay per-system.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import '../render/babylon-side-effects';
import { CAR_MANIFEST_URL, findCarSpec, parseCarManifest, type CarModelSpec } from './car-catalog';

interface StoredGeometry {
  positions: Float32Array;
  normals: Float32Array | null;
  uvs: Float32Array | null;
  indices: number[] | Uint16Array | Uint32Array;
}

interface CarAsset {
  spec: CarModelSpec;
  geometry: StoredGeometry;
  material: Material;
}

export interface CarLibrary {
  /** Loaded models (manifest order, failed GLBs omitted). */
  readonly specs: readonly CarModelSpec[];
  spec(id: string): CarModelSpec | null;
  /** Builds a fresh Mesh sharing this model's material/atlas; caller owns the mesh. */
  createMesh(id: string, name: string): Mesh | null;
  dispose(): void;
}

export interface CarLibraryDeps {
  /** Directory holding manifest.json and the GLBs (default `/assets/cars`). */
  baseUrl?: string;
  /** Test seam: returns the parsed manifest instead of fetching it. */
  fetchManifest?: (url: string) => Promise<unknown>;
  /** Test seam: loads one GLB and returns its first mesh instead of ImportMeshAsync. */
  importMesh?: (url: string, scene: Scene) => Promise<Mesh>;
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

/** Default GLB importer: imports the file, keeps the first mesh and drops its wrapper nodes. */
async function importCarGlb(url: string, scene: Scene): Promise<Mesh> {
  const result = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
  const meshes = result.meshes.filter(mesh => mesh.getTotalVertices() > 0) as Mesh[];
  const mesh = meshes[0];
  if (!mesh) {
    for (const item of result.meshes) item.dispose(false, false);
    for (const node of result.transformNodes) node.dispose();
    throw new Error(`car GLB ${url} has no mesh`);
  }
  mesh.parent = null;
  // Dispose wrapper nodes without recursing into children: the loader's root node owns the mesh.
  for (const item of result.meshes) if (item !== mesh) item.dispose(true, false);
  for (const node of result.transformNodes) if (node !== mesh) node.dispose(true);
  for (const group of result.animationGroups) group.dispose();
  mesh.position.setAll(0);
  mesh.rotation.setAll(0);
  mesh.scaling.setAll(1);
  return mesh;
}

/** Converts the glTF PBR material to the city's sRGB StandardMaterial, keeping its atlas. */
function carMaterial(scene: Scene, name: string, source: Material | null): Material {
  if (source instanceof StandardMaterial) return source;
  const material = new StandardMaterial(name, scene);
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
  material.diffuseColor = Color3.White();
  material.specularColor = new Color3(0.04, 0.04, 0.048);
  material.specularPower = 96;
  material.ambientColor = Color3.Black();
  material.emissiveColor = Color3.Black();
  // The source models all declare doubleSided materials and carry thin/open sheets (glass,
  // grilles, wheel arches); culling back faces punched visible holes through bodies. Keep the
  // exported normals for both sides (twoSidedLighting flips them on the back face and darkens
  // models whose winding disagrees with the glTF convention).
  material.backFaceCulling = false;
  // Drop the glTF PBR wrapper but keep its atlas texture: forceDisposeTextures must stay false
  // or the StandardMaterial ends up sampling a disposed texture (black bodies).
  source?.dispose(false, false);
  return material;
}

function readGeometry(mesh: Mesh): StoredGeometry {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!positions || !indices || positions.length < 9 || indices.length < 3)
    throw new Error(`mesh ${mesh.name} has no triangles`);
  const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  return {
    positions: new Float32Array(positions),
    normals: normals ? new Float32Array(normals) : null,
    uvs: uvs ? new Float32Array(uvs) : null,
    indices: indices as number[] | Uint16Array | Uint32Array,
  };
}

function applyGeometry(mesh: Mesh, geometry: StoredGeometry): void {
  const data = new VertexData();
  data.positions = geometry.positions;
  data.indices = geometry.indices;
  if (!geometry.normals) {
    const computed: number[] = [];
    VertexData.ComputeNormals(geometry.positions, geometry.indices, computed);
    data.normals = computed;
  } else data.normals = geometry.normals;
  if (geometry.uvs) data.uvs = geometry.uvs;
  data.applyToMesh(mesh);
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
      const mesh = await importMesh(`${base}/${spec.file}`, scene);
      try {
        const geometry = readGeometry(mesh);
        const material = carMaterial(
          scene,
          `cars/${spec.id}`,
          (mesh.material as Material | null) ?? null,
        );
        return { spec, geometry, material };
      } finally {
        mesh.dispose(false, false);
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
    createMesh(id, name) {
      const asset = assets.get(id);
      if (!asset) return null;
      const mesh = new Mesh(name, scene);
      applyGeometry(mesh, asset.geometry);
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
