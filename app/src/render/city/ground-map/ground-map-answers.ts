// Answers of the ground map on the CPU: what lies at a place, whose yard is near. Keeps the
// pictures of the finest level and the plans the worker has sent.
import { TURN_STEPS, unpackKinds } from './cover-kinds';
import { BLOCKS, slotOf, type CoverGrid } from './cover-levels';
import type { CoverBlock, PlanCell } from './ground-map-worker';
import type { Plot, Spot } from './plan-types';
import { PLAN_REACH_M, cellOf } from './yard-planner';

/** Shares 0..1 of what covers a place; the rest is grass. */
export interface CoverSample {
  earth: number;
  bed: number;
  hard: number;
  /** In a bed: share the leaves of the crop hide. On earth: share of sand in it. */
  leaf: number;
  /** cover-kinds.ts */
  crop: number;
  earthKind: number;
  hardKind: number;
  /** Direction across the rows, radians from x towards z. */
  turn: number;
  /** 0-255, the same all over a bed. */
  seed: number;
}

export const emptySample = (): CoverSample => ({
  earth: 0,
  bed: 0,
  hard: 0,
  leaf: 0,
  crop: 0,
  earthKind: 0,
  hardKind: 0,
  turn: 0,
  seed: 0,
});

/** Hears of a rectangle x0, z0, x1, z1. */
export type BlockListener = (x0: number, z0: number, x1: number, z1: number) => void;

export interface GroundAnswers {
  /** Writes what covers a place into `out`; false where the fine map is not loaded. */
  coverAtPoint(x: number, z: number, out: CoverSample): boolean;
  /** Yards and things within the radius around a place, of the plans that are there. */
  plotsNear(x: number, z: number, radius: number): Plot[];
  spotsNear(x: number, z: number, radius: number): Spot[];
  /** Hears of every rectangle that `coverAtPoint` knows from now on, and at once of those it knows. */
  onBlock(listener: BlockListener): void;
}

export interface AnswerStore extends GroundAnswers {
  addCells(cells: readonly PlanCell[]): void;
  /** A block of the finest level is there, or its slot will hold another one. */
  keep(block: CoverBlock): void;
  forget(slot: number): void;
}

const near = (place: { x: number; z: number }, x: number, z: number, radius: number): boolean =>
  (place.x - x) ** 2 + (place.z - z) ** 2 <= radius * radius;

export function createAnswers({ levels, blockSide }: CoverGrid): AnswerStore {
  const { blockM, texelM } = levels[0]!;
  const kept = new Array<CoverBlock | undefined>(BLOCKS * BLOCKS);
  const cells = new Map<string, PlanCell>();
  const listeners: BlockListener[] = [];

  const tell = (listener: BlockListener, { bx, bz }: CoverBlock): void =>
    listener(bx * blockM, bz * blockM, (bx + 1) * blockM, (bz + 1) * blockM);

  /** Cells that may own something within the radius: a yard reaches out of the cell of its house. */
  function cellsNear(x: number, z: number, radius: number): PlanCell[] {
    const found: PlanCell[] = [];
    const reach = radius + PLAN_REACH_M;
    for (let cz = cellOf(z - reach); cz <= cellOf(z + reach); cz++)
      for (let cx = cellOf(x - reach); cx <= cellOf(x + reach); cx++) {
        const cell = cells.get(`${cx},${cz}`);
        if (cell) found.push(cell);
      }
    return found;
  }

  return {
    addCells(list) {
      for (const cell of list) cells.set(`${cell.cx},${cell.cz}`, cell);
    },
    keep(block) {
      kept[slotOf(block.bx, block.bz)] = block;
      for (const listener of listeners) tell(listener, block);
    },
    forget(slot) {
      kept[slot] = undefined;
    },
    coverAtPoint(x, z, out) {
      const bx = Math.floor(x / blockM);
      const bz = Math.floor(z / blockM);
      const block = kept[slotOf(bx, bz)];
      if (!block || block.bx !== bx || block.bz !== bz) return false;
      const i = Math.min(blockSide - 1, Math.floor((x - bx * blockM) / texelM));
      const j = Math.min(blockSide - 1, Math.floor((z - bz * blockM) / texelM));
      const o = (j * blockSide + i) * 4;
      const cover = block.cover[0]!;
      const detail = block.detail!;
      const kinds = unpackKinds(detail[o]!);
      out.earth = cover[o]! / 255;
      out.bed = cover[o + 1]! / 255;
      out.hard = cover[o + 2]! / 255;
      out.leaf = cover[o + 3]! / 255;
      out.crop = kinds.crop;
      out.earthKind = kinds.earth;
      out.hardKind = kinds.hard;
      out.turn = (detail[o + 1]! / TURN_STEPS) * Math.PI;
      out.seed = detail[o + 2]!;
      return true;
    },
    plotsNear: (x, z, radius) =>
      cellsNear(x, z, radius).flatMap(({ plots }) => plots.filter(p => near(p, x, z, radius))),
    spotsNear: (x, z, radius) =>
      cellsNear(x, z, radius).flatMap(({ spots }) => spots.filter(p => near(p, x, z, radius))),
    onBlock(listener) {
      listeners.push(listener);
      for (const block of kept) if (block) tell(listener, block);
    },
  };
}
