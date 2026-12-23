import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { HeroEntry } from './hero-lod';
import type { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../app/world-json';
import { HttpError } from '../app/world-cache';
import { stageTile, type CityTileOptions } from './world-tile';
export type { CityTileOptions, CityTileContext } from './world-tile';
import { importChunk } from './world-import';
import { createWorldMaterials } from './world-materials';
import { type RevisionHost, stageCityRevision } from './world-revision';
import type { PreparedTileSurfaces } from './tile-surfaces';
import { runBudgeted, type TileBudget } from './tile-budget';
import type { TileDecoder } from './tile-client';
import './babylon-side-effects';

/** Detail level of a loaded tile: the full GLB or its lighter far-distance twin. */
export type TileVariant = 'near' | 'far';

/** One more file of the visual world (vegetation regions), loaded after the first GLB. */
export interface WorldChunk {
  id: string;
  glbUrl: string;
  /** size of the GLB after decoding, for real percentages */
  glbBytes?: number | null;
  bctBytes?: number;
  farBctBytes?: number;
  /** x, z of the middle of the chunk: the nearest chunk to the player loads first */
  centre: readonly [number, number];
  /** optional lighter GLB used by radius streaming beyond `nearRadius`; absent → `glbUrl` */
  farUrl?: string;
  /** decoded size of `farUrl` */
  farBytes?: number | null;
  /** world-space rectangle `[minX, minZ, maxX, maxZ]`, when the manifest publishes it */
  bounds?: readonly [number, number, number, number];
}

export interface WorldSource {
  /** Immutable package root for the city and its sidecars (local preview or public). */
  cityRoot?: string;
  /** the first file: building, yard, zones, doors. The world is shown and playable once it is in. */
  glbUrl: string;
  /** the rest of the visual world, in the exporter's order; empty for worlds without chunks */
  chunks?: WorldChunk[];
  /**
   * Manifest id of the first tile when the first GLB is itself a chunk (Okhtyrka): it is
   * registered in `chunkMeshes` so radius streaming can unload and reload it like any other.
   */
  spawnChunkId?: string;
  json: WorldJson;
  /** size of the GLB after decoding, when the manifest has it; for real percentages */
  glbBytes?: number | null;
  bctBytes?: number;
  /** first 16 hex chars of sha256(world.json bytes), null if unavailable */
  hash: string | null;
  /** lazy full hero models (heroes.json in the package); absent for packages without heroes */
  heroes?: HeroEntry[];
}

export interface LoadedWorld {
  json: WorldJson;
  hash: string | null;
  /** static meshes, frozen */
  staticMeshes: AbstractMesh[];
  /** Meshes distance culling owns; batching may replace them with merged meshes. */
  outdoorMeshes: AbstractMesh[];
  /** Bumped whenever `outdoorMeshes` is replaced, so consumers can invalidate their caches. */
  outdoorRevision: number;
  /**
   * `change` needs the world's materials unfrozen (shadow lists, lighting) unless `keepFrozen`
   * is set: then materials already frozen stay so, for a change that only touches new meshes.
   */
  reconfigure(change: () => void, options?: { keepFrozen?: boolean }): void;
  /** Bumped whenever tiles added or removed meshes. */
  meshRevision: number;
  /** ids of the chunks that are not loaded yet (shrinks as tiles arrive) */
  pendingChunks: string[];
  /** meshes of each loaded tile, as they exist now (after outdoor batching) */
  chunkMeshes: Map<string, AbstractMesh[]>;
  /** detail level of each loaded tile */
  chunkVariants: Map<string, TileVariant>;
  /**
   * Records the meshes a tile owns after batching replaced some of them (merged outdoor batches).
   * Radius streaming unloads exactly these meshes.
   */
  registerChunkMeshes(id: string, meshes: AbstractMesh[], budget?: TileBudget): void;
  /**
   * Loads one tile (full or far variant) and registers its meshes. A tile that is already loaded
   * is a no-op; a failed import is reported through `onProblem` and left for the streaming loop.
   */
  loadChunk(id: string, variant?: TileVariant): Promise<LoadedChunk | null>;
  /** Keep the resident tile until preparation finishes. CityStreamer owns retry timing. */
  loadCityChunk?(
    id: string,
    variant: TileVariant,
    options: CityTileOptions,
  ): Promise<boolean | 'superseded'>;
  /**
   * Disposes one tile's meshes, forgets it in every index and bumps the revisions so visibility
   * and distance culling drop their caches. Unused materials/textures are released only when no
   * live mesh still needs them. Shadow casters are removed by the caller (`lighting.removeShadows`).
   */
  unloadChunk(id: string): boolean;
  /**
   * City editor (/build) only: re-imports, one at a time and hidden, the resident tiles of `replace`
   * from `next` at their current detail level. The old tiles stay drawn and indexed; nothing of the
   * world changes until the returned revision is committed. Rejects (with everything staged
   * disposed) on abort, on any failed import, or when another revision was committed meanwhile.
   */
  stageCityRevision?(
    next: WorldSource,
    replace: ReadonlySet<string>,
    signal: AbortSignal,
  ): Promise<CityRevision>;
}

/**
 * A staged city revision. `commit` synchronously swaps the staged tiles in (old ones disposed,
 * off shadow casters and light lists), makes `next` the source of `json`, `hash` and every later
 * tile load, and shows the staged meshes; the caller then applies the look, shadows, surfaces and
 * `registerChunkMeshes` to `changed`. A stale revision (aborted, superseded, or a staged tile no
 * longer resident at the same detail) is discarded and `commit` throws. `discard` is idempotent.
 */
export interface CityRevision {
  readonly changed: readonly LoadedChunk[];
  commit(): void;
  discard(): void;
}

export interface LoadedChunk {
  id: string;
  meshes: AbstractMesh[];
  outdoor: AbstractMesh[];
}

export interface ImportedChunk {
  preparedSurfaces?: PreparedTileSurfaces;
  /** Staged static GLBs only. Run once while hidden, before classification. */
  finalizeAtlas?: () => void;
  meshes: AbstractMesh[];
  materials: Material[];
  /** top-level nodes of the import (parentless meshes/transforms), for re-parenting a hero root */
  roots: TransformNode[];
}

/** A tile that fails this many separate load calls is reported and given up on. */
const LOAD_ATTEMPTS = 2;

/** HTTP status carried by a failed import (our `HttpError`, or Babylon's `LoadFileError`), if any. */
export function httpStatusOf(error: unknown): number | null {
  if (error instanceof HttpError) return error.status;
  const bag = error as { status?: unknown; request?: { status?: unknown } } | null;
  const status = bag?.request?.status ?? bag?.status;
  if (typeof status === 'number' && status >= 100) return status;
  const text = error instanceof Error ? error.message : '';
  const match = /status: (\d{3})/.exec(text);
  return match ? Number(match[1]) : null;
}

/** Replaceable asset import; tests inject a fake instead of parsing a real GLB. */
export interface LoadWorldDeps {
  importMeshes?: typeof ImportMeshAsync;
  /** off-main-thread GLB decoder; defaults to the worker one in a browser, none elsewhere */
  decodeTile?: TileDecoder | null;
  /** Optional static Okhtyrka path, skipped for heroes and actors. */
  binaryTiles?: boolean;
  /** Request binary packets when the worker loads static city tiles by URL. */
  workerBinaryTiles?: boolean;
}

/**
 * Imports one GLB into the scene with the tile pipeline (off-thread meshopt decode, shared
 * atlases) and returns its meshes/materials plus the top-level roots. Used for lazy hero
 * full models (render/hero-lod.ts), which are re-parented under a placed root node.
 */
export async function importWorldGlb(
  scene: Scene,
  url: string,
  bytes: number | null | undefined,
  deps: LoadWorldDeps = {},
): Promise<ImportedChunk> {
  return importChunk(scene, url, bytes, () => {}, deps);
}

/** Takes meshes off every light's shadow generators (their render lists keep disposed meshes alive). */
function removeShadowCasters(scene: Scene, meshes: readonly AbstractMesh[]): void {
  for (const light of scene.lights) {
    const generators = light.getShadowGenerators?.();
    if (!generators) continue;
    for (const generator of generators.values()) {
      const caster = generator as { removeShadowCaster?: (mesh: AbstractMesh) => unknown };
      for (const mesh of meshes) caster.removeShadowCaster?.(mesh);
    }
  }
}

/** Loads the first GLB, validates it against world.json and freezes everything that never moves. */
export async function loadWorld(
  scene: Scene,
  source: WorldSource,
  onProgress: (fraction: number) => void,
  onProblem: (message: string) => void,
  deps: LoadWorldDeps = {},
): Promise<LoadedWorld> {
  /** bumped by every committed city revision, so an older staged one is recognised as stale */
  let revisionEpoch = 0;
  const first = await importChunk(
    scene,
    source.glbUrl,
    source.glbBytes,
    onProgress,
    deps,
    source.bctBytes,
  );
  const chunkRoots = new Map<string, TransformNode[]>();
  const chunkMaterials = new Map<string, Set<Material>>();
  const { adopt, reconfigure, forgetMaterials } = createWorldMaterials(scene);
  const world: LoadedWorld = {
    json: source.json,
    hash: source.hash,
    staticMeshes: [],
    outdoorMeshes: [],
    outdoorRevision: 0,
    reconfigure,
    meshRevision: 0,
    pendingChunks: (source.chunks ?? [])
      .filter(chunk => chunk.id !== source.spawnChunkId)
      .map(chunk => chunk.id),
    chunkMeshes: new Map(),
    chunkVariants: new Map(),
    registerChunkMeshes: () => undefined,
    loadChunk: () => Promise.resolve(null),
    unloadChunk: () => false,
  };

  const freezeOne = (mesh: AbstractMesh): void => {
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
  };
  const freezeMesh = (meshes: readonly AbstractMesh[]): void => meshes.forEach(freezeOne);

  /**
   * Sorts a chunk's meshes into the world's maps and freezes them. Returns the static and the
   * outdoor meshes so the caller can apply the look and batching to this tile only.
   */
  const classify = (
    imported: ImportedChunk,
  ): { staticMeshes: AbstractMesh[]; outdoor: AbstractMesh[] } => {
    const staticMeshes = [...imported.meshes];
    // Hero LOD nodes are owned by the hero switch (render/hero-lod.ts): excluded here so
    // neither distance culling nor outdoor batching can re-show or merge them away.
    const outdoor = staticMeshes.filter(mesh => !mesh.name.startsWith('hero_lod_'));
    return { staticMeshes, outdoor };
  };

  const integrate = (
    imported: ImportedChunk,
    chunkId: string,
    firstChunk: boolean,
    prefrozen = false,
    sorted = classify(imported),
    candidates?: Set<Material>,
    undo?: Array<() => void>,
  ): { staticMeshes: AbstractMesh[]; outdoor: AbstractMesh[] } => {
    const { staticMeshes, outdoor } = sorted;
    if (!prefrozen) freezeMesh(staticMeshes);
    const staticLength = world.staticMeshes.length;
    const outdoorLength = world.outdoorMeshes.length;
    undo?.push(() => {
      world.staticMeshes.length = staticLength;
      world.outdoorMeshes.length = outdoorLength;
      chunkRoots.delete(chunkId);
      chunkMaterials.delete(chunkId);
    });
    world.staticMeshes.push(...staticMeshes);
    world.outdoorMeshes.push(...outdoor);
    if (!firstChunk) {
      world.outdoorRevision++;
      world.meshRevision++;
    }
    if (chunkId) {
      chunkRoots.set(chunkId, imported.roots);
      chunkMaterials.set(chunkId, candidates ?? new Set(imported.materials));
    } else for (const material of imported.materials) adopt(material);
    return { staticMeshes, outdoor };
  };

  const firstStatic = integrate(first, source.spawnChunkId ?? '', true);
  if (source.spawnChunkId) {
    world.chunkMeshes.set(source.spawnChunkId, firstStatic.staticMeshes);
    world.chunkVariants.set(source.spawnChunkId, 'near');
  }

  const chunkInfo = new Map((source.chunks ?? []).map(c => [c.id, c]));

  world.registerChunkMeshes = (id, meshes, budget) => {
    const candidates = chunkMaterials.get(id) ?? new Set<Material>();
    // Batching may have disposed the original meshes after classic conversion.
    for (const mesh of world.chunkMeshes.get(id) ?? []) {
      if (mesh.material) candidates.add(mesh.material);
    }
    const finals = new Set<Material>();
    for (const mesh of meshes) {
      if (mesh.material) finals.add(mesh.material);
    }
    for (const material of finals) {
      candidates.add(material);
      adopt(material, budget);
    }
    if (meshes.length) {
      chunkMaterials.set(id, finals);
      world.chunkMeshes.set(id, [...meshes]);
    } else {
      chunkMaterials.delete(id);
      world.chunkMeshes.delete(id);
    }
    forgetMaterials(candidates);
  };

  /** consecutive failed load calls per tile, and tiles that will not be requested again */
  const failures = new Map<string, number>();
  const gaveUp = new Set<string>();

  const importTile = (info: WorldChunk, useFar: boolean, budget?: TileBudget) => {
    const url = useFar ? info.farUrl! : info.glbUrl;
    const bytes = useFar ? info.farBytes : info.glbBytes;
    const load = () =>
      importChunk(
        scene,
        url,
        bytes,
        () => {},
        deps,
        useFar ? info.farBctBytes : info.bctBytes,
        budget ? 'staged' : 'eager',
      );
    return budget ? budget.trackImport(load) : load();
  };
  world.loadChunk = async (id, variant = 'near') => {
    const info = chunkInfo.get(id);
    const useFar = variant === 'far' && info?.farUrl !== undefined;
    // A loaded tile is only reloaded to change its detail level; that import runs beside the old
    // meshes, which are dropped in the same task the new ones arrive (never a frame with neither).
    if (world.chunkMeshes.has(id) && world.chunkVariants.get(id) === (useFar ? 'far' : 'near'))
      return null;
    if (!info) return null;
    if (gaveUp.has(id)) return null;
    let imported: ImportedChunk | null = null;
    try {
      imported = await importTile(info, useFar);
      failures.delete(id);
    } catch (error) {
      // A missing file (4xx) never appears by asking again; anything else gets LOAD_ATTEMPTS calls,
      // spaced by the caller (streamer tick or background loop), never by a sleep in here.
      const status = httpStatusOf(error);
      const count = (failures.get(id) ?? 0) + 1;
      failures.set(id, count);
      if ((status !== null && status >= 400 && status < 500) || count >= LOAD_ATTEMPTS) {
        gaveUp.add(id);
        onProblem(
          `Частина світу «${id}»: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (imported || gaveUp.has(id))
      world.pendingChunks = world.pendingChunks.filter(pending => pending !== id);
    if (!imported) return null;
    // Freezing hundreds of meshes in one go is a visible stall: spread it over frames first.
    await runBudgeted(imported.meshes, freezeOne);
    // The replacement is in the scene: the old variant goes now, before any frame can render both.
    if (world.chunkMeshes.has(id)) dropTile(id, false);
    const added = integrate(imported, id, false, true);
    world.chunkMeshes.set(id, added.staticMeshes);
    world.chunkVariants.set(id, useFar ? 'far' : 'near');
    return { id, meshes: added.staticMeshes, outdoor: added.outdoor };
  };

  /** Detach only this tile. Keep its resources alive until the installer returns. */
  const detachTile = (id: string, meshes: AbstractMesh[], undo?: Array<() => void>) => {
    const removed = new Set(meshes);
    const roots = chunkRoots.get(id);
    const owned = chunkMaterials.get(id);
    const { staticMeshes, outdoorMeshes } = world;
    undo?.push(() => {
      world.staticMeshes = staticMeshes;
      world.outdoorMeshes = outdoorMeshes;
      if (roots) chunkRoots.set(id, roots);
      if (owned) chunkMaterials.set(id, owned);
    });
    world.staticMeshes = world.staticMeshes.filter(mesh => !removed.has(mesh));
    world.outdoorMeshes = world.outdoorMeshes.filter(mesh => !removed.has(mesh));
    chunkRoots.delete(id);
    chunkMaterials.delete(id);
    world.chunkMeshes.delete(id);
    world.chunkVariants.delete(id);
    world.outdoorRevision++;
    world.meshRevision++;
    return () => {
      // Light exclusion lists hold mesh references; a disposed tile must not stay reachable.
      for (const light of scene.lights) {
        const excluded = (light as unknown as { excludedMeshes?: AbstractMesh[] }).excludedMeshes;
        if (!excluded?.length) continue;
        const kept = excluded.filter(mesh => !removed.has(mesh));
        if (kept.length !== excluded.length) excluded.splice(0, excluded.length, ...kept);
      }
      const candidates = new Set<Material>(owned ?? []);
      for (const mesh of meshes) if (mesh.material) candidates.add(mesh.material);
      for (const mesh of meshes) if (!mesh.isDisposed()) mesh.dispose(false, false);
      for (const root of roots ?? []) if (!root.isDisposed()) root.dispose(false, false);
      forgetMaterials(candidates);
    };
  };

  const dropTile = (id: string, forget: boolean): boolean => {
    const meshes = world.chunkMeshes.get(id);
    if (!meshes) return false;
    const release = detachTile(id, meshes);
    if (forget && !world.pendingChunks.includes(id)) world.pendingChunks.push(id);
    if (!forget) removeShadowCasters(scene, meshes);
    release();
    return true;
  };
  world.unloadChunk = id => dropTile(id, true);

  world.loadCityChunk = async (id, variant, options) => {
    const info = chunkInfo.get(id);
    if (!info) return false;
    const useFar = variant === 'far' && info.farUrl !== undefined;
    const target = useFar ? 'far' : 'near';
    const old = world.chunkMeshes.get(id);
    const resident = world.chunkVariants.get(id);
    const epoch = revisionEpoch;
    const stillCurrent = () =>
      !scene.isDisposed &&
      !options.signal?.aborted &&
      epoch === revisionEpoch &&
      world.chunkMeshes.get(id) === old &&
      world.chunkVariants.get(id) === resident &&
      !old?.some(mesh => mesh.isDisposed()) &&
      options.isCurrent();
    if (!stillCurrent()) return 'superseded';
    if (old && resident === target) return true;
    let staged: ReturnType<typeof stageTile> | undefined;
    let committed = false;
    try {
      const imported = await importTile(info, useFar, options.budget);
      staged = options.budget.charge(imported, chunk => stageTile(id, chunk, options.budget));
      const finalizeAtlas = imported.finalizeAtlas;
      if (finalizeAtlas) {
        delete imported.finalizeAtlas;
        if (!stillCurrent()) return 'superseded';
        const frame = options.budget.checkpoint(true);
        if (frame) await frame;
        if (!stillCurrent()) return 'superseded';
        options.budget.charge(imported, finalizeAtlas);
      }
      const wait = stillCurrent() && options.budget.checkpoint();
      if (wait) await wait;
      if (!stillCurrent()) return 'superseded';
      const sorted = options.budget.charge(imported, classify);
      staged.tile.staticMeshes = sorted.staticMeshes;
      staged.tile.outdoorMeshes = sorted.outdoor;
      const publish = await staged.prepare(freezeOne, options, stillCurrent);
      if (!publish || !stillCurrent()) return 'superseded';
      if (
        !staged.tile.staticMeshes.length ||
        staged.tile.staticMeshes.some(mesh => mesh.isDisposed())
      )
        return false;
      options.budget.charge(
        staged,
        staged => {
          const { staticMeshes, outdoorMeshes } = staged.tile;
          const { pendingChunks, outdoorRevision, meshRevision } = world;
          const undo: Array<() => void> = [];
          const visibility = old?.map(mesh => mesh.isVisible);
          let release: ReturnType<typeof detachTile> | undefined;
          try {
            if (old) {
              release = detachTile(id, old, undo);
              for (const mesh of old) mesh.isVisible = false;
            }
            integrate(
              imported,
              id,
              false,
              true,
              { staticMeshes, outdoor: outdoorMeshes },
              staged.candidates,
              undo,
            );
            world.registerChunkMeshes(id, staticMeshes, options.budget);
            world.chunkVariants.set(id, target);
            world.pendingChunks = world.pendingChunks.filter(pending => pending !== id);
            staged.reveal();
            publish();
            if (old) {
              if (options.removeOld) options.removeOld(old);
              else removeShadowCasters(scene, old);
            }
          } catch (error) {
            const replacement = world.chunkMeshes.get(id) ?? staticMeshes;
            for (const mesh of staticMeshes) mesh.isVisible = false;
            for (const restore of undo.reverse()) restore();
            world.pendingChunks = pendingChunks;
            world.outdoorRevision = outdoorRevision;
            world.meshRevision = meshRevision;
            if (old && resident) {
              world.chunkMeshes.set(id, old);
              world.chunkVariants.set(id, resident);
              old.forEach((mesh, i) => (mesh.isVisible = visibility![i]!));
            } else {
              world.chunkMeshes.delete(id);
              world.chunkVariants.delete(id);
            }
            try {
              options.rollback?.(old, replacement);
            } catch (recovery) {
              onProblem(`Відновлення частини світу «${id}»: ${String(recovery)}`);
            }
            throw error;
          }
          committed = true;
          release?.();
        },
        'publication',
      );
      return true;
    } catch (error) {
      if (committed) {
        onProblem(`Звільнення частини світу «${id}»: ${String(error)}`);
        return true;
      }
      return stillCurrent() ? false : 'superseded';
    } finally {
      if (staged && !committed && !scene.isDisposed) {
        staged.discard();
        forgetMaterials(staged.candidates);
      }
    }
  };

  const revisionHost: RevisionHost = {
    variants: world.chunkVariants,
    epoch: () => revisionEpoch,
    importTile,
    classify,
    freeze: async meshes => {
      await runBudgeted(meshes, freezeOne);
    },
    release: imported => {
      const candidates = new Set(imported.materials);
      for (const mesh of imported.meshes) if (mesh.material) candidates.add(mesh.material);
      for (const node of [...imported.meshes, ...imported.roots])
        if (!node.isDisposed()) node.dispose(false, false);
      forgetMaterials(candidates);
    },
    apply: (next, staged) => {
      // Old variants leave first (their materials are released only if no staged mesh shares them).
      for (const tile of staged) dropTile(tile.id, false);
      for (const tile of staged) {
        const sorted = { staticMeshes: tile.chunk.meshes, outdoor: tile.chunk.outdoor };
        integrate(tile.imported, tile.id, false, true, sorted);
        world.chunkMeshes.set(tile.id, tile.chunk.meshes);
        world.chunkVariants.set(tile.id, tile.variant);
      }
      revisionEpoch++;
      world.json = next.json;
      world.hash = next.hash;
      chunkInfo.clear();
      for (const chunk of next.chunks ?? []) chunkInfo.set(chunk.id, chunk);
      // New files deserve a fresh chance: tiles given up on under the old package are pending again.
      for (const id of gaveUp) {
        if (!world.chunkMeshes.has(id) && !world.pendingChunks.includes(id))
          world.pendingChunks.push(id);
      }
      gaveUp.clear();
      failures.clear();
    },
  };
  world.stageCityRevision = (next, replace, signal) =>
    stageCityRevision(revisionHost, next, replace, signal);
  return world;
}
