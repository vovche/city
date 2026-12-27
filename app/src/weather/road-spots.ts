// Only the ground the player can see. The classic renderer and the paged
// renderer share these positions and the simulation's definition of damage.
import { SPOT_CELL_M, spotInCell, type RoadHoles } from '../drive/potholes';
import type { SurfaceHeightSource } from '../drive/surface-index';

const SEGMENTS = 12;
const LIFT_M = 0.03;
export const REBUILD_M = 8;
/** Tiles arrive late: look again this often, s. */
export const REBUILD_S = 3;
/** Hard roads show puddles from this wetness on. */
export const PUDDLES_FROM_WET = 0.3;
/** The broken edge of a hole in the asphalt is drawn this much wider than the hole. */
export const BROKEN_EDGE = 1.7;

export interface RoadSpotMesh {
  positions: number[];
  uvs: number[];
  holes: number[];
  indices: number[];
}

export function buildRoadSpots(
  ground: SurfaceHeightSource,
  broken: RoadHoles | null,
  reachM: number,
  x: number,
  z: number,
  wet: number,
  winter: boolean,
): RoadSpotMesh {
  const kindAt = (x: number, z: number) => ground.kindAt?.(x, z) ?? 'asphalt';
  const positions: number[] = [];
  const uvs: number[] = [];
  const holes: number[] = [];
  const indices: number[] = [];
  const cells = Math.ceil(reachM / SPOT_CELL_M);
  const disc = (spot: { x: number; z: number }, radius: number, hole: number[]): void => {
    const base = positions.length / 3;
    for (let k = 0; k <= SEGMENTS; k++) {
      const a = (k / SEGMENTS) * Math.PI * 2;
      const u = k === SEGMENTS ? 0 : Math.cos(a);
      const v = k === SEGMENTS ? 0 : Math.sin(a);
      const px = spot.x + u * radius;
      const pz = spot.z + v * radius;
      const y = ground.heightAt(px, pz) ?? ground.heightAt(spot.x, spot.z) ?? 0;
      positions.push(px, y + LIFT_M, pz);
      uvs.push(u, v);
      holes.push(...hole);
      if (k < SEGMENTS) indices.push(base + SEGMENTS, base + k, base + ((k + 1) % SEGMENTS));
    }
  };
  const cx = Math.floor(x / SPOT_CELL_M);
  const cz = Math.floor(z / SPOT_CELL_M);
  for (let i = cx - cells; i <= cx + cells; i++) {
    for (let j = cz - cells; j <= cz + cells; j++) {
      const hole = broken?.inCell(i, j);
      if (hole)
        disc(hole, hole.radius * BROKEN_EDGE, [
          Math.abs((i * 31 + j * 17) % 97),
          hole.depth / hole.radius,
          hole.radius,
        ]);
      if (winter) continue;
      const spot = spotInCell(i, j, kindAt);
      // A dry road has no puddles.
      if (spot && (spot.hole || wet >= PUDDLES_FROM_WET))
        disc(spot, spot.radius, [spot.hole ? 1 : 0, 0, 0]);
    }
  }

  return { positions, uvs, holes, indices };
}
