// What the drawn pictures of the bus and the minibus share: a pen, the colours of the parts and the
// rule that turns those colours into atlas surfaces.
import type { Pixels } from './image';
import type { Rgb, TexelKind } from './recipes';

export type Point = readonly [x: number, y: number];
export type Box = readonly [left: number, top: number, right: number, bottom: number];
export type Spot = readonly [x: number, y: number, radius: number];

/** Grey sheet becomes lacquer; a lens is tinted enough not to be taken for sheet. */
export const SHEET: Rgb = [232, 232, 232];
export const LINE: Rgb = [70, 70, 72];
export const RUBBER: Rgb = [24, 24, 25];
export const ORANGE: Rgb = [255, 168, 40];
export const RED: Rgb = [190, 16, 14];
export const LENS: Rgb = [178, 208, 230];
/** Marks glass for `classifyDrawn`: nothing else in the pictures is this blue. */
const GLASS_MARK: Rgb = [16, 26, 60];

export interface Pen {
  /** A box with round corners. */
  box(box: Box, radius: number, colour: Rgb): void;
  polygon(points: readonly Point[], colour: Rgb): void;
  line(points: readonly Point[], width: number, colour: Rgb): void;
  /** A round lamp with a rim of rubber. */
  round(spot: Spot, colour: Rgb, rim?: number): void;
  /** A box of glass, darker towards its bottom, in a rubber frame. */
  window(box: Box, radius: number, frame: number): void;
  /** Glass of any shape without a frame. */
  glass(points: readonly Point[]): void;
}

/** A pen for a picture whose shapes are given in units of a `view` wide drawing. */
export function penFor(picture: Pixels, view: number): Pen {
  const unit = picture.width / view;

  /** Fills the texels of a rectangle whose middles are `inside`; `down` runs 0…1 from its top. */
  function fill(
    [left, top, right, bottom]: Box,
    inside: (x: number, y: number) => boolean,
    colour: (down: number) => readonly number[],
  ): void {
    const last = (value: number, limit: number): number => Math.min(limit, Math.round(value));
    const [x1, y1] = [last(right * unit, picture.width), last(bottom * unit, picture.height)];
    for (let row = Math.max(0, Math.round(top * unit)); row < y1; row++)
      for (let column = Math.max(0, Math.round(left * unit)); column < x1; column++) {
        const [x, y] = [(column + 0.5) / unit, (row + 0.5) / unit];
        if (inside(x, y))
          picture.data.set(colour((y - top) / (bottom - top)), (row * picture.width + column) * 4);
      }
  }

  const roundBox =
    ([left, top, right, bottom]: Box, radius: number) =>
    (x: number, y: number): boolean => {
      const dx = Math.max(left + radius - x, x - right + radius, 0);
      const dy = Math.max(top + radius - y, y - bottom + radius, 0);
      return dx * dx + dy * dy <= radius * radius;
    };
  const boundsOf = (points: readonly Point[], margin: number): Box => {
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    return [
      Math.min(...xs) - margin,
      Math.min(...ys) - margin,
      Math.max(...xs) + margin,
      Math.max(...ys) + margin,
    ];
  };
  const within =
    (points: readonly Point[]) =>
    (x: number, y: number): boolean =>
      points.reduce((odd, [ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length]!;
        const crossed = ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax);
        return crossed ? !odd : odd;
      }, false);
  const shade = (down: number): number[] => GLASS_MARK.map(v => v * (1.05 - 0.4 * down));

  const pen: Pen = {
    box: (box, radius, colour) => fill(box, roundBox(box, radius), () => colour),
    polygon: (points, colour) => fill(boundsOf(points, 0), within(points), () => colour),
    line(points, width, colour) {
      for (let i = 1; i < points.length; i++) {
        const ends = [points[i - 1]!, points[i]!] as const;
        const near = (x: number, y: number): boolean =>
          distanceToLine([x, y], ...ends) <= width / 2;
        fill(boundsOf(ends, width / 2), near, () => colour);
      }
    },
    round([x, y, r], colour, rim = 0) {
      if (rim > 0) pen.round([x, y, r + rim], RUBBER);
      pen.box([x - r, y - r, x + r, y + r], r, colour);
    },
    window(box, radius, frame) {
      const [left, top, right, bottom] = box;
      pen.box([left - frame, top - frame, right + frame, bottom + frame], radius + frame, RUBBER);
      fill(box, roundBox(box, radius), shade);
    },
    glass: points => fill(boundsOf(points, 0), within(points), shade),
  };
  return pen;
}

export function distanceToLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const along = Math.min(1, Math.max(0, t));
  return Math.hypot(x - ax - dx * along, y - ay - dy * along);
}

/** What a texel of a drawn picture is, by its colour. */
export function classifyDrawn(r: number, g: number, b: number): TexelKind {
  if (b > 24 && b > r * 2 && b > g * 1.6) return { surface: 'glass', level: b / 700 };
  const max = Math.max(r, g, b);
  const grey = max - Math.min(r, g, b) < max * 0.14;
  return grey && max > 120
    ? { surface: 'paint', level: Math.min(1, 0.25 + (max / 225) * 0.72) }
    : { surface: 'plain' };
}
