// On-demand loader for the baked MakeHuman people assets (bodies, crowd LODs).
// Raw bytes are cached process-wide; per-scene AssetContainers are parsed once
// and cloned for every avatar. The renderer stays synchronous: callers get a
// root node immediately and the skinned meshes attach when the variant arrives.
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import '../babylon-side-effects';

export type PeopleAssetLoader = (relativePath: string) => Promise<Uint8Array>;
export type CrowdLook = 'a' | 'b';

/** Browser default: static files under public/people/. */
const DEFAULT_BASE = '/people/';
let assetLoader: PeopleAssetLoader | null = null;
const rawCache = new Map<string, Promise<Uint8Array>>();

/** Test seam: route asset reads through a local disk loader instead of fetch. */
export function configurePeopleAssetLoader(loader: PeopleAssetLoader | null): void {
  assetLoader = loader;
  rawCache.clear();
}

async function readBytes(relativePath: string): Promise<Uint8Array> {
  const key = relativePath;
  const cached = rawCache.get(key);
  if (cached) return cached;
  const pending = (async () => {
    if (assetLoader) return assetLoader(relativePath);
    const response = await fetch(`${DEFAULT_BASE}${relativePath}`);
    if (!response.ok) throw new Error(`people asset ${relativePath}: HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  })();
  rawCache.set(key, pending);
  pending.catch(() => rawCache.delete(key));
  return pending;
}

export function bodyAssetPath(variantId: number): string {
  return `bodies/body-${String(variantId).padStart(2, '0')}.glb`;
}

export function crowdAssetPath(variantId: number, look: CrowdLook): string {
  return `crowd/crowd-${String(variantId).padStart(2, '0')}${look}.glb`;
}

export function peopleTextureUrl(name: string): string {
  return `${DEFAULT_BASE}tex/${name}.webp`;
}

interface SceneAssetCache {
  bodies: Map<number, Promise<AssetContainer>>;
  crowds: Map<string, Promise<AssetContainer>>;
  bodiesReady: Map<number, AssetContainer>;
  crowdsReady: Map<string, AssetContainer>;
  containers: AssetContainer[];
}

const sceneCaches = new WeakMap<Scene, SceneAssetCache>();

function cacheFor(scene: Scene): SceneAssetCache {
  let cache = sceneCaches.get(scene);
  if (cache) return cache;
  const created: SceneAssetCache = {
    bodies: new Map(),
    crowds: new Map(),
    bodiesReady: new Map(),
    crowdsReady: new Map(),
    containers: [],
  };
  sceneCaches.set(scene, created);
  scene.onDisposeObservable.addOnce(() => {
    // Only dispose containers parsed for this scene; scene meshes/materials are already released.
    for (const container of created.containers) {
      try {
        container.dispose();
      } catch {
        // Scene teardown already released whatever it owned.
      }
    }
    created.containers.length = 0;
    created.bodies.clear();
    created.crowds.clear();
    created.bodiesReady.clear();
    created.crowdsReady.clear();
  });
  return created;
}

async function loadContainer(scene: Scene, relativePath: string): Promise<AssetContainer> {
  const cache = cacheFor(scene);
  const bytes = await readBytes(relativePath);
  if (scene.isDisposed) throw new Error('scene disposed before people asset loaded');
  const container = await LoadAssetContainerAsync(bytes, scene, {
    pluginExtension: '.glb',
    name: relativePath,
  });
  cache.containers.push(container);
  return container;
}

/** Parses (once per scene) the near body template for a variant. */
export function loadBodyTemplate(scene: Scene, variantId: number): Promise<AssetContainer> {
  const cache = cacheFor(scene);
  let pending = cache.bodies.get(variantId);
  if (!pending) {
    pending = loadContainer(scene, bodyAssetPath(variantId)).then(container => {
      cache.bodiesReady.set(variantId, container);
      return container;
    });
    cache.bodies.set(variantId, pending);
    pending.catch(() => cache.bodies.delete(variantId));
  }
  return pending;
}

/** Synchronous cache hit so preloaded variants attach in buildHumanoid itself. */
export function bodyTemplateIfReady(scene: Scene, variantId: number): AssetContainer | null {
  return sceneCaches.get(scene)?.bodiesReady.get(variantId) ?? null;
}

/** Parses (once per scene) a vertex-colour crowd LOD template. */
export function loadCrowdTemplate(
  scene: Scene,
  variantId: number,
  look: CrowdLook,
): Promise<AssetContainer> {
  const cache = cacheFor(scene);
  const key = `${variantId}${look}`;
  let pending = cache.crowds.get(key);
  if (!pending) {
    pending = loadContainer(scene, crowdAssetPath(variantId, look)).then(container => {
      cache.crowdsReady.set(key, container);
      return container;
    });
    cache.crowds.set(key, pending);
    pending.catch(() => cache.crowds.delete(key));
  }
  return pending;
}

export function crowdTemplateIfReady(
  scene: Scene,
  variantId: number,
  look: CrowdLook,
): AssetContainer | null {
  return sceneCaches.get(scene)?.crowdsReady.get(`${variantId}${look}`) ?? null;
}

/** Await a body template before buildHumanoid (tests and first-frame preload). */
export async function preloadBodyVariant(scene: Scene, variantId: number): Promise<void> {
  await loadBodyTemplate(scene, variantId);
}

/** Await several body templates in parallel. */
export async function preloadBodyVariants(
  scene: Scene,
  variantIds: readonly number[],
): Promise<void> {
  await Promise.all([...new Set(variantIds)].map(id => preloadBodyVariant(scene, id)));
}
