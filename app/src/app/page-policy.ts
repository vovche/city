// Which tiles of the town should be there, and in which order they are fetched. Distances count to
// the rectangle of a tile, never to its middle. Pure.
import type { Quality } from '../render/quality-levels';
import type { TileVariant, WorldChunk } from '../render/world';

export interface PageTile {
  id: string;
  /** World rectangle: x0, z0, x1, z1. */
  bounds: readonly [number, number, number, number];
}

export interface PageReach {
  /** The detailed tile within this distance of the road ahead, kept until `nearKeep`, m. */
  near: number;
  nearKeep: number;
  /** Any tile within this distance of the player, kept until `farKeep`, m. */
  far: number;
  farKeep: number;
}

const reach = (near: number, far: number): PageReach => ({
  near,
  nearKeep: near + 150,
  far,
  farKeep: far + 300,
});
export const PAGE_REACH: Record<Quality, PageReach> = {
  low: reach(300, 1600),
  medium: reach(300, 2400),
  high: reach(700, 4200),
};

/** Half a tile of the town, for a package without rectangles in its manifest, m. */
const HALF_TILE_M = 460;

export const tileBounds = ({ bounds, centre: [x, z] }: WorldChunk): PageTile['bounds'] =>
  bounds ?? [x - HALF_TILE_M, z - HALF_TILE_M, x + HALF_TILE_M, z + HALF_TILE_M];

/** Where the player is and goes. */
export interface PageFocus {
  x: number;
  z: number;
  /** Metres above the ground: from high up the detailed tiles below are far as well. */
  height: number;
  /** m/s over the ground. */
  vx: number;
  vz: number;
  /** Where the camera looks over the ground, unit length or 0, 0. */
  lookX: number;
  lookZ: number;
}

/** The road ahead: this much driving, at most so many metres. */
const AHEAD_S = 12;
const AHEAD_M = 450;
const STEP_M = 50;
/** Tiles the camera sees count as if they lay this much nearer. */
const SEEN_FACTOR = 0.5;
/** Cosine of the half angle that counts as seen, with room for a turn of the head. */
const SEEN_COS = 0.4;
/** A hole in the town within this distance goes before detail for a tile that is there, m. */
const HOLE_FIRST_M = 900;

export function boxDistance([x0, z0, x1, z1]: PageTile['bounds'], x: number, z: number): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
}

/** Distance of a tile to the stretch the player covers next. */
export function roadDistance(bounds: PageTile['bounds'], focus: PageFocus): number {
  const { x, z, vx, vz } = focus;
  const speed = Math.hypot(vx, vz);
  const ahead = Math.min(AHEAD_M, speed * AHEAD_S);
  let best = boxDistance(bounds, x, z);
  for (let at = STEP_M; at <= ahead && best > 0; at += STEP_M)
    best = Math.min(best, boxDistance(bounds, x + (vx / speed) * at, z + (vz / speed) * at));
  return best;
}

function isSeen([x0, z0, x1, z1]: PageTile['bounds'], focus: PageFocus): boolean {
  const { x, z, lookX, lookZ } = focus;
  if (!lookX && !lookZ) return true;
  // The corner of the rectangle that lies deepest in the view decides together with its middle.
  const cx = lookX > 0 ? x1 : x0;
  const cz = lookZ > 0 ? z1 : z0;
  const deep = (px: number, pz: number): boolean => {
    const dx = px - x;
    const dz = pz - z;
    return dx * lookX + dz * lookZ > SEEN_COS * Math.hypot(dx, dz);
  };
  return deep(cx, cz) || deep((x0 + x1) / 2, (z0 + z1) / 2);
}

export interface PageLoad {
  id: string;
  variant: TileVariant;
  /** Smaller goes first. */
  rank: number;
}

export interface PagePlan {
  load: PageLoad[];
  drop: string[];
}

/** The variant a tile should have; `null` when it should not be there. */
export function wantedVariant(
  bounds: PageTile['bounds'],
  now: TileVariant | undefined,
  focus: PageFocus,
  { near, nearKeep, far, farKeep }: PageReach,
): TileVariant | null {
  const away = boxDistance(bounds, focus.x, focus.z);
  if (away > (now ? farKeep : far)) return null;
  const detail = Math.hypot(roadDistance(bounds, focus), focus.height);
  return detail <= (now === 'near' ? nearKeep : near) ? 'near' : 'far';
}

export function planPages(
  tiles: Iterable<PageTile>,
  shown: ReadonlyMap<string, TileVariant>,
  focus: PageFocus,
  reaches: PageReach,
): PagePlan {
  const load: PageLoad[] = [];
  const drop: string[] = [];
  for (const { id, bounds } of tiles) {
    const now = shown.get(id);
    const wanted = wantedVariant(bounds, now, focus, reaches);
    if (wanted === null) {
      if (now) drop.push(id);
      continue;
    }
    if (wanted === now) continue;
    const away = roadDistance(bounds, focus) * (isSeen(bounds, focus) ? SEEN_FACTOR : 1);
    // Falling back to the light tile is housekeeping: it saves memory, nobody waits for it.
    const late = !now ? 0 : wanted === 'near' ? HOLE_FIRST_M * SEEN_FACTOR : farthest;
    load.push({ id, variant: wanted, rank: away + late });
  }
  load.sort((a, b) => a.rank - b.rank);
  return { load, drop };
}
const farthest = 1e5;

/** How far the town goes on in every direction before the first hole, m; `limit` at most. */
export function edgeDistance(
  tiles: Iterable<PageTile>,
  shown: ReadonlyMap<string, TileVariant>,
  x: number,
  z: number,
  limit: number,
): number {
  let edge = limit;
  for (const { id, bounds } of tiles)
    if (!shown.has(id)) edge = Math.min(edge, boxDistance(bounds, x, z));
  return edge;
}

/** Never closer than this, however little memory there is, m. */
const LEAST_FAR_M = 700;
const SHRINK = 0.9;
const GROW = 1.05;
const ROOM = 0.8;

/**
 * The far reach that fits the memory: smaller while the pages take more than `limit` bytes, slowly
 * back to `full` when there is room. What is dropped is always the farthest.
 */
export function fitFar(far: number, full: number, bytes: number, limit: number): number {
  if (bytes > limit) return Math.max(Math.min(LEAST_FAR_M, full), far * SHRINK);
  if (bytes < limit * ROOM) return Math.min(full, far * GROW);
  return far;
}

export const withFar = (reaches: PageReach, far: number): PageReach => ({
  ...reaches,
  far,
  farKeep: far + reaches.farKeep - reaches.far,
});
