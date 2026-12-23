import type { CityCollision } from '../drive/city-collision';
import type { DriveSurface } from '../drive/drive';
import { MAX_EXIT_SLOPE_TAN, WALKER_RADIUS_M } from '../drive/onfoot';
import type { SurfaceHeightSource } from '../drive/surface-index';
import type { WaterField } from '../drive/water-field';

export interface TourTarget {
  x: number;
  z: number;
  yaw: number;
}

const STREET_REACH_M = 60;
const STREET_SAMPLE_M = 0.5;
const GROUND_REACH_M = 12;
const GROUND_SAMPLE_M = 1;
const SLOPE_SAMPLE_M = 1;
const WALK_EDGE_M = 1;
const WALK_ONLY = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'steps', 'bridleway']);

const CAR_RADIUS_M = 1.35;
const CAR_END_OFFSET_M = 1;
const CAR_END_RADIUS_M = 1.25;

export function tourGround(
  collision: CityCollision,
  water: WaterField,
  ground?: SurfaceHeightSource,
) {
  const surfaceAt = (x: number, z: number): number | null =>
    collision.deckAt(x, z) ?? ground?.heightAt(x, z) ?? null;
  const heightAt = (x: number, z: number): number => surfaceAt(x, z) ?? collision.heightAt(x, z);
  const { minX, maxX, minZ, maxZ } = collision.bounds();
  const within = (x: number, z: number, margin: number): boolean =>
    x >= minX + margin && x <= maxX - margin && z >= minZ + margin && z <= maxZ - margin;
  const dry = (x: number, z: number): boolean => {
    const level = water.surfaceAt(x, z);
    return level === null || level <= heightAt(x, z);
  };
  const levelEnough = (x: number, z: number): boolean => {
    const d = SLOPE_SAMPLE_M;
    const gx = heightAt(x + d, z) - heightAt(x - d, z);
    const gz = heightAt(x, z + d) - heightAt(x, z - d);
    return Math.hypot(gx, gz) <= 2 * d * MAX_EXIT_SLOPE_TAN;
  };
  const carClear = (x: number, z: number, yaw: number): boolean => {
    if (!within(x, z, CAR_RADIUS_M) || !dry(x, z) || !collision.isClear(x, z, CAR_RADIUS_M))
      return false;
    const dx = Math.sin(yaw) * CAR_END_OFFSET_M;
    const dz = Math.cos(yaw) * CAR_END_OFFSET_M;
    for (const sign of [-1, 1]) {
      const endX = x + sign * dx;
      const endZ = z + sign * dz;
      if (
        !within(endX, endZ, CAR_END_RADIUS_M) ||
        !dry(endX, endZ) ||
        !collision.isClear(endX, endZ, CAR_END_RADIUS_M)
      )
        return false;
    }
    return true;
  };

  return {
    surfaceAt,
    heightAt,
    carClear,
    safe(kind: 'drive' | 'walk', { x, z, yaw }: TourTarget) {
      if (!within(x, z, WALK_EDGE_M) || !levelEnough(x, z)) return false;
      return kind === 'drive'
        ? carClear(x, z, yaw)
        : dry(x, z) && collision.isClear(x, z, WALKER_RADIUS_M);
    },
  };
}

export function findTourStart(
  surface: DriveSurface,
  kind: 'drive' | 'walk',
  target: TourTarget,
  ground: ReturnType<typeof tourGround>,
): TourTarget | null {
  if (![target.x, target.z, target.yaw].every(Number.isFinite)) return null;
  let best: TourTarget | null = null;
  let bestDistance = STREET_REACH_M;
  let streetYaw = target.yaw;
  let streetDistance = STREET_REACH_M;
  const offer = (x: number, z: number, yaw: number) => {
    const distance = Math.hypot(x - target.x, z - target.z);
    if (distance >= bestDistance) return;
    const candidate = { x, z, yaw };
    if (!ground.safe(kind, candidate)) return;
    best = candidate;
    bestDistance = distance;
  };
  const streets = surface.roads?.length ? surface.roads : (surface.streets ?? []);
  const region = surface.regionRoads?.length ? surface.regionRoads : (surface.regionStreets ?? []);
  for (const roads of [streets, region]) {
    for (const [roadKind, points] of roads) {
      if (kind === 'drive' && WALK_ONLY.has(roadKind)) continue;
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1]!;
        const [bx, bz] = points[i]!;
        if (ax === undefined || az === undefined || bx === undefined || bz === undefined) continue;
        const length = Math.hypot(bx - ax, bz - az);
        if (!Number.isFinite(length) || length === 0) continue;
        const ux = (bx - ax) / length;
        const uz = (bz - az) / length;
        const projected = (target.x - ax) * ux + (target.z - az) * uz;
        const nearest = Math.min(length, Math.max(0, projected));
        const distance = Math.hypot(ax + nearest * ux - target.x, az + nearest * uz - target.z);
        if (distance >= Math.max(bestDistance, streetDistance)) continue;
        const yaw = Math.atan2(-ux, -uz);
        const alignedYaw = Math.cos(yaw - target.yaw) >= 0 ? yaw : Math.atan2(ux, uz);
        if (distance < streetDistance) {
          streetDistance = distance;
          streetYaw = alignedYaw;
        }
        if (distance >= bestDistance) continue;
        offer(ax + nearest * ux, az + nearest * uz, alignedYaw);
        // Look for a clear point to either side of a blocked projection.
        for (const direction of [-1, 1]) {
          const end = direction < 0 ? 0 : length;
          for (let along = nearest; along !== end;) {
            along =
              direction < 0
                ? Math.max(end, along - STREET_SAMPLE_M)
                : Math.min(end, along + STREET_SAMPLE_M);
            if (Math.abs(along - projected) >= bestDistance) break;
            offer(ax + along * ux, az + along * uz, alignedYaw);
          }
        }
      }
    }
  }

  if (best !== null) return best;
  bestDistance = GROUND_REACH_M + GROUND_SAMPLE_M;
  offer(target.x, target.z, streetYaw);
  for (
    let radius = GROUND_SAMPLE_M;
    radius <= GROUND_REACH_M && radius < bestDistance;
    radius += GROUND_SAMPLE_M
  ) {
    const count = Math.ceil((2 * Math.PI * radius) / GROUND_SAMPLE_M);
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count;
      offer(target.x + radius * Math.cos(angle), target.z + radius * Math.sin(angle), streetYaw);
    }
  }
  return best;
}
