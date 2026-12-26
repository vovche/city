// The picture of one car modelled in code (both ends, one flank, its plate and two swatches) and
// the placing of the triangles on it.
import { ATLAS_SURFACE } from '../../../src/traffic/car-parts';
import { blank, drawScaled, encodeWebp } from '../image';
import { PLATE_MATERIAL } from '../details';
import type { ModelTriangle } from '../mesh';
import { drawPlate } from '../plate';
import { areaNormal, unit } from '../soup';
import { Canvas } from './art';
import type { Profile } from './loft';
import { drawOwnPlate } from './plate-art';
import { PICTURED } from './soup';
import type { Design } from './types';

const SIZE = { width: 1024, height: 512 };
const SIDE = { x: 0, y: 0, width: 1024, height: 288 };
const FRONT = { x: 0, y: 296, width: 384, height: 216 };
const REAR = { x: 392, y: 296, width: 384, height: 216 };
const PLATE = { x: 784, y: 296, width: 236, height: 53 };
const PAINT_SWATCH = { x: 784, y: 360, width: 48, height: 48 };
const PLAIN_SWATCH = { x: 844, y: 360, width: 48, height: 48 };
/** Half the width the end pictures show, m. */
const END_HALF_M = 1;
/** Faces that look more upwards than this take the bare paint. */
const UPWARD = 0.75;
/** Faces that look more along the car than this take an end picture. */
const ENDWARD = 0.55;

export function atlasFor(design: Design, profile: Profile, gamePlate: string) {
  const alpha = Math.round(ATLAS_SURFACE.plain * 255);
  const { length } = profile.shape;
  const top = profile.height + 0.05;
  const canvas = (box: typeof SIDE, left: number, right: number): Canvas =>
    new Canvas(box.width, box.height, left, right, top, design.paint, alpha);
  const side = canvas(SIDE, 0, length);
  // Looking at the nose, the car's +x is on the left.
  const front = canvas(FRONT, END_HALF_M, -END_HALF_M);
  const rear = canvas(REAR, -END_HALF_M, END_HALF_M);

  const inside = (box: typeof SIDE, u: number, v: number): [number, number] => [
    (box.x + Math.min(1, Math.max(0, u)) * box.width) / SIZE.width,
    (box.y + Math.min(1, Math.max(0, v)) * box.height) / SIZE.height,
  ];

  /** Sets where on the picture every corner of the triangle lies. */
  function place(triangle: ModelTriangle): ModelTriangle {
    const n = unit(areaNormal(triangle));
    const corners = triangle.corners.map(corner => {
      const [x, y, z] = corner.p;
      let uv: [number, number];
      if (triangle.material === PLATE_MATERIAL) uv = inside(PLATE, corner.uv[0], 1 - corner.uv[1]);
      else if (triangle.material !== PICTURED) uv = inside(PLAIN_SWATCH, 0.5, 0.5);
      else if (n[1] > UPWARD) uv = inside(PAINT_SWATCH, 0.5, 0.5);
      else if (Math.abs(n[2]) > ENDWARD)
        uv = inside(n[2] < 0 ? FRONT : REAR, ...(n[2] < 0 ? front : rear).share(x, y));
      else uv = inside(SIDE, ...side.share(z + length / 2, y));
      return { ...corner, uv };
    });
    return { ...triangle, corners: corners as ModelTriangle['corners'] };
  }

  function encode(): Uint8Array {
    const pixels = blank(SIZE.width, SIZE.height, [...design.paint, alpha]);
    side.drawInto(pixels, SIDE.x, SIDE.y);
    front.drawInto(pixels, FRONT.x, FRONT.y);
    rear.drawInto(pixels, REAR.x, REAR.y);
    const picture = design.ownPlate
      ? drawOwnPlate(design.ownPlate, alpha)
      : drawPlate(gamePlate, alpha);
    drawScaled(pixels, picture, PLATE.x, PLATE.y, PLATE.width, PLATE.height);
    const plain = blank(1, 1, [255, 255, 255, alpha]);
    drawScaled(pixels, plain, PLAIN_SWATCH.x, PLAIN_SWATCH.y, 48, 48);
    return encodeWebp(pixels);
  }

  return { side, front, rear, place, encode };
}
