// The cells around the player that a ring of plants draws in this frame, nearest first. Runs every
// frame: no allocations. Pure.
import type { CullView } from '../city/page-cull';
import { BLOCK_M, type GroundWindow } from './ground-window';

/** Plants reach this high above the middle of their block, m. */
const TALL_M = 2.5;

export interface CellRing {
  readonly cellM: number;
  /** x and z of the chosen cells. */
  readonly cells: Int16Array;
  count: number;
  /** Fills `cells`; `reachM` may be less than the ring was made for. */
  choose(view: CullView, window: Pick<GroundWindow, 'isGreen' | 'heightOf'>, reachM: number): void;
}

export function createCellRing(cellM: number, reachM: number): CellRing {
  const steps = Math.ceil(reachM / cellM) + 1;
  const list: { x: number; z: number; nearest: number }[] = [];
  for (let z = -steps; z <= steps; z++)
    for (let x = -steps; x <= steps; x++) {
      // The eye may stand anywhere in its own cell.
      const nearest =
        Math.hypot(Math.max(0, Math.abs(x) - 1), Math.max(0, Math.abs(z) - 1)) * cellM;
      if (nearest < reachM) list.push({ x, z, nearest });
    }
  list.sort((a, b) => a.nearest - b.nearest || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const offsets = Int16Array.from(list.flatMap(({ x, z }) => [x, z]));
  const nearest = Float32Array.from(list, cell => cell.nearest);
  const cells = new Int16Array(offsets.length);
  const lengths = new Float64Array(4);
  const perBlock = BLOCK_M / cellM;
  const radius = cellM * Math.SQRT1_2 + TALL_M / 2;

  return {
    cellM,
    cells,
    count: 0,
    choose({ eye, planes }, window, reach) {
      this.count = 0;
      const ex = Math.floor(eye[0]! / cellM);
      const ez = Math.floor(eye[2]! / cellM);
      for (let p = 0; p < 4; p++)
        lengths[p] = Math.hypot(planes[p * 4]!, planes[p * 4 + 1]!, planes[p * 4 + 2]!);
      for (let i = 0; i < nearest.length && nearest[i]! < reach; i++) {
        const x = ex + offsets[i * 2]!;
        const z = ez + offsets[i * 2 + 1]!;
        const bx = Math.floor(x / perBlock);
        const bz = Math.floor(z / perBlock);
        if (!window.isGreen(bx, bz)) continue;
        const height = window.heightOf(bx, bz) + TALL_M / 2;
        if (Math.abs(height - eye[1]!) > reach) continue;
        let seen = true;
        for (let p = 0; p < 4 && seen; p++) {
          const o = p * 4;
          const side =
            planes[o]! * (x + 0.5) * cellM +
            planes[o + 1]! * height +
            planes[o + 2]! * (z + 0.5) * cellM +
            planes[o + 3]!;
          seen = side > -radius * lengths[p]!;
        }
        if (!seen) continue;
        cells[this.count * 2] = x;
        cells[this.count * 2 + 1] = z;
        this.count++;
      }
    },
  };
}
