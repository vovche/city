// Sorts the breakable things of a tile into squares, so that the car asks only about its own few.
// Runs in the worker with the rest of the packing. Pure.
import { PROP_BOX, PROP_BOX_FLOATS, type PageProps } from './page-props';

export const SQUARE_M = 12;

export type PropBounds = PageProps['bounds'];

export const squaresAcross = ([x0, , x1]: PropBounds): number =>
  Math.floor((x1 - x0) / SQUARE_M) + 1;
export const squaresAlong = ([, z0, , z1]: PropBounds): number =>
  Math.floor((z1 - z0) / SQUARE_M) + 1;

/** Things by square: those of square s are `order[starts[s]]` to `order[starts[s + 1] - 1]`. */
export function sortIntoSquares(
  boxes: Float32Array,
  things: number,
): Pick<PageProps, 'bounds' | 'squareStarts' | 'squareOrder'> {
  const xOf = (n: number): number => boxes[n * PROP_BOX_FLOATS + PROP_BOX.x]!;
  const zOf = (n: number): number => boxes[n * PROP_BOX_FLOATS + PROP_BOX.z]!;
  const bounds: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let n = 0; n < things; n++) {
    bounds[0] = Math.min(bounds[0], xOf(n));
    bounds[1] = Math.min(bounds[1], zOf(n));
    bounds[2] = Math.max(bounds[2], xOf(n));
    bounds[3] = Math.max(bounds[3], zOf(n));
  }
  const [x0, z0] = bounds;
  const wide = squaresAcross(bounds);
  const squareOf = (n: number): number =>
    Math.floor((zOf(n) - z0) / SQUARE_M) * wide + Math.floor((xOf(n) - x0) / SQUARE_M);
  const squareStarts = new Uint32Array(wide * squaresAlong(bounds) + 1);
  for (let n = 0; n < things; n++) squareStarts[squareOf(n) + 1]!++;
  for (let s = 1; s < squareStarts.length; s++) squareStarts[s]! += squareStarts[s - 1]!;
  const next = squareStarts.slice();
  const squareOrder = new Uint16Array(things);
  for (let n = 0; n < things; n++) squareOrder[next[squareOf(n)]!++] = n;
  return { bounds, squareStarts, squareOrder };
}
