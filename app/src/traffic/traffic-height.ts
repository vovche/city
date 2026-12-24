// Height of the road under traffic: the rendered surface, a bridge deck, or the DEM. Pure.
import { SURFACE_CLEARANCE_M } from '../drive/car-ground';
import type { SurfaceHeightSource } from '../drive/surface-index';
import { readBridges } from './bridge-height';
import { surfaceHeightAt, type TrafficTerrain } from './traffic-terrain';

/** Asphalt sits a few centimetres above the DEM, like the drive-mode car. */
export const ROAD_LIFT_M = 0.2;
/** A deck this far above the DEM road is a bridge; the drawn surface below it does not count, m. */
const BRIDGE_DECK_EPS_M = 0.25;

export type RoadHeight = (x: number, z: number) => number;

export function createRoadHeight(
  source: { terrain: TrafficTerrain; regionTerrain?: TrafficTerrain; bridges?: unknown },
  drawn: SurfaceHeightSource | null,
): RoadHeight {
  const { terrain, regionTerrain } = source;
  const bridges = readBridges(source.bridges);
  return (x, z) => {
    const ground = surfaceHeightAt(terrain, regionTerrain, x, z) + ROAD_LIFT_M;
    const deck = bridges.heightAt(x, z);
    if (deck !== null && deck - ground > BRIDGE_DECK_EPS_M) return deck;
    const surface = drawn?.heightAt(x, z) ?? null;
    if (surface !== null && Number.isFinite(surface)) return surface + SURFACE_CLEARANCE_M;
    return deck === null ? ground : Math.max(ground, deck);
  };
}
