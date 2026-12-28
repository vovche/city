// Static building and rooftop collision data for the helicopter, ladders and walking on roofs.
import type { CollisionSurface } from './city-collision';
import { parseBuildingParts, quadOfCorners, validQuadArea, type ConvexQuad } from './drive-parts';
import FLAT_ROOFS from './flat-roofs.json';
import { ladderRoof } from './ladder-roofs';
import ROOF_ROOMS from './roof-rooms.json';

const CELL_M = 64;
const KEY_STRIDE = 2 ** 26;
const ROW_WIDTH = 10; // Four (x, z) corners, base, top.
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
/** The nine-storey blocks swapped in as hero models have flat roofs; their height tells them, m. */
const HERO_BLOCK_M = 27.7;
/** Their deck is drawn this much above the collider top, m. */
const HERO_DECK_M = 0.15;
/** Height of a lift or stair room over its deck, at most, m. */
const ROOM_HEIGHT_M = 2.9;

export interface Roof {
  top: number;
  /** A level deck where a pilot can get out. */
  flat: boolean;
}

interface Block {
  quad: ConvexQuad;
  base: number;
  top: number;
  flat: boolean;
  walkTop?: ((x: number, z: number) => number) | undefined;
}

const FLAT_UNDER_M = new Map(
  (FLAT_ROOFS as number[][]).map(([x, z, under]) => [`${x},${z}`, under! / 100]),
);

/** Height of the roof of a collider row above the sea of the map, and whether it is a flat deck. */
export function roofOf(row: readonly number[]): Roof {
  const base = row[8]!;
  const cx = (row[0]! + row[2]! + row[4]! + row[6]!) / 4;
  const cz = (row[1]! + row[3]! + row[5]! + row[7]!) / 4;
  const under = FLAT_UNDER_M.get(`${Math.round(cx * 10)},${Math.round(cz * 10)}`);
  if (under !== undefined) return { top: row[9]! - under, flat: true };
  const raised = RAISED_ROOFS.find(
    r => Math.abs(r.x - cx) < RAISED_REACH_M && Math.hypot(r.x - cx, r.z - cz) < RAISED_REACH_M,
  );
  const height = raised ? raised.height : row[9]! - base;
  if (Math.abs(height - HERO_BLOCK_M) < 0.05) return { top: row[9]! + HERO_DECK_M, flat: true };
  return { top: base + (height >= PARAPET_FROM_M ? height - PARAPET_M : height), flat: false };
}

type Buildings = Pick<CollisionSurface, 'buildings' | 'regionBuildings' | 'buildingParts'>;

/** Snapshot ordinary rows in one buffer. Only visited cells need quad objects and roof details. */
export function createBuildingLookup(surface: Buildings) {
  const count = surface.buildings.length + (surface.regionBuildings?.length ?? 0);
  const rows = new Float64Array(count * ROW_WIDTH);
  // An ordinary building keeps its row ID. Individual parts and roof rooms get IDs after those.
  const blocks = new Array<Block | undefined>(count);
  const cells = new Map<number, number[]>();

  function add(id: number, minX: number, minZ: number, maxX: number, maxZ: number) {
    for (let ix = Math.floor(minX / CELL_M); ix <= Math.floor(maxX / CELL_M); ix++)
      for (let iz = Math.floor(minZ / CELL_M); iz <= Math.floor(maxZ / CELL_M); iz++) {
        const key = ix * KEY_STRIDE + iz;
        const list = cells.get(key);
        if (list) list.push(id);
        else cells.set(key, [id]);
      }
  }

  function addBlock(block: Block) {
    const { minX, minZ, maxX, maxZ } = block.quad;
    add(blocks.push(block) - 1, minX, minZ, maxX, maxZ);
  }

  const parts = parseBuildingParts(surface.buildingParts);
  function indexRow(row: number[], id: number) {
    if (row.length < ROW_WIDTH) return;
    const quads = parts.get(id);
    if (quads) {
      // A split building shares a roof slope, but each part has its own footprint.
      const { top, flat } = roofOf(row);
      const walkTop = flat ? undefined : ladderRoof(row, quads);
      for (const quad of quads) addBlock({ quad, base: row[8]!, top, flat, walkTop });
      return;
    }
    if (!validQuadArea(row)) return;
    for (let i = 0; i < ROW_WIDTH; i++) rows[id * ROW_WIDTH + i] = row[i]!;
    add(
      id,
      Math.min(row[0]!, row[2]!, row[4]!, row[6]!),
      Math.min(row[1]!, row[3]!, row[5]!, row[7]!),
      Math.max(row[0]!, row[2]!, row[4]!, row[6]!),
      Math.max(row[1]!, row[3]!, row[5]!, row[7]!),
    );
  }
  surface.buildings.forEach(indexRow);
  surface.regionBuildings?.forEach((row, i) => indexRow(row, i + surface.buildings.length));

  // Lift and stair rooms on the decks have no collider in drive.json.
  for (const room of ROOF_ROOMS as number[][]) {
    const metres = room.map(v => v / 10);
    const quad = quadOfCorners(metres);
    const top = metres[8]!;
    if (quad) addBlock({ quad, base: top - ROOM_HEIGHT_M, top, flat: false });
  }

  function readBlock(id: number): Block {
    const start = id * ROW_WIDTH;
    const row: number[] = [];
    for (let i = 0; i < ROW_WIDTH; i++) row.push(rows[start + i]!);
    const quad = quadOfCorners(row)!; // Already validated before indexing.
    const { top, flat } = roofOf(row);
    // Skids still use the whole obstacle. Feet follow the slope up from the ladder.
    const walkTop = flat ? undefined : ladderRoof(row, [quad]);
    return { quad, base: row[8]!, top, flat, walkTop };
  }

  // Once visited a cell can iterate its blocks directly, even on a long flight.
  // Keep the original visit order for pushes, including repeats across cell boundaries.
  const prepared = new Map<number, Block[]>();
  return (x: number, z: number, reach: number, visit: (b: Block) => void): void => {
    for (let ix = Math.floor((x - reach) / CELL_M); ix <= Math.floor((x + reach) / CELL_M); ix++)
      for (
        let iz = Math.floor((z - reach) / CELL_M);
        iz <= Math.floor((z + reach) / CELL_M);
        iz++
      ) {
        const key = ix * KEY_STRIDE + iz;
        let cell = prepared.get(key);
        if (!cell) {
          const ids = cells.get(key);
          if (!ids) continue;
          cell = ids.map(id => (blocks[id] ??= readBlock(id)));
          prepared.set(key, cell);
          cells.delete(key);
        }
        for (const block of cell) visit(block);
      }
  };
}
