// Laying a flat rectangle of the page over four points of the picture, and how loud the hall is.
// Pure.

export type Point = readonly [number, number];

/**
 * The CSS `matrix3d` that takes a `width` × `height` box at the page's (0, 0) onto the quad
 * top left, top right, bottom right, bottom left; null for a degenerate quad.
 */
export function quadMatrix(
  width: number,
  height: number,
  [p0, p1, p2, p3]: readonly [Point, Point, Point, Point],
): number[] | null {
  const dx1 = p1[0] - p2[0];
  const dx2 = p3[0] - p2[0];
  const dy1 = p1[1] - p2[1];
  const dy2 = p3[1] - p2[1];
  const sx = p0[0] - p1[0] + p2[0] - p3[0];
  const sy = p0[1] - p1[1] + p2[1] - p3[1];
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) return null;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const a = p1[0] - p0[0] + g * p1[0];
  const b = p3[0] - p0[0] + h * p3[0];
  const d = p1[1] - p0[1] + g * p1[1];
  const e = p3[1] - p0[1] + h * p3[1];
  // Column by column, as CSS wants it.
  return [
    a / width, d / width, 0, g / width,
    b / height, e / height, 0, h / height,
    0, 0, 1, 0,
    p0[0], p0[1], 0, 1,
  ]; // prettier-ignore
}

const FULL_WITHIN_M = 8;
const FAR_M = 22;
const FAR_SHARE = 0.55;

/** The player's volume, 0..100: the game's volume, quieter towards the back of the hall. */
export function hallVolume(volume: number, muted: boolean, metres: number): number {
  if (muted) return 0;
  const t = Math.min(1, Math.max(0, (metres - FULL_WITHIN_M) / (FAR_M - FULL_WITHIN_M)));
  return Math.round(100 * Math.min(1, Math.max(0, volume)) * (1 - t * (1 - FAR_SHARE)));
}
