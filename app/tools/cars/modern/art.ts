// Painting on a picture of the car in metres: grilles, seams, badges and livery stay crisp there,
// where thin triangles would shimmer and crack.
import { blank, drawScaled, type Pixels } from '../image';
import { distanceToLine, type Point } from '../picture-tools';

/** Red, green, blue 0…255 and opacity 0…1. */
export type Ink = readonly [number, number, number, number?];

export const DARK: Ink = [16, 17, 20];
export const SEAM: Ink = [10, 12, 16, 0.72];
export const SILVER: Ink = [200, 205, 212];
export const BRIGHT: Ink = [236, 240, 244];
export const GREY: Ink = [52, 54, 58];

const SUPERSAMPLING = 2;

export class Canvas {
  private readonly pixels: Pixels;

  /**
   * `left` and `right`: the metres at the edges of the picture; `top`: the height at its top
   * edge, the bottom edge being the ground.
   */
  constructor(
    readonly width: number,
    readonly heightPx: number,
    readonly left: number,
    readonly right: number,
    readonly top: number,
    ground: readonly [number, number, number],
    alpha: number,
  ) {
    this.pixels = blank(width * SUPERSAMPLING, heightPx * SUPERSAMPLING, [...ground, alpha]);
  }

  /** Where (along, height) lies, as shares of the picture from its top left corner. */
  share(along: number, y: number): [number, number] {
    return [(along - this.left) / (this.right - this.left), 1 - y / this.top];
  }

  private toPixel([along, y]: Point): Point {
    const [u, v] = this.share(along, y);
    return [u * this.pixels.width, v * this.pixels.height];
  }

  private fill(box: readonly Point[], pad: number, ink: Ink, inside: (p: Point) => boolean): void {
    const { width, height, data } = this.pixels;
    const xs = box.map(p => p[0]);
    const ys = box.map(p => p[1]);
    const opacity = ink[3] ?? 1;
    const to = (v: number, max: number): number => Math.min(max, Math.max(0, Math.ceil(v)));
    for (let y = to(Math.min(...ys) - pad - 1, height); y < to(Math.max(...ys) + pad, height); y++)
      for (
        let x = to(Math.min(...xs) - pad - 1, width);
        x < to(Math.max(...xs) + pad, width);
        x++
      ) {
        if (!inside([x + 0.5, y + 0.5])) continue;
        const at = (y * width + x) * 4;
        for (let c = 0; c < 3; c++)
          data[at + c] = data[at + c]! * (1 - opacity) + ink[c]! * opacity;
      }
  }

  poly(points: readonly Point[], ink: Ink): void {
    const corners = points.map(p => this.toPixel(p));
    this.fill(corners, 0, ink, ([x, y]) => {
      let inside = false;
      for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
        const [[xi, yi], [xj, yj]] = [corners[i]!, corners[j]!];
        if (yi > y !== yj > y && x < xi + ((y - yi) / (yj - yi)) * (xj - xi)) inside = !inside;
      }
      return inside;
    });
  }

  rect(x0: number, x1: number, y0: number, y1: number, ink: Ink): void {
    this.poly(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      ink,
    );
  }

  /** A line `width` m thick through the points. */
  line(points: readonly Point[], width: number, ink: Ink): void {
    const path = points.map(p => this.toPixel(p));
    const thick = (width / this.top) * this.pixels.height * 0.5;
    const radius = Math.max(thick, SUPERSAMPLING * 0.6);
    this.fill(path, radius, ink, at =>
      path.slice(1).some((to, i) => distanceToLine(at, path[i]!, to) <= radius),
    );
  }

  ellipse(x: number, y: number, rx: number, ry: number, ink: Ink): void {
    this.poly(
      Array.from({ length: 28 }, (_, i): Point => {
        const angle = (i / 28) * Math.PI * 2;
        return [x + Math.cos(angle) * rx, y + Math.sin(angle) * ry];
      }),
      ink,
    );
  }

  drawInto(target: Pixels, x: number, y: number): void {
    drawScaled(target, this.pixels, x, y, this.width, this.heightPx);
  }
}
