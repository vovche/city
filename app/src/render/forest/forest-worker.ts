/// <reference lib="webworker" />
// Loads the plants of the map package away from the main thread.
import {
  buildForest,
  forestBuffers,
  markTended,
  rowsOfOldFiles,
  plantsOfVegetation,
  type ForestData,
  type OldFiles,
} from './forest-data';
import type { CrownMapFrame } from './crown-map';
import { withHeights } from '../../drive/terrain-file';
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
  /** With the single conifers of Okhtyrka. */
  conifers: boolean;
}
export type ForestReply = { data: ForestData } | { tops: TreeTops } | { error: string };

async function load(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

function sendTops(tops: TreeTops): void {
  postMessage({ tops } satisfies ForestReply, [tops.buffer as ArrayBuffer]);
}

async function build({
  root,
  world,
  vegetation,
  frame,
  sun,
  planted = [],
  conifers,
}: ForestRequest): Promise<ForestData> {
  const url = `${root}/drive.json`;
  const drive = load(url).then(async r => (await withHeights(url, await r.json())) as DriveMap);
  const finish = (rows: PlantRow[], map: DriveMap) =>
    buildForest(
      [...markTended(rows, map), ...(conifers ? townConifers(groundReader(map)) : []), ...planted],
      frame,
      sun,
    );
  if (vegetation) {
    const [file, map] = await Promise.all([
      load(`${root}/${vegetation}`).then(r => r.arrayBuffer()),
      drive,
    ]);
    const { rows, tops } = plantsOfVegetation(file, map);
    sendTops(tops);
    return finish(rows, map);
  }
  // Water mirrors the file's original crowns. Send them without waiting for the
  // road map, the yard trees or the extra rows around the school.
  const file = load(`${root}/trees.json`).then(async response => {
    const trees = (await response.json()) as OldFiles['trees'];
    if (trees.species) sendTops(topsOfTreesFile(trees));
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
