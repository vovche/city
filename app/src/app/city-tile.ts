import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { ParkedCars } from '../drive/parked-cars';
import { isBakedParkedMesh, type ParkedMask } from '../drive/parked-mask';
import type { SurfaceIndex } from '../drive/surface-index';
import { waterTrianglesFromMeshes, type WaterField } from '../drive/water-field';
import { applyClassicLook } from '../render/classic-look';
import { isLegacyTreeMesh } from '../render/legacy-trees';
import type { Lighting } from '../render/lighting';
import { mergeOutdoorBatchesIncremental } from '../render/outdoor-batches';
import { usesHighQuality, type Quality } from '../render/quality-levels';
import { runBudgeted, TileBudget } from '../render/tile-budget';
import { warmupMaterialsIncremental } from '../render/warmup';
import type { LoadedWorld } from '../render/world';
import { disposeBakedCar, takeBakedCars } from './baked-cars';
import type { CityStreamerOptions } from './city-streamer';
import { stageCitySurfaces } from './city-surfaces';
import { forgetTile, rememberTile } from './tile-registry';

const MAX_READINESS_ATTEMPTS = 60;

interface CityServices {
  scene: Scene;
  loaded: LoadedWorld;
  surfaceIndex: SurfaceIndex;
  warmupBudgetMs(): number;
  quality(): Quality;
  lighting: Pick<Lighting, 'removeShadows' | 'setShadows'>;
  shadowCasters(meshes: readonly AbstractMesh[]): readonly AbstractMesh[];
  treesActive(): boolean;
  onChunkMeshes(meshes: AbstractMesh[], id: string): void | (() => void);
  drive(): {
    waterField: WaterField | null;
    parkedCars: Pick<ParkedCars, 'applyTile' | 'refreshBounds'> | null;
    parkedMask: Pick<ParkedMask, 'applyTile'> | null;
  };
}

export function createCityHeroPrepare(
  scene: Scene,
  loaded: LoadedWorld,
  warmupBudgetMs: () => number,
) {
  return async (meshes: readonly AbstractMesh[]) => {
    // Heroes have no tile registration step to adopt their final materials after conversion.
    loaded.reconfigure(() => applyClassicLook(scene, loaded, { meshes: [...meshes] }), {
      keepFrozen: true,
    });
    await warmupMaterialsIncremental(scene, meshes, warmupBudgetMs());
  };
}

