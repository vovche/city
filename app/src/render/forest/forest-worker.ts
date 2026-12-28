/// <reference lib="webworker" />
// Loads the plants of the map package away from the main thread.
import {
  buildForest,
  forestBuffers,
  markTended,
  rowsOfOldFiles,
  rowsOfVegetation,
  type ForestData,
  type OldFiles,
} from './forest-data';
import type { CrownMapFrame } from './crown-map';
import { townConifers } from '../../site/town-conifers';
import { groundReader, type DriveMap } from './old-map';
import type { PlantRow } from './plants';
import { topsOfTreesFile, type TreeTops } from '../city/water/tree-tops';

export interface ForestRequest {
  /** Root of the map package. */
  root: string;
  /** From the tile manifest already read by the loader. */
  world: string;
  vegetation?: string;
  frame: CrownMapFrame;
  sun: readonly [number, number, number];
  /** Trees the map package does not know: those of a place the game builds itself. */
  planted?: readonly PlantRow[];
}
export type ForestReply = { data: ForestData } | { tops: TreeTops } | { error: string };

async function load(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function build({
  root,
  world,
  vegetation,
  frame,
  sun,
  planted = [],
}: ForestRequest): Promise<ForestData> {
  const drive = load(`${root}/drive.json`).then(r => r.json() as Promise<DriveMap>);
  const finish = (rows: PlantRow[], map: DriveMap) =>
    buildForest(
      [...markTended(rows, map), ...townConifers(groundReader(map)), ...planted],
      frame,
      sun,
    );
  if (vegetation) {
    const [file, map] = await Promise.all([
      load(`${root}/${vegetation}`).then(r => r.arrayBuffer()),
      drive,
    ]);
    return finish(rowsOfVegetation(file, map), map);
  }
  // Water mirrors the file's original crowns. Send them without waiting for the
  // road map, the yard trees or the extra rows around the school.
  const file = load(`${root}/trees.json`).then(async response => {
    const trees = (await response.json()) as OldFiles['trees'];
    if (trees.species) {
      const tops = topsOfTreesFile(trees);
      postMessage({ tops } satisfies ForestReply, [tops.buffer as ArrayBuffer]);
    }
    return trees;
  });
  const [trees, map] = await Promise.all([file, drive]);
  return finish(rowsOfOldFiles({ world, trees }, map), map);
}

self.onmessage = async ({ data }: MessageEvent<ForestRequest>) => {
  try {
    const built = await build(data);
    postMessage({ data: built } satisfies ForestReply, forestBuffers(built));
  } catch (error) {
    postMessage({ error: String(error) } satisfies ForestReply);
  }
};
