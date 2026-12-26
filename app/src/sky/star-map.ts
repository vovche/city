// The stars over the horizon as a texture the sky shader reads once a pixel: the six faces of a
// cube, each cell with at most one star. Red and green: its place from the cell corner, blue: its
// light, alpha: its colour. Pure; `real-sky-glsl.ts` reads it.
import type { Direction } from './astronomy';

/** Cells along a face: 0.45 degree in the middle of it. */
export const FACE_CELLS = 256;
export const FACES_ACROSS = 3;
export const MAP_WIDTH = FACE_CELLS * FACES_ACROSS;
export const MAP_HEIGHT = FACE_CELLS * 2;
/** Offsets are stored from `-1` to `2` cells: a star is written into the cells it spills into. */
export const OFFSET_FROM = -1;
export const OFFSET_SPAN = 3;
/** Byte 255 of the blue channel. */
export const LIGHT_FULL = 2;
export const COLOUR_FROM = -0.4;
export const COLOUR_SPAN = 2.4;
/** Radius of the biggest drawn star, radians. */
const REACH = 0.004;

export interface MapStar {
  direction: Direction;
  magnitude: number;
  colour: number;
}

/** Light of a star in the sky of the game: the faintest still seen, the brightest not glaring. */
export const starLight = (magnitude: number): number =>
  Math.min(2.1 * 10 ** (-0.18 * magnitude), LIGHT_FULL);

/** Face 0..5 (+x -x +y -y +z -z) and place on it, -1..1. */
export function onFace(face: number, [x, y, z]: Direction): [number, number] | null {
  const axis = face >> 1;
  const major = [x, y, z][axis]! * (face & 1 ? -1 : 1);
  if (major <= 0) return null;
  const [a, b] = axis === 0 ? [z, y] : axis === 1 ? [x, z] : [x, y];
  return [a / major, b / major];
}

export function faceOf([x, y, z]: Direction): number {
  const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  if (ax >= ay && ax >= az) return x > 0 ? 0 : 1;
  if (ay >= az) return y > 0 ? 2 : 3;
  return z > 0 ? 4 : 5;
}

/** Index of the texel of a direction. */
export function cellOf(direction: Direction): { face: number; column: number; row: number } {
  const face = faceOf(direction);
  const [u, v] = onFace(face, direction)!;
  const cell = (value: number): number =>
    Math.min(Math.max(Math.floor(((value + 1) / 2) * FACE_CELLS), 0), FACE_CELLS - 1);
  return { face, column: cell(u), row: cell(v) };
}

export const texelAt = (face: number, column: number, row: number): number =>
  (Math.floor(face / FACES_ACROSS) * FACE_CELLS + row) * MAP_WIDTH +
  (face % FACES_ACROSS) * FACE_CELLS +
  column;

const byte = (share: number): number => Math.round(Math.min(Math.max(share, 0), 1) * 255);

/** The point itself and eight around it, `REACH` away. */
function around([x, y, z]: Direction): Direction[] {
  const level = Math.hypot(x, z) || 1;
  const right = [z / level, 0, -x / level] as const;
  const up = [(-x * y) / level, level, (-z * y) / level] as const;
  const steps = [0, -1, 1];
  return steps.flatMap(i =>
    steps.map(
      j =>
        [0, 1, 2].map(
          k => [x, y, z][k]! + REACH * (i * right[k]! + j * up[k]!),
        ) as unknown as Direction,
    ),
  );
}

/** `stars` brightest first; those under the horizon are left out. RGBA8. */
export function buildStarMap(stars: readonly MapStar[]): Uint8Array {
  const map = new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4);
  const above = stars.filter(star => star.direction[1] > 0);
  const write = ({ direction, magnitude, colour }: MapStar, point: Direction): void => {
    const { face, column, row } = cellOf(point);
    const at = texelAt(face, column, row) * 4;
    const place = onFace(face, direction);
    if (map[at + 2] || !place) return;
    const offset = (value: number, cell: number): number =>
      byte((((value + 1) / 2) * FACE_CELLS - cell - OFFSET_FROM) / OFFSET_SPAN);
    map.set(
      [
        offset(place[0], column),
        offset(place[1], row),
        byte(starLight(magnitude) / LIGHT_FULL),
        byte((colour - COLOUR_FROM) / COLOUR_SPAN),
      ],
      at,
    );
  };
  // Every star first in its own cell, then in the free cells it spills into.
  for (const star of above) write(star, star.direction);
  for (const star of above) for (const point of around(star.direction)) write(star, point);
  return map;
}
