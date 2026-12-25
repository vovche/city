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
import { parseBuildingParts, resolveQuad, type ConvexQuad } from './drive-parts';

/** A surface this far above the skids is still landed on; anything higher is a wall, m. */
export const STEP_UP_M = 0.8;
/** Skids to rotor, m. */
export const HELI_HEIGHT_M = 3.3;
/** Blocks this tall have a parapet: the deck is drawn this much under the collider top, m. */
const PARAPET_FROM_M = 9.5;
const PARAPET_M = 0.3;
/**
 * Schools whose collider row is lower than the drawn model (`drive.rowTop` in their asset.json):
 * the row centre and the drawn height above its base, m.
 */
const RAISED_ROOFS = [
  { x: 1435.3, z: -349.7, height: 12.2 },
  { x: 1282.4, z: 954.2, height: 11.55 },
  { x: -1098.7, z: 472.7, height: 12.2 },
  { x: -1094.6, z: 477.5, height: 12.2 },
] as const;
const RAISED_REACH_M = 1.5;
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
const CELL_M = 64;
const KEY_STRIDE = 2 ** 26;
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
}

export interface HelicopterWorldOptions {
  surface: Pick<CollisionSurface, 'buildings' | 'regionBuildings' | 'buildingParts'>;
  groundAt(x: number, z: number): number;
  deckAt?(x: number, z: number): number | null;
  treesInBox?: TreesInBox | undefined;
  /** Parked and left cars around a point, as oriented boxes. */
  carsNear?(x: number, z: number, reach: number): readonly ConvexQuad[];
}

interface Block {
  quad: ConvexQuad;
  base: number;
  top: number;
}

interface Crown {
  x: number;
  z: number;
  radius: number;
  foot: number;
  top: number;
}

export function quadOfCorners(c: readonly number[]): ConvexQuad | null {
  const parts = parseBuildingParts([[0, ...c.slice(0, 8)]]);
  return parts.get(0)?.[0] ?? null;
}

function insideQuad(quad: ConvexQuad, x: number, z: number): boolean {
  if (x < quad.minX || x > quad.maxX || z < quad.minZ || z > quad.maxZ) return false;
  const c = quad.corners;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const ax = c[2 * i]!;
    const az = c[2 * i + 1]!;
    if ((c[2 * j]! - ax) * (z - az) - (c[2 * j + 1]! - az) * (x - ax) < -1e-6) return false;
  }
  return true;
}

/** Height of the roof deck of a collider row above the sea of the map, m. */
export function roofHeight(row: readonly number[]): number {
  const base = row[8]!;
  const cx = (row[0]! + row[2]! + row[4]! + row[6]!) / 4;
  const cz = (row[1]! + row[3]! + row[5]! + row[7]!) / 4;
  const raised = RAISED_ROOFS.find(r => Math.hypot(r.x - cx, r.z - cz) < RAISED_REACH_M);
  const height = raised ? raised.height : row[9]! - base;
  return base + (height >= PARAPET_FROM_M ? height - PARAPET_M : height);
}

export function createHelicopterWorld(options: HelicopterWorldOptions): HelicopterWorld {
  const { surface, groundAt, deckAt, treesInBox, carsNear } = options;
  const blocks = new Map<number, Block[]>();
  const add = (block: Block): void => {
    const { quad } = block;
    for (let ix = Math.floor(quad.minX / CELL_M); ix <= Math.floor(quad.maxX / CELL_M); ix++)
      for (let iz = Math.floor(quad.minZ / CELL_M); iz <= Math.floor(quad.maxZ / CELL_M); iz++) {
        const key = ix * KEY_STRIDE + iz;
        const list = blocks.get(key);
        if (list) list.push(block);
        else blocks.set(key, [block]);
      }
  };
  const parts = parseBuildingParts(surface.buildingParts);
  const rows = surface.regionBuildings
    ? [...surface.buildings, ...surface.regionBuildings]
    : surface.buildings;
  rows.forEach((row, index) => {
    if (row.length < 10) return;
    const top = roofHeight(row);
    const base = row[8]!;
    const own = parts.get(index);
    const whole = own?.length ? null : quadOfCorners(row);
    for (const quad of own?.length ? own : whole ? [whole] : []) add({ quad, base, top });
  });

  /** Blocks of the cells that a circle touches; one spanning cells comes up more than once. */
  const nearBlocks = (x: number, z: number, reach: number, visit: (b: Block) => void): void => {
    for (let ix = Math.floor((x - reach) / CELL_M); ix <= Math.floor((x + reach) / CELL_M); ix++)
      for (let iz = Math.floor((z - reach) / CELL_M); iz <= Math.floor((z + reach) / CELL_M); iz++)
        for (const block of blocks.get(ix * KEY_STRIDE + iz) ?? []) visit(block);
  };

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
