// Trunks near the car as boxes. The city has a hundred thousand trees, so only a small square of
// them is held and refreshed when the car leaves its middle.
import type { GroundBox } from '../drive/city-collision';
import type { Trunk } from './solid-contacts';

/** x, y, z, scale, species, yaw */
export type TreeRow = readonly [number, number, number, number, ...number[]];

/** Half the side of the held square and how far the car may leave its middle, m. */
const HOLD_M = 60;
const REFRESH_M = 25;
/** Trunk of a tree of scale 1, half, m. */
const TRUNK_M = 0.2;
/** Smaller plants bend out of the way. */
const SMALLEST_SCALE = 0.45;

export type TreesInBox = (
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
) => readonly TreeRow[];

export function createTreeTrunks(
  treesInBox: TreesInBox,
): (x: number, z: number, reach: number) => readonly Trunk[] {
  let held: Trunk[] = [];
  let heldX = NaN;
  let heldZ = NaN;
  const near: Trunk[] = [];

  const refresh = (x: number, z: number): void => {
    heldX = x;
    heldZ = z;
    held = treesInBox(x - HOLD_M, z - HOLD_M, x + HOLD_M, z + HOLD_M)
      .filter(row => row[3] >= SMALLEST_SCALE)
      .map(([cx, , cz, scale]) => {
        const half = TRUNK_M * scale;
        const box: GroundBox = { cx, cz, ux: 1, uz: 0, vx: 0, vz: 1, hu: half, hv: half };
        return { box };
      });
  };

  return (x, z, reach) => {
    const isNear = Math.abs(x - heldX) < REFRESH_M && Math.abs(z - heldZ) < REFRESH_M;
    // None at all: the trees may still be on their way.
    if (!isNear || !held.length) refresh(x, z);
    near.length = 0;
    for (const trunk of held)
      if (Math.abs(trunk.box.cx - x) < reach && Math.abs(trunk.box.cz - z) < reach)
        near.push(trunk);
    return near;
  };
}
