// Hero buildings (panel-9 pilot): tiles carry only a light LOD (`hero_lod_<id>` node, hidden
// here while the full model shows); the heavy full GLB ships lazily in heroes.json and is
// loaded on approach, shown inside the full distance with hysteresis, disposed far away.
// The pure decision below is unit-tested; the manager owns the async load and visibility.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { importWorldGlb, type LoadedWorld } from './world';

/** Distances from the building centre (m) at which the full model preloads, shows, hides, unloads. */
export interface HeroSwitchDistances {
  /** start (or keep) the lazy full-model load inside this range */
  preloadM: number;
  /** show the full model (hide the LOD) strictly inside this range */
  showFullM: number;
  /** hysteresis: a shown full model stays until this range is passed */
  hideFullM: number;
  /** dispose the full model beyond this range */
  unloadM: number;
}

export const HERO_DEFAULT_SWITCH_M: HeroSwitchDistances = {
  preloadM: 250,
  showFullM: 120,
  hideFullM: 140,
  unloadM: 400,
};

/** One heroes.json entry, with `fullUrl` already versioned by the world source. */
export interface HeroEntry {
  id: string;
  position: [number, number, number];
  yaw: number;
  fullUrl: string;
  fullBytes?: number | null;
  sha256?: string;
  triangles?: number;
  switchM: HeroSwitchDistances;
}

/** Node name of the hero LOD in tile GLBs (generator: assets.py merge, kept by tile_world). */
export function heroLodNodeName(id: string): string {
  return `hero_lod_${id}`;
}

export interface HeroState {
  id: string;
  mode: 'lod' | 'full';
  loading: boolean;
  loaded: boolean;
  distanceM: number | null;
}

export interface HeroDecision {
  /** show the full model (and hide the LOD) right now */
  full: boolean;
  /** the full model should be (or start being) loaded */
  load: boolean;
  /** the loaded full model should be disposed */
  unload: boolean;
}

/**
 * Pure switch decision for one hero: horizontal distance to its centre, whether the full
 * model is currently shown, and whether it is loaded. Unknown distance (no viewer yet)
 * never loads, shows or unloads. Showing needs `showFullM`; staying shown needs `hideFullM`.
 */
export function heroDecision(
  distanceM: number | null,
  wasFull: boolean,
  loaded: boolean,
  cfg: HeroSwitchDistances = HERO_DEFAULT_SWITCH_M,
): HeroDecision {
  if (distanceM === null || !Number.isFinite(distanceM) || distanceM < 0)
    return { full: false, load: false, unload: false };
  const unload = distanceM > cfg.unloadM;
  const full =
    loaded && !unload && (distanceM < cfg.showFullM || (wasFull && distanceM < cfg.hideFullM));
  return { full, load: !loaded && !unload && distanceM < cfg.preloadM, unload };
}

export interface HeroLodOptions {
  getWorld(): LoadedWorld | null;
  /** viewer position driving the switch (same focus the tile streamer uses) */
  getPosition(): { x: number; z: number } | undefined;
  onProblem?(message: string): void;
  /** Runs while a freshly imported full model is still hidden: classic look + shader warmup. */
  prepare?(meshes: readonly AbstractMesh[]): void | Promise<void>;
}

interface HeroRuntime {
  entry: HeroEntry;
  cfg: HeroSwitchDistances;
  mode: 'lod' | 'full';
  loading: boolean;
  loaded: boolean;
  warming: boolean;
  distanceM: number | null;
  generation: number;
  root: TransformNode | null;
  meshes: AbstractMesh[];
  importedMaterials: Material[];
  extraMaterials: Material[];
}

const TEXTURE_SLOTS = [
  'diffuseTexture',
  'ambientTexture',
  'opacityTexture',
  'emissiveTexture',
  'bumpTexture',
  'lightmapTexture',
  'specularTexture',
  'reflectionTexture',
  'refractionTexture',
  'albedoTexture',
  'metallicTexture',
  'reflectivityTexture',
] as const;

function texturesOf(material: Material): BaseTexture[] {
  const bag = material as unknown as Record<string, unknown>;
  const found: BaseTexture[] = [];
  for (const slot of TEXTURE_SLOTS) {
    const value = bag[slot];
    if (value && typeof (value as BaseTexture).dispose === 'function')
      found.push(value as BaseTexture);
  }
  return found;
}

export class HeroLodManager {
  private readonly runtimes: HeroRuntime[];
  private lodCache: {
    world: LoadedWorld;
    revision: number;
    byId: Map<string, AbstractMesh[]>;
  } | null = null;

  constructor(
    private readonly scene: Scene,
    heroes: readonly HeroEntry[],
    private readonly options: HeroLodOptions,
  ) {
    this.runtimes = heroes.map(entry => ({
      entry,
      cfg: entry.switchM,
      mode: 'lod' as const,
      loading: false,
      loaded: false,
      warming: false,
      distanceM: null,
      generation: 0,
      root: null,
      meshes: [],
      importedMaterials: [],
      extraMaterials: [],
    }));
  }

  /** Per-frame sync (cheap: a distance per hero plus visibility writes on change only). */
  update(): void {
    for (const runtime of this.runtimes) this.sync(runtime);
  }

  states(): HeroState[] {
    return this.runtimes.map(runtime => ({
      id: runtime.entry.id,
      mode: runtime.mode,
      loading: runtime.loading,
      loaded: runtime.loaded,
      distanceM: runtime.distanceM,
    }));
  }

  dispose(): void {
    for (const runtime of this.runtimes) this.disposeFull(runtime, true);
  }

