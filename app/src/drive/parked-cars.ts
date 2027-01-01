// Every drive.json parked car as an instance of its licensed model (traffic/car-batch.ts draws
// them). The lists are rebuilt only after the camera moved PARKED_UPDATE_STEP_M or a car changed.
// Baked generator boxes in the tiles are hidden through parked-mask.ts.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { OVERHEAD_M } from '../traffic/bridge-height';
import { createCarBatch, type CarBatch, type CarInstance } from '../traffic/car-batch';
import { hashIndex, type CarModelSpec } from '../traffic/car-catalog';
import type { CarLibrary } from '../traffic/car-library';
import { bodyWidth, CAR_LACQUERS } from '../traffic/car-model';
import type { CarTransform } from './car-ground';
import { hideBakedParkedCars } from './parked-mask';
import {
  PARKED_FAR_RADIUS_M,
  PARKED_UPDATE_STEP_M,
  placeParkedCars,
  parkedInRange,
  refitParkedPlacement,
  type ParkedPlacement,
} from './parked-placement';
import type { SurfaceBounds, SurfaceHeightSource } from './surface-index';

export interface ParkedCarsOptions {
  /** Terrain height at (x, z), m. */
  baseHeight(x: number, z: number): number;
  /** Rendered ground/road/track surface index; null falls back to the DEM lift. */
  surface?: SurfaceHeightSource | null;
  fitBody?(index: number, length: number, width: number): void;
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
  /** Where and how it is drawn. */
  placementOf(index: number): Readonly<ParkedPlacement> | null;
  /** Its paint (index in CAR_LACQUERS), for the same purpose. */
  paintOf(index: number): number;
  /** Hides a parked car taken by the player until the tile/session ends. */
  markTaken(index: number): void;
  /** Shows a previously hidden parked car again. */
  releaseTaken(index: number): void;
  /** Draws a car that was hit at its new pose; `damage` 0…1 is the whole damage so far, `dent` the last blow in car axes. */
  shove(
    index: number,
    pose: { x: number; z: number; yaw: number },
    damage: number,
    dent?: { x: number; z: number },
  ): void;
  /** Valid parked rows rendered by the layer. */
  count(): number;
  /** Cars currently inside the drawing radius. */
  visibleCount(): number;
  dispose(): void;
}

interface ModelBucket {
  batch: CarBatch;
  cars: ParkedCar[];
}

/** One parked row with what happened to it. */
interface ParkedCar {
  placement: ParkedPlacement;
  drawn: CarInstance;
}

/** Turns of the paint choice away from the model choice, which hashes the same row index. */
const PAINT_SALT = 7919;
const WHEEL_TURNS_SALT = 104_729;

/** Stable paint of a parked row. */
export function parkedPaint(index: number): number {
  return hashIndex(index + PAINT_SALT) % CAR_LACQUERS.length;
}

function transformOf({ x, y, z, yaw, pitch, roll, sx, sy, sz }: ParkedPlacement): CarTransform {
  return { x, y, z, yaw, pitch, roll, sx, sy, sz };
}

export function createParkedCars(
  scene: Scene,
  surface: { cars?: unknown },
  library: CarLibrary,
  options: ParkedCarsOptions,
): ParkedCars {
  const surfaceAt = options.surface
    ? (x: number, z: number) =>
        options.surface!.heightAt(x, z, options.baseHeight(x, z) + OVERHEAD_M)
    : null;
  const placements = placeParkedCars(surface.cars, library.specs, options.baseHeight, surfaceAt);
  const byIndex = new Map<number, ParkedCar>();
  const buckets = new Map<string, ModelBucket>();
  const capacity = new Map<string, number>();
  for (const { model } of placements) capacity.set(model, (capacity.get(model) ?? 0) + 1);
  for (const [model, count] of capacity) {
    const batch = createCarBatch(scene, library, model, `parked/${model}`, count);
    if (batch) buckets.set(model, { batch, cars: [] });
    else options.onProblem?.(`parked ${model}: no mesh`);
  }
  for (const placement of placements) {
    const bucket = buckets.get(placement.model);
    if (!bucket) continue;
    const { index, spec, sx, sz } = placement;
    options.fitBody?.(index, spec.length * sz, bodyWidth(spec) * sx);
    // The lights of a standing car are off, and its wheels stopped anywhere.
    const drawn: CarInstance = {
      ...transformOf(placement),
      paint: parkedPaint(index),
      seed: index,
      wheelSpin: hashIndex(index + WHEEL_TURNS_SALT) % 7,
      lights: false,
    };
    const car = { placement, drawn };
    byIndex.set(index, car);
    bucket.cars.push(car);
  }
  const takenSet = new Set<number>();
  let lastX = Number.NaN;
  let lastZ = Number.NaN;
  let force = true;
  let visibleTotal = 0;
  const eye = { x: 0, y: 0, z: 0 };

  const rebuild = (x: number, z: number): void => {
    lastX = x;
    lastZ = z;
    force = false;
    visibleTotal = 0;
    eye.x = x;
    eye.z = z;
    for (const { batch, cars } of buckets.values()) {
      batch.begin(eye);
      for (const { placement, drawn } of cars) {
        if (takenSet.has(placement.index) || !parkedInRange(placement, x, z, PARKED_FAR_RADIUS_M))
          continue;
        batch.add(drawn);
        visibleTotal++;
      }
      batch.end();
    }
  };

  const refit = (placement: ParkedPlacement): boolean => {
    if (!refitParkedPlacement(placement, options.baseHeight, surfaceAt)) return false;
    const car = byIndex.get(placement.index);
    if (car) Object.assign(car.drawn, transformOf(placement));
    return true;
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
        if (refit(placement)) changed = true;
      }
      if (changed) force = true;
    },
    modelOf(index) {
      return byIndex.get(index)?.placement.spec ?? null;
    },
    placementOf: index => byIndex.get(index)?.placement ?? null,
    paintOf: parkedPaint,
    markTaken(index) {
      if (takenSet.has(index)) return;
      takenSet.add(index);
      force = true;
    },
    releaseTaken(index) {
      if (!takenSet.delete(index)) return;
      force = true;
    },
    shove(index, { x, z, yaw }, damage, dent) {
      const car = byIndex.get(index);
      if (!car) return;
      Object.assign(car.placement, { x, z, yaw });
      refitParkedPlacement(car.placement, options.baseHeight, surfaceAt);
      Object.assign(car.drawn, transformOf(car.placement), {
        damage,
        dentX: dent?.x,
        dentZ: dent?.z,
      });
      force = true;
    },
    count: () => placements.length,
    visibleCount: () => visibleTotal,
    dispose() {
      for (const { batch } of buckets.values()) batch.dispose();
      buckets.clear();
      placements.length = 0;
      byIndex.clear();
    },
  };
}

export { PARKED_FAR_RADIUS_M };
