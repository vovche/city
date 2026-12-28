// What the helicopter can stand on or run into: building colliders of drive.json with their
// heights, bridge decks and tree crowns. Pure, no Babylon, so unit tests drive it directly.
import {
  CROWN_PER_HEIGHT,
  OLD_HEIGHT_M,
  OLD_SPECIES,
  SPECIES_NUMBER,
} from '../render/forest/species';
import type { TreesInBox } from '../destruction/tree-trunks';
import type { CollisionSurface } from './city-collision';
import { insideQuad, resolveQuad, type ConvexQuad } from './drive-parts';
import { createBuildingLookup, type Roof } from './helicopter-buildings';

export { quadOfCorners } from './drive-parts';
export { roofOf, type Roof } from './helicopter-buildings';

/** A surface this far above the skids is still landed on; anything higher is a wall, m. */
export const STEP_UP_M = 0.8;
/** Skids to rotor, m. */
export const HELI_HEIGHT_M = 3.3;
/** A wall this far above a walker's feet stops them; a person is this tall, m. */
const WALKER_STEP_M = 0.5;
const WALKER_HEIGHT_M = 1.8;
/** Trees lower than this bend out of the way. */
const SMALLEST_TREE_M = 4;
/** Share of the crown radius and of the height that is solid: the outer twigs give way. */
const CROWN_SOLID = 0.6;
const CROWN_TOP = 0.9;
const CROWN_FOOT = 0.3;
/** Height of a parked car above the ground, m. */
const CAR_TOP_M = 1.7;
/** Half the side of the held square of trees and how far the helicopter may leave its middle, m. */
const TREE_HOLD_M = 60;
const TREE_REFRESH_M = 25;
/** The skid ends, right and forward of the helicopter's middle, m. */
const SKID_POINTS = [
  [0, 0],
  [-0.95, 1.6],
  [0.95, 1.6],
  [-0.95, -1.6],
  [0.95, -1.6],
] as const;

export type SurfaceKind = 'ground' | 'deck' | 'roof' | 'tree';

export interface Floor {
  height: number;
  kind: SurfaceKind;
}

export interface Push {
  x: number;
  z: number;
  /** What was run into, or null when nothing was touched. */
  hit: 'wall' | 'tree' | null;
}

export interface HelicopterWorld {
  groundAt(x: number, z: number): number;
  /** The highest thing under the skids that is not above `y` by more than a step. */
  floorAt(x: number, z: number, yaw: number, y: number): Floor;
  /** Pushes a circle out of everything that stands higher than the skids can step on. */
  push(x: number, z: number, radius: number, y: number): Push;
  /** The highest roof under a point that is not above `limit`; null over open ground. */
  roofAt(x: number, z: number, limit?: number): Roof | null;
  /** Pushes a walker out of the walls that rise above their feet. */
  walkPush(x: number, z: number, radius: number, y: number): { x: number; z: number };
}

export interface HelicopterWorldOptions {
  surface: Pick<CollisionSurface, 'buildings' | 'regionBuildings' | 'buildingParts'>;
  groundAt(x: number, z: number): number;
  deckAt?(x: number, z: number): number | null;
  treesInBox?: TreesInBox | undefined;
  /** Parked and left cars around a point, as oriented boxes. */
  carsNear?(x: number, z: number, reach: number): readonly ConvexQuad[];
}

interface Crown {
  x: number;
  z: number;
  radius: number;
  foot: number;
  top: number;
}

