// Shape of one fire ladder. Pure: a ladder and the ground under it → triangles.
import type { Ladder } from '../drive/climb';
import { addBar, type Point } from './bridge-railing-geometry';

const OUT_M = 0.14;
const HALF_WIDTH_M = 0.28;
const RUNG_EVERY_M = 0.32;
const BRACKET_EVERY_M = 2.4;
/** The rails of a ladder to a flat roof stand this high over the deck, over the parapet, m. */
const HANDHOLD_M = 1.15;
/** The lowest rung over the ground, m. */
const FIRST_RUNG_M = 0.35;

export function ladderGeometry(
  ladder: Ladder,
  ground: number,
): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  const { x, z, nx, nz, top, flat } = ladder;
  /** A point `side` along the wall and `out` from it. */
  const at = (side: number, out: number, y: number): Point => [
    x + nx * out - nz * side,
    y,
    z + nz * out + nx * side,
  ];
  const bar = (a: Point, b: Point, size: number): void => addBar(positions, indices, a, b, size);
  const end = flat ? top + HANDHOLD_M : top;
  for (const side of [-HALF_WIDTH_M, HALF_WIDTH_M]) {
    bar(at(side, OUT_M, ground), at(side, OUT_M, end), 0.06);
    for (let y = ground + 1.2; y < top; y += BRACKET_EVERY_M)
      bar(at(side, -0.05, y), at(side, OUT_M, y), 0.05);
    // The rails bend in over the roof.
    if (flat) bar(at(side, OUT_M, end), at(side, -0.5, end), 0.05);
  }
  for (let y = ground + FIRST_RUNG_M; y <= top + 0.05; y += RUNG_EVERY_M)
    bar(at(-HALF_WIDTH_M, OUT_M, y), at(HALF_WIDTH_M, OUT_M, y), 0.035);
  return { positions, indices };
}
