/// <reference lib="webworker" />
// Plans the yards and paints them, block by block, beside the game.
import { coverGrid, type BlockId, type CoverGrid } from './cover-levels';
import { paintCover, shrink } from './cover-raster';
import { readGrounds, readPlots } from './plan-files';
import type { HouseRow, Patch, Plot, RoadRow, Spot } from './plan-types';
import { PLAN_REACH_M, cellOf, createYardPlanner, type YardPlanner } from './yard-planner';

export interface GroundMapStart {
  type: 'start';
  lean: boolean;
  driveUrl: string;
  /** Files of a new map package; without them the client plans by itself. */
  plotsUrl: string | null;
  groundsUrl: string | null;
  /** Rows of `buildings` with a fence and a gate of the package. */
  fenced: Uint32Array;
  /** See PlannerInput. */
  skipRails: boolean;
}
export type GroundMapRequest = GroundMapStart | ({ type: 'block' } & BlockId);

export interface CoverBlock extends BlockId {
  /** The picture and its smaller copies. */
  cover: Uint8Array[];
  detail: Uint8Array | null;
  /** Milliseconds of planning and of painting. */
  planMs: number;
  paintMs: number;
}
export interface PlanCell {
  cx: number;
  cz: number;
  plots: Plot[];
  spots: Spot[];
}
export type GroundMapReply = { block: CoverBlock; cells: PlanCell[] } | { error: string };

interface DriveFile {
  buildings: HouseRow[];
  regionBuildings?: HouseRow[];
  roads: RoadRow[];
  regionRoads?: RoadRow[];
  cars?: number[][];
}

const json = async (url: string): Promise<unknown> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
};
const optional = (url: string | null): Promise<unknown> =>
  url ? json(url).catch(() => null) : Promise.resolve(null);

async function start(data: GroundMapStart): Promise<{ planner: YardPlanner; grid: CoverGrid }> {
  // The game has just loaded the same file: the browser still holds it.
  const drive = (await (await fetch(data.driveUrl, { cache: 'force-cache' })).json()) as DriveFile;
  const [plots, grounds] = await Promise.all([optional(data.plotsUrl), optional(data.groundsUrl)]);
  const buildings = drive.buildings;
  const planner = createYardPlanner({
    buildings,
    regionBuildings: drive.regionBuildings ?? [],
    roads: drive.roads,
    regionRoads: drive.regionRoads ?? [],
    fenced: new Set(data.fenced),
    plots: plots ? readPlots(plots, buildings) : undefined,
    grounds: readGrounds(grounds),
    cars: drive.cars ?? [],
    skipRails: data.skipRails,
  });
  return { planner, grid: coverGrid(data.lean) };
}

/** Cells whose plots the game has already got. */
const told = new Set<string>();

function drawBlock({ planner, grid }: Awaited<ReturnType<typeof start>>, id: BlockId) {
  const { texelM, blockM } = grid.levels[id.level]!;
  const [x0, z0] = [id.bx * blockM, id.bz * blockM];
  const areas = new Set<Patch>();
  const patches: Patch[][] = [];
  const cells: PlanCell[] = [];
  const began = performance.now();
  const [cx1, cz1] = [cellOf(x0 + blockM + PLAN_REACH_M), cellOf(z0 + blockM + PLAN_REACH_M)];
  for (let cz = cellOf(z0 - PLAN_REACH_M); cz <= cz1; cz++)
    for (let cx = cellOf(x0 - PLAN_REACH_M); cx <= cx1; cx++) {
      const plan = planner.cell(cx, cz);
      for (const patch of plan.areas) areas.add(patch);
      patches.push(plan.patches);
      const key = `${cx},${cz}`;
      if (id.level > 0 || told.has(key)) continue;
      told.add(key);
      cells.push({ cx, cz, plots: plan.plots, spots: plan.spots });
    }
  const planned = performance.now();
  const bytes = grid.blockSide * grid.blockSide * 4;
  const picture = new Uint8Array(bytes);
  const detail = id.level === 0 ? new Uint8Array(bytes) : undefined;
  const target = { x0, z0, side: grid.blockSide, texelM, cover: picture, detail };
  paintCover(areas, target);
  for (const list of patches) paintCover(list, target);
  const cover = [picture, ...shrink(picture, grid.blockSide)];
  const block: CoverBlock = {
    ...id,
    cover,
    detail: detail ?? null,
    planMs: planned - began,
    paintMs: performance.now() - planned,
  };
  return { block, cells };
}

let ready: ReturnType<typeof start> | null = null;

self.onmessage = async ({ data }: MessageEvent<GroundMapRequest>) => {
  try {
    if (data.type === 'start') {
      ready = start(data);
      await ready;
      return;
    }
    if (!ready) throw new Error('The ground map was not started');
    const { level, bx, bz } = data;
    const reply = drawBlock(await ready, { level, bx, bz });
    const { cover, detail } = reply.block;
    const buffers = [...cover, ...(detail ? [detail] : [])].map(({ buffer }) => buffer);
    postMessage(reply satisfies GroundMapReply, buffers as ArrayBuffer[]);
  } catch (error) {
    postMessage({ error: String(error) } satisfies GroundMapReply);
  }
};
