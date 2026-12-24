// From the files of a map package to the plants of the game. Pure; the worker calls it.
import { planYardTrees } from '../yard-trees';
import { drawCrownMap, shadePlants, type CrownMapFrame } from './crown-map';
import { packFar, type FarRecords } from './far-records';
import { blockYards, groundReader, roadMarks, tendedPlaces, type DriveMap } from './old-map';
import { plantsOfOldPackage, type OldRow, type TreeSites } from './old-package';
import { LOOK_TENDED, sortPlants, type PlantRow, type Plants } from './plants';
import { readVegetation } from './vegetation-file';

export interface ForestData {
  plants: Plants;
  far: FarRecords;
  /** Heights of the crowns over the town (crown-map.ts). */
  crowns: Uint8Array;
}

export interface OldFiles {
  world: string;
  trees: { species: string[]; trees: OldRow[]; sites?: TreeSites };
}

/** Mapped trees up to here keep the yard trees at a distance, m. */
const YARDS_HALF_M = 5000;

export function rowsOfOldFiles({ world, trees }: OldFiles, map: DriveMap): PlantRow[] {
  const existing = trees.trees.filter(
    row => Math.max(Math.abs(row[0]!), Math.abs(row[2]!)) < YARDS_HALF_M,
  );
  const yards = planYardTrees({
    ...map,
    existing: existing as unknown as Parameters<typeof planYardTrees>[0]['existing'] & object,
  });
  return plantsOfOldPackage({
    world,
    trees: trees.trees,
    sites: trees.sites,
    yards,
    groundAt: groundReader(map),
    onRoad: roadMarks(map),
    atBlock: blockYards(map),
  });
}

export const rowsOfVegetation = (file: ArrayBuffer, map: DriveMap): PlantRow[] =>
  readVegetation(file, groundReader(map));

/** Marks the trees that get a white foot and are cut; the files do not tell them apart. */
export function markTended(rows: readonly PlantRow[], map: DriveMap): readonly PlantRow[] {
  const tended = tendedPlaces(map);
  for (const row of rows) if (tended(row.x, row.z)) row.look |= LOOK_TENDED;
  return rows;
}

export function buildForest(
  rows: readonly PlantRow[],
  frame: CrownMapFrame,
  sun: readonly [number, number, number],
): ForestData {
  const plants = sortPlants(rows);
  const crowns = drawCrownMap(plants, frame);
  shadePlants(plants, crowns, frame, sun);
  return { plants, far: packFar(plants), crowns };
}

export const forestBuffers = ({ plants, far, crowns }: ForestData): ArrayBuffer[] =>
  [
    ...Object.values(plants).filter(value => ArrayBuffer.isView(value)),
    far.words,
    far.blocks,
    far.slotOf,
    crowns,
  ].map(view => view.buffer as ArrayBuffer);