  private sync(runtime: HeroRuntime): void {
    const pos = this.options.getPosition();
    const [hx, , hz] = runtime.entry.position;
    const distanceM = pos ? Math.hypot(pos.x - hx, pos.z - hz) : null;
    runtime.distanceM = distanceM;
    const decision = heroDecision(distanceM, runtime.mode === 'full', runtime.loaded, runtime.cfg);
    if (decision.unload && runtime.loaded) {
      this.disposeFull(runtime, false);
    } else if (decision.load && !runtime.loading) {
      void this.load(runtime);
    }
    runtime.mode = decision.full && runtime.loaded ? 'full' : 'lod';
    // While a fresh import warms up (root enabled, meshes invisible), leave the root alone:
    // the LOD stays up until the model is ready to appear, then this same sync flips it.
    if (runtime.root && !runtime.warming) runtime.root.setEnabled(runtime.mode === 'full');
    this.setLodVisible(runtime, runtime.mode !== 'full');
  }

  private setLodVisible(runtime: HeroRuntime, visible: boolean): void {
    for (const mesh of this.lodMeshes(runtime.entry.id)) {
      if (!mesh.isDisposed() && mesh.isVisible !== visible) mesh.isVisible = visible;
    }
  }

  /** LOD meshes of one hero in the loaded tiles, rebuilt when the world's mesh set changes. */
  private lodMeshes(id: string): AbstractMesh[] {
    const world = this.options.getWorld();
    if (!world) return [];
    const cache = this.lodCache;
    if (!cache || cache.world !== world || cache.revision !== world.meshRevision) {
      const byId = new Map<string, AbstractMesh[]>();
      for (const meshes of world.chunkMeshes.values()) {
        for (const mesh of meshes) {
          if (!mesh.name.startsWith('hero_lod_')) continue;
          const heroId = mesh.name.slice('hero_lod_'.length);
          const list = byId.get(heroId);
          if (list) list.push(mesh);
          else byId.set(heroId, [mesh]);
        }
      }
      const fresh = { world, revision: world.meshRevision, byId };
      this.lodCache = fresh;
      return fresh.byId.get(id) ?? [];
    }
    return cache.byId.get(id) ?? [];
  }

  private async load(runtime: HeroRuntime): Promise<void> {
    const { entry } = runtime;
    const generation = ++runtime.generation;
    runtime.loading = true;
    const materialsBefore = new Set(this.scene.materials);
    try {
      const imported = await importWorldGlb(this.scene, entry.fullUrl, entry.fullBytes ?? null);
      if (generation !== runtime.generation) {
        this.disposeImported(imported.meshes, imported.materials);
        return;
      }
      const root = new TransformNode(`hero/${entry.id}`, this.scene);
      // Same placement assets.py bakes into tiles: world = R_yaw(local) + position, and
      // Babylon's RotationY(yaw) is exactly that matrix for the loader's (x, y, z) vertices.
      root.position.set(entry.position[0], entry.position[1], entry.position[2]);
      root.rotation.y = entry.yaw;
      for (const node of imported.roots) node.parent = root;
      runtime.root = root;
      runtime.meshes = imported.meshes;
      runtime.importedMaterials = imported.materials;
      // Warm up hidden (root on, meshes invisible) so the first visible frame does not
      // pay the shader compile; representativesOf skips disabled meshes entirely.
      root.setEnabled(true);
      for (const mesh of imported.meshes) mesh.isVisible = false;
      runtime.warming = true;
      if (this.options.prepare) await this.options.prepare(imported.meshes);
      if (generation !== runtime.generation) {
        this.disposeFull(runtime, false);
        return;
      }
      runtime.extraMaterials = this.scene.materials.filter(m => !materialsBefore.has(m));
      runtime.warming = false;
      for (const mesh of imported.meshes) mesh.isVisible = true;
      runtime.loaded = true;
      runtime.loading = false;
      this.sync(runtime);
    } catch (error) {
      runtime.loading = false;
      runtime.warming = false;
      if (generation === runtime.generation && runtime.root) this.disposeFull(runtime, false);
      this.options.onProblem?.(
        `Герой «${entry.id}»: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private disposeFull(runtime: HeroRuntime, final: boolean): void {
    runtime.generation++;
    const meshes = runtime.meshes;
    const candidates = new Set<Material>([...runtime.importedMaterials, ...runtime.extraMaterials]);
    for (const mesh of meshes) if (mesh.material) candidates.add(mesh.material);
    runtime.root?.dispose();
    runtime.root = null;
    runtime.meshes = [];
    runtime.importedMaterials = [];
    runtime.extraMaterials = [];
    runtime.loaded = false;
    runtime.loading = false;
    runtime.warming = false;
    runtime.mode = 'lod';
    this.disposeImported(meshes, [...candidates]);
    if (final) this.setLodVisible(runtime, true);
  }

  /** Disposes meshes and the materials/textures no live mesh still uses. */
  private disposeImported(meshes: readonly AbstractMesh[], candidates: readonly Material[]): void {
    for (const mesh of meshes) if (!mesh.isDisposed()) mesh.dispose(false, false);
    const inUse = new Set<Material>();
    for (const mesh of this.scene.meshes) if (mesh.material) inUse.add(mesh.material);
    const orphans = candidates.filter(m => !inUse.has(m) && this.scene.materials.includes(m));
    if (!orphans.length) return;
    const textures: BaseTexture[] = [];
    for (const material of orphans) {
      textures.push(...texturesOf(material));
      material.dispose(false, false);
    }
    const stillUsed = new Set<BaseTexture>();
    for (const material of this.scene.materials)
      for (const texture of texturesOf(material)) stillUsed.add(texture);
    const disposed = new Set<BaseTexture>();
    for (const texture of textures) {
      if (stillUsed.has(texture) || disposed.has(texture)) continue;
      disposed.add(texture);
      texture.dispose();
    }
  }
}
