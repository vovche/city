/** Camera-local weeds, road wear and (meadow.ts) dense grass over the streamed city. See detail-field.ts for placement. */
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from '../quality-levels';
import type { LoadedWorld } from '../world';
import { createDetailBatches, type Patch } from './detail-batches';
import { PATCH_M, patchKey, samplePatch, type TileIndex } from './detail-field';
import { indexTile, overlaps, scanTiles, tilesRemoved, type Tile } from './detail-tiles';
import { createMeadow } from './meadow';
import type { CityArt } from './textures';

const PROFILE: Record<Quality, { radius: number; keep: number }> = {
  low: { radius: 35, keep: 0.35 },
  medium: { radius: 55, keep: 0.6 },
  high: { radius: 120, keep: 1 },
};
const BUDGET_MS = 1.5;
const RESCAN_MS = 250;
/** Recommit after the camera has moved this far. */
const MOVE_M = 3;
/** Indexing and sampling reach this many patches beyond the view radius. */
const REACH_MARGIN_PATCHES = 0.75;

export function createCityDetails(
  scene: Scene,
  art: CityArt,
  getWorld: () => LoadedWorld | null,
  options: { budgetMs?: number } = {},
): { dispose(): void } {
  const budget = options.budgetMs ?? BUDGET_MS;
  const tiles = new Map<string, Tile>();
  const patches = new Map<number, Patch>();
  const batches = createDetailBatches(scene, art);
  const meadow = createMeadow(scene);
  let job: { tile: Tile; index: TileIndex; steps: Generator<void> } | undefined;
  let world: LoadedWorld | null = null;
  let revision = '';
  let scanned = 0;
  let quality = art.quality;
  let committed: { x: number; z: number } | undefined;
  let dirty = true;

  /** Removed geometry takes its details with it immediately. */
  function forget(tile: Tile) {
    if (job?.tile === tile) job = undefined;
    for (const key of tile.keys) {
      if (patches.delete(key)) dirty = true;
      meadow.replant(key);
    }
  }

  function clear() {
    job = undefined;
    tiles.clear();
    patches.clear();
    batches.clear();
    meadow.clear();
    revision = '';
    committed = undefined;
  }

  function update() {
    const current = getWorld();
    if (current !== world) clear();
    world = current;
    const camera = scene.activeCamera;
    if (!current || !camera) return;
    const now = performance.now();
    const stamp = `${current.meshRevision}/${current.outdoorRevision}`;
    if (stamp !== revision || now - scanned > RESCAN_MS || tilesRemoved(tiles, current)) {
      revision = stamp;
      scanned = now;
      if (scanTiles(tiles, current, forget)) dirty = true;
    }
    if (quality !== art.quality) {
      quality = art.quality;
      dirty = true;
    }
    const { x, z } = camera.globalPosition;
    const reach = PROFILE[quality].radius + PATCH_M * REACH_MARGIN_PATCHES;
    const moved = !committed || Math.hypot(x - committed.x, z - committed.z) > MOVE_M;
    const inWindow = (t: Tile) => overlaps(t.bounds, x - reach, z - reach, x + reach, z + reach);
    const deadline = now + budget;

    // 1. Index the tiles around the camera, one at a time.
    do {
      if (job && !inWindow(job.tile)) job = undefined;
      if (!job) {
        let tile: Tile | undefined;
        for (const t of tiles.values())
          if (!t.index && inWindow(t)) {
            tile = t;
            break;
          }
        if (!tile) break;
        const index: TileIndex = { soups: [], buckets: new Map() };
        job = { tile, index, steps: indexTile(tile, index) };
      }
      if (job.steps.next().done) {
        job.tile.index = job.index;
        // Its squares were hidden while it was pending; resample them with its geometry.
        for (const key of job.index.buckets.keys()) {
          job.tile.keys.add(key);
          patches.delete(key);
          meadow.replant(key);
        }
        job = undefined;
        dirty = true;
      }
    } while (performance.now() < deadline);

    // Memory follows the camera.
    for (const tile of tiles.values()) if (tile.index && !inWindow(tile)) tile.index = undefined;

    // 2. Sample missing patches, nearest first. Squares no tile covers stay unsampled until one
    // arrives there; they are most of the window at a map edge, so they are left out of the sort.
    const indexed: TileIndex[] = [];
    for (const tile of tiles.values()) if (tile.index) indexed.push(tile.index);
    const wanted: [distance: number, px: number, pz: number][] = [];
    const n = Math.ceil(reach / PATCH_M);
    const cx = Math.floor(x / PATCH_M),
      cz = Math.floor(z / PATCH_M);
    for (let px = cx - n; px <= cx + n; px++)
      for (let pz = cz - n; pz <= cz + n; pz++) {
        const d = Math.hypot((px + 0.5) * PATCH_M - x, (pz + 0.5) * PATCH_M - z);
        const key = patchKey(px, pz);
        if (d <= reach && !patches.has(key) && indexed.some(t => t.buckets.has(key)))
          wanted.push([d, px, pz]);
      }
    if (wanted.length) {
      wanted.sort((a, b) => a[0] - b[0]);
      for (const [, px, pz] of wanted) {
        const items = samplePatch(indexed, px, pz);
        if (items.length) dirty = true;
        patches.set(patchKey(px, pz), { px, pz, items });
        if (performance.now() >= deadline) break;
      }
    }
    for (const [key, { px, pz }] of patches) {
      if (Math.hypot((px + 0.5) * PATCH_M - x, (pz + 0.5) * PATCH_M - z) <= reach + PATCH_M)
        continue;
      patches.delete(key);
    }
    if (dirty || moved) {
      const pending = [...tiles.values()].filter(tile => !tile.index && inWindow(tile));
      batches.commit(x, z, PROFILE[quality], patches, pending);
      committed = { x, z };
      dirty = false;
    }

    // 3. The dense grass takes what is left of the budget, once the ground is known.
    if (!job) meadow.update(indexed, camera.globalPosition, quality, deadline);
  }

  const observer = scene.onBeforeRenderObservable.add(update);
  const onDispose = scene.onDisposeObservable.addOnce(dispose);
  function dispose() {
    scene.onBeforeRenderObservable.remove(observer);
    scene.onDisposeObservable.remove(onDispose);
    clear();
    meadow.dispose();
    world = null;
  }
  return { dispose };
}
