// Owns the volumetric tree system for one loaded world: a package trees.json manifest when
// present, otherwise runtime extraction of legacy GLB trees (city, outer region). Also keeps
// the tree shadow casters and camera distance culling in sync.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { loadDriveData } from '../drive/drive-data';
import { extractLegacyTrees, hideLegacyTrees } from '../render/legacy-trees';
import type { Lighting } from '../render/lighting';
import type { Quality } from '../render/quality-levels';
import {
  createCityTreeSystem,
  loadCityTrees,
  TREE_SPECIES,
  type CityTreeSystem,
  type TreesManifest,
} from '../render/volumetric-trees';
import type { LoadedWorld, WorldSource } from '../render/world';
import { planYardTrees, type YardTreeInput } from '../render/yard-trees';
import { takeEarlyJson } from './city-downloads';

/** Mapped trees within this half-size around the origin keep yard trees at a distance, m. */
const YARD_EXISTING_HALF_M = 5000;

/** A staged map is a local build that may be replaced: it reads its own copy of the file. */
async function readDriveData(root: string, staged: boolean): Promise<unknown> {
  const url = root + '/drive.json';
  if (!staged) return loadDriveData(url);
  const response = await fetch(url);
  return response.ok ? response.json() : null;
}

async function loadYardTrees(
  root: string,
  existing: TreesManifest['trees'],
  staged: boolean,
): Promise<TreesManifest['trees']> {
  try {
    const drive = (await readDriveData(root, staged)) as Partial<YardTreeInput> | null;
    if (!drive) return [];
    if (!drive.terrain || !Array.isArray(drive.buildings) || !Array.isArray(drive.roads)) return [];
    return planYardTrees({
      terrain: drive.terrain,
      buildings: drive.buildings,
      roads: drive.roads,
      existing,
    });
  } catch {
    return [];
  }
}

const TREE_MOVE_REFRESH_M = 2;
/** Larger sectors keep thin-instance draw calls and scene mesh count bounded at city scale. */
const TREE_SECTOR_M = 1024;
/** Tree range ring, m: sectors use nearest-bound distance and the shader cuts single trees. */
const TREE_ACTIVE_DISTANCE_M: Record<Quality, number> = {
  low: 300,
  medium: 700,
  high: 1000,
};
const TREE_OPTIONS = {
  sectorM: TREE_SECTOR_M,
  activeDistanceM: TREE_ACTIVE_DISTANCE_M,
  lazy: true,
};

function isTreesManifest(value: unknown): value is TreesManifest {
  const raw = value as Partial<TreesManifest> | null;
  return (
    raw?.format === 'bell-trees' &&
    raw.version === 1 &&
    Array.isArray(raw.species) &&
    Array.isArray(raw.trees)
  );
}

/** The trees of the boot download when it is there and usable; otherwise asks for the file. */
async function loadTreeSystem(scene: Scene, url: string): Promise<CityTreeSystem | null> {
  const early = await takeEarlyJson(url);
  if (!isTreesManifest(early)) return loadCityTrees(scene, url, TREE_OPTIONS);
  try {
    return createCityTreeSystem(scene, early, TREE_OPTIONS);
  } catch {
    return null;
  }
}

export interface ZpTreeManager {
  loadInitial(
    world: Pick<LoadedWorld, 'staticMeshes'>,
    source: WorldSource | null,
    staged?: boolean,
  ): Promise<void>;
  /** Undo only during synchronous publication, before any subsequent commit. */
  onChunk(meshes: readonly AbstractMesh[], chunkId?: string): void | (() => void);
  setQuality(quality: Quality, shadows: boolean): void;
  updateCamera(x: number, z: number): void;
  count(): number;
  mode(): 'off' | 'manifest' | 'runtime';
  dispose(): void;
}

function hideMesh(mesh: AbstractMesh): void {
  if (mesh.isEnabled()) mesh.setEnabled(false);
  if (mesh.isVisible) mesh.isVisible = false;
}

/** Compiles every volumetric tree material once before `ready`, so driving into a new species never hitches. */
async function warmTreeMaterials(system: CityTreeSystem): Promise<void> {
  const reps = new Map<number, { material: Material; mesh: Mesh }>();
  const warm = system.warmMeshes();
  for (const mesh of warm) {
    const material = mesh.material;
    if (!material || reps.has(material.uniqueId)) continue;
    reps.set(material.uniqueId, { material, mesh: mesh as Mesh });
  }
  await Promise.all(
    [...reps.values()].map(async ({ material, mesh }) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      await Promise.race([
        material.forceCompilationAsync(mesh).catch(() => undefined),
        new Promise<void>(resolve => {
          timer = setTimeout(resolve, 15_000);
        }),
      ]);
      if (timer !== null) clearTimeout(timer);
    }),
  );
  for (const mesh of warm) mesh.dispose(false, false);
}