export function createHelicopterWorld(options: HelicopterWorldOptions): HelicopterWorld {
  const { surface, groundAt, deckAt, treesInBox, carsNear } = options;
  const nearBlocks = createBuildingLookup(surface);

  let trees: Crown[] = [];
  let heldX = NaN;
  let heldZ = NaN;
  const treesNear = (x: number, z: number): readonly Crown[] => {
    if (!treesInBox) return trees;
    const held = Math.abs(x - heldX) < TREE_REFRESH_M && Math.abs(z - heldZ) < TREE_REFRESH_M;
    // None at all: the trees may still be on their way.
    if (held && trees.length) return trees;
    heldX = x;
    heldZ = z;
    trees = [];
    for (const row of treesInBox(
      x - TREE_HOLD_M,
      z - TREE_HOLD_M,
      x + TREE_HOLD_M,
      z + TREE_HOLD_M,
    )) {
      const [tx, ty, tz, scale, species = 1] = row;
      const height = scale * (OLD_HEIGHT_M[species] ?? OLD_HEIGHT_M[1]!);
      if (height < SMALLEST_TREE_M) continue;
      const crown = CROWN_PER_HEIGHT[SPECIES_NUMBER[OLD_SPECIES[species] ?? 'oak']]!;
      trees.push({
        x: tx,
        z: tz,
        radius: height * crown * CROWN_SOLID,
        foot: ty + height * CROWN_FOOT,
        top: ty + height * CROWN_TOP,
      });
    }
    return trees;
  };

  return {
    groundAt,
    roofAt(x, z, limit = Infinity) {
      let best: Roof | null = null;
      nearBlocks(x, z, 0, block => {
        const top = block.walkTop?.(x, z) ?? block.top;
        if (top > limit || (best && top <= best.top)) return;
        if (insideQuad(block.quad, x, z)) best = { top, flat: block.flat };
      });
      return best;
    },
    walkPush(startX, startZ, radius, y) {
      const at = { x: startX, z: startZ };
      const out = { x: 0, z: 0 };
      nearBlocks(startX, startZ, radius, block => {
        const top = block.walkTop?.(at.x, at.z) ?? block.top;
        if (top <= y + WALKER_STEP_M || block.base >= y + WALKER_HEIGHT_M) return;
        if (!resolveQuad(block.quad, at.x, at.z, radius, out)) return;
        at.x = out.x;
        at.z = out.z;
      });
      return at;
    },
    floorAt(x, z, yaw, y) {
      const limit = y + STEP_UP_M;
      const floor: Floor = { height: groundAt(x, z), kind: 'ground' };
      const raise = (height: number, kind: SurfaceKind): void => {
        if (height <= limit && height > floor.height) {
          floor.height = height;
          floor.kind = kind;
        }
      };
      const deck = deckAt?.(x, z);
      if (deck !== null && deck !== undefined) raise(deck, 'deck');
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      for (const [right, forward] of SKID_POINTS) {
        const px = x + right * cos - forward * sin;
        const pz = z - right * sin - forward * cos;
        nearBlocks(px, pz, 0, block => {
          if (insideQuad(block.quad, px, pz)) raise(block.top, 'roof');
        });
      }
      for (const tree of treesNear(x, z))
        if (Math.hypot(tree.x - x, tree.z - z) < tree.radius) raise(tree.top, 'tree');
      return floor;
    },
    push(startX, startZ, radius, y) {
      const result: Push = { x: startX, z: startZ, hit: null };
      const out = { x: 0, z: 0 };
      const blocked = (base: number, top: number): boolean =>
        y < top - STEP_UP_M && y + HELI_HEIGHT_M > base;
      const solid = (quad: ConvexQuad): void => {
        if (!resolveQuad(quad, result.x, result.z, radius, out)) return;
        result.x = out.x;
        result.z = out.z;
        result.hit = 'wall';
      };
      nearBlocks(startX, startZ, radius, block => {
        if (blocked(block.base, block.top)) solid(block.quad);
      });
      if (carsNear && y < groundAt(startX, startZ) + CAR_TOP_M)
        for (const quad of carsNear(startX, startZ, radius)) solid(quad);
      for (const tree of treesNear(startX, startZ)) {
        if (!blocked(tree.foot, tree.top)) continue;
        const dx = result.x - tree.x;
        const dz = result.z - tree.z;
        const distance = Math.hypot(dx, dz);
        const reach = tree.radius + radius;
        if (distance >= reach || distance < 1e-5) continue;
        result.x = tree.x + (dx / distance) * reach;
        result.z = tree.z + (dz / distance) * reach;
        result.hit = 'tree';
      }
      return result;
    },
  };
}
