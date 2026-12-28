/// <reference lib="webworker" />
// Everything about the water that takes longer than a frame: the map of its shores, tile by tile,
// and the heights that it mirrors.
import { terrainHeight, type TerrainGrid } from '../../../drive/city-collision';
import type { PreparedSurface } from '../../../drive/surface-arrays';
import { parseHeightfieldMeta } from '../../city-heightfield';
import { createGroundHeights } from './drawn-ground';
import { planPlants, type PlantPatch } from './plant-planner';
import { createShoreField, type ShoreField, type ShoreRect } from './shore-field';
import { TOPS_RANGE_M } from './shore-glsl';
import type { TileHeights } from './water-parts';
import { drawTops, topsOfTreesFile, topsOfVegetation, type TreeTops } from './tree-tops';

export type WaterRequest =
  | {
      kind: 'start';
      /** Root of the map package. */
      root: string;
      terrain: TerrainGrid;
      /** File of the plants, or null where the water does not mirror them. */
      plants: string | null;
    }
  | { kind: 'tops'; tops: TreeTops | null }
  | {
      kind: 'tile';
      id: string;
      water: PreparedSurface | null;
      heights: TileHeights | null;
      exact: boolean;
    };

/** Texels of the shore map: distance and top, interleaved. */
export interface ShorePatch {
  kind: 'patch';
  rect: ShoreRect;
  texels: Uint8Array;
}
/** Squares of the shore with everything that grows there, instead of what was there. */
export interface PlantsReply {
  kind: 'plants';
  patches: PlantPatch[];
}
export type WaterReply = ShorePatch | PlantsReply | { kind: 'problem'; message: string };

/** Rows of the map sent at a time, so that no upload holds up a frame. */
const STRIP_ROWS = 256;

const drawnGround = createGroundHeights();
let ready: Promise<{ field: ShoreField; tops: Uint8Array | null }>;
// One start message, followed by one set of crowns or null to read the file here.
let supply: ((tops: TreeTops | null) => void) | undefined;

const answer = (reply: WaterReply, buffers: ArrayBuffer[] = []): void =>
  postMessage(reply, buffers);

function send(rect: ShoreRect, field: ShoreField, tops: Uint8Array | null): void {
  const { size } = field.grid;
  const texels = new Uint8Array(rect.width * rect.height * 2);
  for (let iz = 0, o = 0; iz < rect.height; iz++)
    for (let ix = 0; ix < rect.width; ix++) {
      const at = (rect.z + iz) * size + rect.x + ix;
      texels[o++] = field.bytes[at]!;
      texels[o++] = tops ? tops[at]! : 0;
    }
  answer({ kind: 'patch', rect, texels }, [texels.buffer]);
}

/** After a tile: the shore it changed, and what grows there. */
function tell(rect: ShoreRect, field: ShoreField, tops: Uint8Array | null): void {
  send(rect, field, tops);
  const patches = planPlants(field, rect, drawnGround.at);
  answer(
    { kind: 'plants', patches },
    patches.flatMap(({ plants, floaters }) => [plants, floaters.buffer as ArrayBuffer]),
  );
}

async function readPixels(url: string, size: number): Promise<Uint8ClampedArray> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const bitmap = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas in the worker');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, size, size).data;
}

async function readTrees(
  url: string,
  groundAt: (x: number, z: number) => number,
): Promise<TreeTops> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return url.includes('.bin')
    ? topsOfVegetation(await response.arrayBuffer(), groundAt)
    : topsOfTreesFile(await response.json());
}

async function start(root: string, terrain: TerrainGrid, plants: string | null) {
  const shared = new Promise<TreeTops | null>(resolve => {
    supply = resolve;
  });
  const response = await fetch(`${root}/heightfield.json`);
  const raw: unknown = await response.json();
  const meta = parseHeightfieldMeta(raw);
  if (!meta) throw new Error('heightfield.json');
  const groundAt = (x: number, z: number): number => terrainHeight(terrain, x, z);
  /** The map itself knows the distance to the shore: blue channel, see shore-field.ts. */
  const given = (raw as { shoreDistance?: boolean }).shoreDistance === true;
  const grid = { x0: meta.x0, z0: meta.z0, size: meta.size, texelM: meta.width / meta.size };
  let tops: Uint8Array | null = null;
  let bytes: Uint8Array | null = null;
  if (plants || given) {
    const heights = await readPixels(`${root}/${meta.image}`, meta.size);
    if (given) bytes = Uint8Array.from({ length: meta.size ** 2 }, (_, i) => heights[i * 4 + 2]!);
    if (plants) {
      const trees =
        (await shared) ??
        (await readTrees(plants, groundAt).catch((error: unknown) => {
          answer({ kind: 'problem', message: String(error) });
          return new Float32Array(0);
        }));
      tops = drawTops(meta, heights, trees, TOPS_RANGE_M);
    }
  }
  const field = createShoreField(grid, drawnGround.at, bytes);
  if (tops || given)
    for (let z = 0; z < meta.size; z += STRIP_ROWS)
      send({ x: 0, z, width: meta.size, height: Math.min(STRIP_ROWS, meta.size - z) }, field, tops);
  return { field, tops };
}

self.onmessage = async ({ data }: MessageEvent<WaterRequest>) => {
  try {
    if (data.kind === 'start') {
      ready = start(data.root, data.terrain, data.plants);
      await ready;
      return;
    }
    if (data.kind === 'tops') {
      supply?.(data.tops);
      supply = undefined;
      return;
    }
    const { field, tops } = await ready;
    const { id, water, heights, exact } = data;
    const news = heights && drawnGround.set(id, heights, exact) ? heights : null;
    const rect = field.addTile(id, water);
    if (rect) tell(rect, field, tops);
    if (news) {
      const { x0, z0, stepM, side } = news;
      const reach = stepM * (side - 1);
      const bounds = { minX: x0, minZ: z0, maxX: x0 + reach, maxZ: z0 + reach };
      for (const changed of field.redraw(bounds, rect && id)) tell(changed, field, tops);
    }
  } catch (error) {
    answer({ kind: 'problem', message: error instanceof Error ? error.message : String(error) });
  }
};
