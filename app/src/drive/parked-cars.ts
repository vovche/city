// Renders every drive.json parked car as thin instances: licensed GLB models within
// PARKED_NEAR_RADIUS_M (one draw call per model), cheap 194-triangle proxies out to
// PARKED_FAR_RADIUS_M (one draw call per body kind). Buffers are rebuilt only after the camera
// moved PARKED_UPDATE_STEP_M. Baked generator boxes in the tiles are hidden through parked-mask.ts.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CarModelSpec } from '../traffic/car-catalog';
import type { CarLibrary } from '../traffic/car-library';
import { hideBakedParkedCars } from './parked-mask';
import { createFarParkedLod } from './parked-far';
import {
  PARKED_FAR_RADIUS_M,
  PARKED_NEAR_RADIUS_M,
  PARKED_UPDATE_STEP_M,
  placeParkedCars,
  parkedInRange,
  refitParkedPlacement,
  writeParkedMatrix,
  type ParkedPlacement,
} from './parked-placement';
import type { SurfaceBounds, SurfaceHeightSource } from './surface-index';

export interface ParkedCarsOptions {
  /** Terrain height at (x, z), m. */
  baseHeight(x: number, z: number): number;
  /** Rendered ground/road/track surface index; null falls back to the DEM lift. */
  surface?: SurfaceHeightSource | null;
  onProblem?: (message: string) => void;
}

export interface ParkedCars {
  /** Rebuilds the instance matrices when the camera moved far enough. */
  update(camera: { x: number; z: number }): void;
  /** Hides the baked generator parked boxes of a freshly loaded tile. */
  applyTile(meshes: readonly AbstractMesh[]): number;
  /** Re-fits parked rows near a ground-surface tile that was loaded or unloaded. */
  refreshBounds(bounds: SurfaceBounds | null): void;
  /** Model chosen for a package parked row (for boarding the same car). */
  modelOf(index: number): CarModelSpec | null;
  /** Hides a parked car taken by the player until the tile/session ends. */
  markTaken(index: number): void;
  /** Valid parked rows rendered by the layer. */
  count(): number;
  /** Near full-model + far proxy instances currently inside the cull radius. */
  visibleCount(): number;
  dispose(): void;
}

interface ModelBucket {
  spec: CarModelSpec;
  mesh: Mesh;
  placements: ParkedPlacement[];
  matrices: Float32Array;
  visible: number;
}

export function createParkedCars(
  scene: Scene,
  surface: { cars?: unknown },
  library: CarLibrary,
  options: ParkedCarsOptions,
): ParkedCars {
  const surfaceAt = options.surface
    ? (x: number, z: number) => options.surface!.heightAt(x, z)
    : null;
  const placements = placeParkedCars(surface.cars, library.specs, options.baseHeight, surfaceAt);
  const byIndex = new Map<number, CarModelSpec>();
  const buckets = new Map<string, ModelBucket>();
  for (const placement of placements) {
    let bucket = buckets.get(placement.model);
    if (!bucket) {
      const mesh = library.createMesh(placement.model, `parked/${placement.model}`);
      if (!mesh) {
        options.onProblem?.(`parked ${placement.model}: no mesh`);
        continue;
      }
      mesh.thinInstanceEnablePicking = false;
      mesh.doNotSyncBoundingInfo = true;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.freezeWorldMatrix();
      const matrices = new Float32Array(1 * 16);
      matrices[15] = 1;
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
      mesh.setEnabled(false);
      bucket = { spec: placement.spec, mesh, placements: [], matrices, visible: 0 };
      buckets.set(placement.model, bucket);
    }
    byIndex.set(placement.index, placement.spec);
    bucket.placements.push(placement);
  }
  for (const bucket of buckets.values()) {
    bucket.matrices = new Float32Array(Math.max(1, bucket.placements.length) * 16);
    for (let i = 0; i < bucket.matrices.length; i += 16) bucket.matrices[i + 15] = 1;
    bucket.mesh.thinInstanceSetBuffer('matrix', bucket.matrices, 16, false);
  }
  const farLod = createFarParkedLod(scene, placements);
  const takenSet = new Set<number>();
  let lastX = Number.NaN;
  let lastZ = Number.NaN;
  let force = true;
  let visibleTotal = 0;

  const rebuild = (x: number, z: number): void => {
    lastX = x;
    lastZ = z;
    force = false;
    visibleTotal = 0;
    for (const bucket of buckets.values()) {
      // Pack only the instances inside the near radius into the front of the buffer and lower
      // thinInstanceCount: SwiftShader still transforms zero-scaled instances if the count stays
      // at the full 2632-car capacity.
      let visible = 0;
      for (const placement of bucket.placements) {
        if (takenSet.has(placement.index) || !parkedInRange(placement, x, z)) continue;
        writeParkedMatrix(bucket.matrices, visible, placement, true);
        visible++;
      }
      bucket.visible = visible;
      visibleTotal += visible;
      if (visible > 0) {
        if (!bucket.mesh.isEnabled()) bucket.mesh.setEnabled(true);
        bucket.mesh.thinInstanceCount = visible;
        bucket.mesh.thinInstanceBufferUpdated('matrix');
      } else if (bucket.mesh.isEnabled()) {
        bucket.mesh.setEnabled(false);
      }
    }
    visibleTotal += farLod.rebuild(
      x,
      z,
      takenSet,
      (placement, cx, cz) =>
        parkedInRange(placement, cx, cz, PARKED_FAR_RADIUS_M) &&
        !parkedInRange(placement, cx, cz, PARKED_NEAR_RADIUS_M),
    );
  };

  return {
    update(camera) {
      const x = camera.x;
      const z = camera.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (!force && Math.hypot(x - lastX, z - lastZ) < PARKED_UPDATE_STEP_M) return;
      rebuild(x, z);
    },
    applyTile(meshes) {
      return hideBakedParkedCars(meshes);
    },
    refreshBounds(bounds) {
      if (!bounds) return;
      let changed = false;
      for (const placement of placements) {
        const margin = Math.max(placement.length, placement.width) / 2 + 2;
        if (
          placement.x + margin < bounds.minX ||
          placement.x - margin > bounds.maxX ||
          placement.z + margin < bounds.minZ ||
          placement.z - margin > bounds.maxZ
        )
          continue;
        if (refitParkedPlacement(placement, options.baseHeight, surfaceAt)) changed = true;
      }
      if (changed) force = true;
    },
    modelOf(index) {
      return byIndex.get(index) ?? null;
    },
    markTaken(index) {
      if (takenSet.has(index)) return;
      takenSet.add(index);
      force = true;
    },
    count: () => placements.length,
    visibleCount: () => visibleTotal,
    dispose() {
      for (const bucket of buckets.values()) bucket.mesh.dispose(false, false);
      buckets.clear();
      farLod.dispose();
      placements.length = 0;
      byIndex.clear();
    },
  };
}

export { PARKED_FAR_RADIUS_M, PARKED_NEAR_RADIUS_M };
