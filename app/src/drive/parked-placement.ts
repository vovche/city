// Pure placement of the licensed parked-car instances from drive.json `cars` rows
// [cx, cz, tx, tz, length, width]. No Babylon imports; matrices use the row-major layout
// Babylon thin instances expect (row vectors: local nose points at −z).
import { carModelForParked, parkedScale, type CarModelSpec } from '../traffic/car-catalog';
import { readParkedCars } from './city-collision';
import {
  SURFACE_CLEARANCE_M,
  computeCarPose,
  writeCarMatrix,
  type SurfaceHeightFn,
} from './car-ground';

/**
 * Legacy fallback height of the model contact patch above the DEM sample, m. Used when no
 * rendered ground surface covers the wheel contact points; the generator drapes the drawn
 * sidewalk/shoulder plane at 0.09 m above the terrain and 0.01 m keeps tyres off z-fighting.
 */
export const PARKED_LIFT_M = 0.1;
/** Rows closer than this use the full licensed model, m. */
export const PARKED_NEAR_RADIUS_M = 60;
/** Rows closer than this are drawn (near full model, far cheap proxy), m. */
export const PARKED_FAR_RADIUS_M = 250;
/** Recompute the instance matrices only after the camera moved this far, m. */
export const PARKED_UPDATE_STEP_M = 24;

export interface ParkedPlacement {
  /** Original drive.json row index (same index the collision index uses). */
  index: number;
  model: string;
  spec: CarModelSpec;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Planar tilt fitted to the rendered ground under the four wheels, radians. */
  pitch: number;
  roll: number;
  length: number;
  width: number;
  sx: number;
  sy: number;
  sz: number;
}

/** Fallback support height for parked rows without a rendered ground surface. */
function parkedFallback(
  heightAt: (x: number, z: number) => number,
): (x: number, z: number) => number {
  return (x, z) => {
    const ground = heightAt(x, z);
    return Number.isFinite(ground) ? ground + PARKED_LIFT_M - SURFACE_CLEARANCE_M : 0;
  };
}

/** Re-fits an existing placement's height and tilt to the current ground surfaces. */
export function refitParkedPlacement(
  placement: ParkedPlacement,
  heightAt: (x: number, z: number) => number,
  surfaceAt: SurfaceHeightFn | null,
): boolean {
  const pose = computeCarPose(
    placement.x,
    placement.z,
    placement.yaw,
    placement.length,
    placement.width,
    surfaceAt,
    parkedFallback(heightAt),
  );
  if (
    Math.abs(pose.y - placement.y) < 1e-6 &&
    Math.abs(pose.pitch - placement.pitch) < 1e-6 &&
    Math.abs(pose.roll - placement.roll) < 1e-6
  )
    return false;
  placement.y = pose.y;
  placement.pitch = pose.pitch;
  placement.roll = pose.roll;
  return true;
}

/**
 * Parses the package rows and fits a licensed model to each valid footprint. Invalid rows keep
 * their index slot empty so `take(index)` stays aligned with city-collision.ts. When `surfaceAt`
 * is supplied the car rests on the rendered ground meshes under its four wheels.
 */
export function placeParkedCars(
  cars: unknown,
  specs: readonly CarModelSpec[],
  heightAt: (x: number, z: number) => number,
  surfaceAt: SurfaceHeightFn | null = null,
): ParkedPlacement[] {
  if (specs.length === 0) return [];
  const rows = readParkedCars(cars);
  const placements: ParkedPlacement[] = [];
  for (let i = 0; i < rows.length; i++) {
    const info = rows[i];
    if (!info) continue;
    const spec = carModelForParked(specs, i, info.length, info.width);
    if (!spec) continue;
    const scale = parkedScale(spec, info.length, info.width);
    const pose = computeCarPose(
      info.x,
      info.z,
      info.yaw,
      info.length,
      info.width,
      surfaceAt,
      parkedFallback(heightAt),
    );
    placements.push({
      index: i,
      model: spec.id,
      spec,
      x: info.x,
      y: pose.y,
      z: info.z,
      yaw: info.yaw,
      pitch: pose.pitch,
      roll: pose.roll,
      length: info.length,
      width: info.width,
      sx: scale.x,
      sy: scale.y,
      sz: scale.z,
    });
  }
  return placements;
}

/** Writes one placement into a thin-instance matrix buffer slot, or hides it with zeros. */
export function writeParkedMatrix(
  target: Float32Array,
  slot: number,
  placement: ParkedPlacement | null,
  active = true,
): void {
  writeCarMatrix(target, slot, placement, active);
}

/** True when a placement should be drawn at the given camera x/z. */
export function parkedInRange(
  placement: ParkedPlacement,
  x: number,
  z: number,
  radius = PARKED_NEAR_RADIUS_M,
): boolean {
  const dx = placement.x - x;
  const dz = placement.z - z;
  return dx * dx + dz * dz <= radius * radius;
}