export function createCityTileLoader(services: CityServices): CityStreamerOptions['load'] {
  const { scene, loaded, lighting, surfaceIndex, warmupBudgetMs } = services;
  return (id, variant, isCurrent) => {
    const preset = services.quality();
    let surfaces: Awaited<ReturnType<typeof stageCitySurfaces>> | undefined;
    const current = () =>
      services.quality() === preset &&
      isCurrent() &&
      (!surfaces || services.drive().waterField === surfaces.field);
    let drive: ReturnType<CityServices['drive']> | undefined;
    let removingOld = false;
    let undoChunk: void | (() => void);
    return loaded.loadCityChunk!(id, variant, {
      budget: new TileBudget(scene, warmupBudgetMs),
      isCurrent: current,
      removeOld(meshes) {
        removingOld = true;
        lighting.removeShadows(meshes);
      },
      rollback(old, replacement) {
        // World can fail before publish. Only repair services touched by this handoff.
        if (!drive) return;
        if (old) forgetTile(old);
        const { waterField, parkedCars, parkedMask } = drive;
        const errors: unknown[] = [];
        function repair<T>(action: () => T): T | undefined {
          try {
            return action();
          } catch (error) {
            errors.push(error);
          }
        }
        if (undoChunk) repair(undoChunk);
        repair(() => lighting.removeShadows(replacement));
        const rejected = repair(() => surfaceIndex.removeTile(id));
        const restoreGround = surfaces?.ground.restore;
        const restored = restoreGround
          ? repair(restoreGround)
          : old && repair(() => surfaceIndex.addTile(id, old));
        repair(() => {
          if (surfaces?.water?.restore) surfaces.water.restore();
          else if (old) waterField?.addTile(id, waterTrianglesFromMeshes(old));
          else waterField?.removeTile(id);
        });
        if (rejected) repair(() => parkedCars?.refreshBounds(rejected));
        if (restored) repair(() => parkedCars?.refreshBounds(restored));
        repair(() => parkedMask?.applyTile(id));
        if (removingOld && old && usesHighQuality(preset))
          repair(() => lighting.setShadows(true, old, services.shadowCasters(old)));
        if (errors.length) throw new AggregateError(errors, errors.map(String).join(', '));
      },
      async prepare({ tile, intended, budget, remember, preparedSurfaces }) {
        // Classic conversion needs the complete material sharing group, including skinned users.
        // Never yield with source visibility restored.
        await runBudgeted(
          [tile.staticMeshes],
          meshes => {
            for (const mesh of meshes) mesh.isVisible = intended.get(mesh) === true;
            try {
              applyClassicLook(scene, loaded, { meshes });
              const trees = services.treesActive();
              for (const mesh of meshes) {
                intended.set(mesh, mesh.isVisible && !(trees && isLegacyTreeMesh(mesh)));
                if (mesh.material) remember(mesh.material);
              }
            } finally {
              for (const mesh of meshes) mesh.isVisible = false;
            }
          },
          budget,
        );
        await runBudgeted(takeBakedCars(tile, intended), disposeBakedCar, budget);
        await mergeOutdoorBatchesIncremental(scene, tile, budget, intended);
        const meshes = tile.staticMeshes;
        const drawable: AbstractMesh[] = [];
        await runBudgeted(
          meshes,
          mesh => {
            mesh.receiveShadows = usesHighQuality(preset);
            if (mesh.material) remember(mesh.material);
            if (isBakedParkedMesh(mesh)) {
              mesh.setEnabled(false);
              intended.set(mesh, false);
            }
            if (
              intended.get(mesh) &&
              mesh.isEnabled() &&
              mesh.visibility > 0 &&
              mesh.getTotalVertices() > 0
            )
              drawable.push(mesh);
          },
          budget,
        );
        await warmupMaterialsIncremental(scene, drawable, budget);
        // Compilation attempts may time out or fail. Poll the actual draw permutations across
        // rendered frames, including survivors sharing a representative, before changing owners.
        let pending = drawable;
        for (let attempt = 0; pending.length; attempt++) {
          if (!current()) throw Error('Superseded city tile');
          if (attempt >= MAX_READINESS_ATTEMPTS)
            throw Error('City tile materials did not become ready');
          if (attempt) await budget.checkpoint(true);
          const retry: AbstractMesh[] = [];
          await runBudgeted(
            pending,
            mesh => {
              if (!mesh.isReady(true)) retry.push(mesh);
            },
            budget,
          );
          pending = retry;
        }
        const staged = await stageCitySurfaces(
          id,
          meshes,
          preparedSurfaces,
          surfaceIndex,
          () => services.drive().waterField,
          budget,
        );
        surfaces = staged;
        return () => {
          const owned = loaded.chunkMeshes.get(id)!;
          const active = services.drive();
          if (active.waterField !== staged.field)
            throw Error('City water field changed during publication');
          drive = active;
          const { parkedCars, parkedMask } = drive;
          const previous = surfaceIndex.removeTile(id);
          const next = staged.ground.install();
          staged.water?.install();
          parkedCars?.applyTile(owned);
          if (previous) parkedCars?.refreshBounds(previous);
          if (next) parkedCars?.refreshBounds(next);
          if (usesHighQuality(preset))
            lighting.setShadows(true, owned, services.shadowCasters(owned));
          undoChunk = services.onChunkMeshes(owned, id);
          parkedMask?.applyTile(id);
          rememberTile(owned, { ground: surfaceIndex, water: staged.field, mask: parkedMask });
        };
      },
    });
  };
}
