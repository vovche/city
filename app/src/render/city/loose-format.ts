// A corner of something that comes loose: the bytes of a page vertex (page-format.ts), but the place
// counts from the middle of its own thing or body and the key is the plain row of its look. Pure.

/** Bytes per corner: place i16 x, y, z and u16 look, then the surface run of a page vertex. */
export const LOOSE_BYTES = 24;
export const LOOSE_WORDS = LOOSE_BYTES / 2;
export const LOOSE_FLOATS = LOOSE_BYTES / 4;
/** Steps per metre: half a millimetre, up to 16 m from the middle. */
export const LOOSE_STEPS = 2048;
/** Where the parts of the surface run start, bytes. */
export const LOOSE = {
  look: 6,
  normal: 8,
  foot: 10,
  seed: 11,
  uv: 12,
  ambient: 20,
  flags: 21,
  wear: 22,
  /** Free in a page: number of the part in its thing, later the number of the flying body. */
  part: 23,
} as const;

const LARGEST = 32767;

export const looseStep = (metres: number): number =>
  Math.max(-LARGEST, Math.min(LARGEST, Math.round(metres * LOOSE_STEPS)));

/** A direction as a point of a square: the upper half in the middle, the lower folded out. */
export function foldNormal(x: number, y: number, z: number, out: Int8Array, at: number): void {
  const length = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / length;
  let b = z / length;
  if (y < 0) {
    const folded = (1 - Math.abs(b)) * (a < 0 ? -1 : 1);
    b = (1 - Math.abs(a)) * (b < 0 ? -1 : 1);
    a = folded;
  }
  out[at] = Math.round(a * 127);
  out[at + 1] = Math.round(b * 127);
}

const unfolded: [number, number, number] = [0, 0, 0];

/** The unit direction of two stored bytes; the result is reused by the next call. */
export function unfoldNormal(a: number, b: number): readonly [number, number, number] {
  let x = Math.max(a / 127, -1);
  let z = Math.max(b / 127, -1);
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) {
    const folded = (1 - Math.abs(z)) * (x < 0 ? -1 : 1);
    z = (1 - Math.abs(x)) * (z < 0 ? -1 : 1);
    x = folded;
  }
  const length = Math.hypot(x, y, z) || 1;
  unfolded[0] = x / length;
  unfolded[1] = y / length;
  unfolded[2] = z / length;
  return unfolded;
}