export function createZpTreeManager(options: { scene: Scene; lighting: Lighting }): ZpTreeManager {
  const { scene, lighting } = options;
  let treeSystem: CityTreeSystem | null = null;
  let mode: 'off' | 'manifest' | 'runtime' = 'off';
  let treeCount = 0;
  let quality: Quality = 'high';
  let shadowsOn = false;
  let treeShadowMeshes: readonly AbstractMesh[] = [];
  let lastX = Number.NaN;
  let lastZ = Number.NaN;
  let disposed = false;
  const processedChunks = new Set<string>();
  const treeKeys = new Set<string>();
  const species = [...TREE_SPECIES];

  const uniqueRows = (rows: TreesManifest['trees'], added?: string[]): TreesManifest['trees'] => {
    const fresh: TreesManifest['trees'][number][] = [];
    for (const row of rows) {
      const key = `${Math.round(row[0] * 10)}:${Math.round(row[2] * 10)}`;
      if (treeKeys.has(key)) continue;
      treeKeys.add(key);
      added?.push(key);
      fresh.push(row);
    }
    return fresh;
  };

  const syncShadows = (): void => {
    const list = treeSystem?.shadowCasters() ?? [];
    if (shadowsOn && list.length > 0) {
      // Remember even a partially attached list if the lighting adapter throws.
      treeShadowMeshes = list;
      lighting.setShadows(true, list, list);
      return;
    }
    if (treeShadowMeshes.length > 0) {
      lighting.removeShadows(treeShadowMeshes);
      treeShadowMeshes = [];
    }
  };

  const manager: ZpTreeManager = {
    async loadInitial(world, source, staged = false): Promise<void> {
      if (disposed) return;
      const root = source?.cityRoot ?? '/okhtyrka';
      const manifest = await loadTreeSystem(scene, root + '/trees.json');
      if (staged && !manifest) throw Error('Не вдалося завантажити дерева нової карти.');
      if (manifest) {
        treeSystem = manifest;
        mode = 'manifest';
        const h = YARD_EXISTING_HALF_M;
        const yard = await loadYardTrees(root, manifest.rowsInBox(-h, -h, h, h), staged);
        if (yard.length > 0) manifest.addTrees(yard);
        treeCount = manifest.treeCount();
        if (!staged) hideLegacyTrees(world.staticMeshes);
        treeSystem.setQuality(quality);
        await warmTreeMaterials(treeSystem);
        return;
      }
      mode = 'runtime';
      const extraction = extractLegacyTrees(world.staticMeshes);
      for (const mesh of extraction.legacy) hideMesh(mesh);
      processedChunks.add(source?.spawnChunkId ?? 'main');
      const rows = uniqueRows(extraction.trees);
      treeSystem = createCityTreeSystem(
        scene,
        {
          format: 'bell-trees',
          version: 1,
          species,
          trees: rows,
        },
        TREE_OPTIONS,
      );
      treeCount = rows.length;
      treeSystem.setQuality(quality);
      await warmTreeMaterials(treeSystem);
    },

    onChunk(meshes, chunkId) {
      if (disposed || !treeSystem) return;
      if (mode === 'manifest') {
        hideLegacyTrees(meshes);
        return;
      }
      const key = chunkId ?? `chunk:${meshes.length}:${meshes[0]?.uniqueId ?? 0}`;
      if (processedChunks.has(key)) {
        hideLegacyTrees(meshes);
        return;
      }
      const extraction = extractLegacyTrees(meshes);
      for (const mesh of extraction.legacy) hideMesh(mesh);
      const added: string[] = [];
      const previousCount = treeCount;
      let undoRows: void | (() => void);
      let active = true;
      const undo = () => {
        if (!active || disposed) return;
        active = false;
        processedChunks.delete(key);
        for (const id of added) treeKeys.delete(id);
        treeCount = previousCount;
        if (!added.length) return;
        try {
          if (treeShadowMeshes.length) lighting.removeShadows(treeShadowMeshes);
        } finally {
          treeShadowMeshes = [];
          undoRows?.();
          syncShadows();
        }
      };
      processedChunks.add(key);
      try {
        const rows = uniqueRows(extraction.trees, added);
        if (!rows.length) return undo;
        if (treeShadowMeshes.length) {
          lighting.removeShadows(treeShadowMeshes);
          treeShadowMeshes = [];
        }
        undoRows = treeSystem.addTrees(rows);
        treeCount += rows.length;
        syncShadows();
        return undo;
      } catch (error) {
        undo();
        throw error;
      }
    },

    setQuality(q, shadows): void {
      quality = q;
      shadowsOn = shadows;
      treeSystem?.setQuality(q);
      syncShadows();
    },

    updateCamera(x, z): void {
      if (!treeSystem) return;
      if (!Number.isFinite(lastX) || Math.hypot(x - lastX, z - lastZ) >= TREE_MOVE_REFRESH_M) {
        lastX = x;
        lastZ = z;
        treeSystem.setCameraPos(x, z);
      } else {
        treeSystem.update();
      }
    },

    count(): number {
      return treeCount;
    },

    mode(): 'off' | 'manifest' | 'runtime' {
      return mode;
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (treeShadowMeshes.length > 0) lighting.removeShadows(treeShadowMeshes);
      treeShadowMeshes = [];
      treeSystem?.dispose();
      treeSystem = null;
      treeCount = 0;
    },
  };
  return manager;
}
