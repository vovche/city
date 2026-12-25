// Small drawing helpers over the shared builder: coloured boxes, upright pictures, signs.
import type { Region } from '../cathedral/atlas';
import { createBuilder, cross, type Paint, type Rgb, type Vec } from '../indoor/builder';
import { lightAt, zoneAt, type Zone } from './light';

export type { Paint, Rgb, Vec };

export function createPen(white: Region) {
  const builder = createBuilder<Zone>(white, lightAt, 'h0');
  const at = (u: number, y: number, v: number): void => builder.room(zoneAt(u, y, v));
  /** A box by its corners, lit by the room its middle is in; `under` adds the bottom. */
  const box = (lo: Vec, hi: Vec, paint: Paint, under = false): void => {
    at((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2);
    builder.box(lo, hi, paint, 2.5);
    if (under && lo[1] <= 2.5)
      builder.face(lo, [hi[0] - lo[0], 0, 0], [0, 0, hi[2] - lo[2]], paint, 2.5);
  };
  /** An upright rectangle centred at `c`, seen from the side `n` points to; text reads right. */
  const panel = (c: Vec, n: Vec, width: number, height: number, paint: Paint): void => {
    at(c[0] + n[0] * 0.3, c[1] - height / 2, c[2] + n[2] * 0.3);
    const right = cross([0, 1, 0], n);
    builder.face(
      [c[0] - (right[0] * width) / 2, c[1] - height / 2, c[2] - (right[2] * width) / 2],
      [right[0] * width, 0, right[2] * width],
      [0, height, 0],
      paint,
      1.2,
    );
  };
  /** A level rectangle, seen from above or below, its picture repeated every `tile` metres. */
  const level = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    y: number,
    up: boolean,
    paint: Paint,
    tile = 2,
  ): void => {
    for (let u = u0; u < u1 - 0.01; u += tile)
      for (let v = v0; v < v1 - 0.01; v += tile) {
        const w = Math.min(tile, u1 - u);
        const d = Math.min(tile, v1 - v);
        at(u + w / 2, up ? y : y - 0.5, v + d / 2);
        if (up) builder.face([u, y, v + d], [w, 0, 0], [0, 0, -d], paint, 1);
        else builder.face([u, y, v], [w, 0, 0], [0, 0, d], paint, 1.5);
      }
  };
  return { builder, box, panel, level };
}

export type Pen = ReturnType<typeof createPen>;
