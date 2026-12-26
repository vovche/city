// Boxes, plates and floors by the plan's metres: `u` to the right, `v` inwards, `y` up.
import type { Region } from '../cathedral/atlas';
import { createBuilder, type Paint, type Rgb, type Vec } from '../indoor/builder';
import { lightAt } from './light';

export type { Paint, Rgb, Vec };

/** Which way a plate looks. */
export type Look = 'front' | 'back' | 'left' | 'right';

export function createPen(white: Region, light: typeof lightAt = lightAt) {
  const builder = createBuilder<'room'>(white, light, 'room');
  const box = (
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    v0: number,
    v1: number,
    paint: Paint,
  ): void => builder.box([u0, y0, -v1], [u1, y1, -v0], paint, 0.7);
  /** A level rectangle seen from above (or below, for a ceiling). */
  const level = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    y: number,
    paint: Paint,
    up = true,
  ): void => {
    if (up) builder.face([u0, y, -v0], [u1 - u0, 0, 0], [0, 0, v0 - v1], paint, 0.7);
    else builder.face([u0, y, -v1], [u1 - u0, 0, 0], [0, 0, v1 - v0], paint, 1.2);
  };
  /** An upright plate on a wall; `looks` is where one reads it from (front: towards the door). */
  const plate = (
    u: number,
    y: number,
    v: number,
    looks: Look,
    width: number,
    height: number,
    paint: Paint,
  ): void => {
    const [ru, rv] = { front: [1, 0], back: [-1, 0], left: [0, -1], right: [0, 1] }[looks] as [
      number,
      number,
    ];
    builder.face(
      [u - (ru * width) / 2, y - height / 2, -(v - (rv * width) / 2)],
      [ru * width, 0, -rv * width],
      [0, height, 0],
      paint,
      0.7,
    );
  };
  return { builder, box, level, plate };
}

export type Pen = ReturnType<typeof createPen>;
