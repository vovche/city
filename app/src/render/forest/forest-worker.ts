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
import type { DriveMap } from './old-map';
import type { PlantRow } from './plants';

export interface ForestRequest {
  /** Root of the map package. */
  root: string;
  frame: CrownMapFrame;
  sun: readonly [number, number, number];
  /** Trees the map package does not know: those of a place the game builds itself. */
  planted?: readonly PlantRow[];
}
export type ForestReply = { data: ForestData } | { error: string };

async function load(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

/** The part of `chunks.json` that tells what plants the package has. */
interface Manifest {
  world: string;
  vegetation?: string;
}

async function build({ root, frame, sun, planted = [] }: ForestRequest): Promise<ForestData> {
  const manifest = load(`${root}/chunks.json`).then(r => r.json() as Promise<Manifest>);
  const drive = load(`${root}/drive.json`).then(r => r.json() as Promise<DriveMap>);
  const { world, vegetation } = await manifest;
  if (vegetation) {
    const [file, map] = await Promise.all([
      load(`${root}/${vegetation}`).then(r => r.arrayBuffer()),
      drive,
    ]);
    return buildForest([...markTended(rowsOfVegetation(file, map), map), ...planted], frame, sun);
  }
  const [trees, map] = await Promise.all([
    load(`${root}/trees.json`).then(r => r.json() as Promise<OldFiles['trees']>),
    drive,
  ]);
  const rows = markTended(rowsOfOldFiles({ world, trees }, map), map);
  return buildForest([...rows, ...planted], frame, sun);
}

self.onmessage = async ({ data }: MessageEvent<ForestRequest>) => {
  try {
    const built = await build(data);
    postMessage({ data: built } satisfies ForestReply, forestBuffers(built));
  } catch (error) {
    postMessage({ error: String(error) } satisfies ForestReply);
  }
};
