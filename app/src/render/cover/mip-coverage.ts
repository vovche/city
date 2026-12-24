// Smaller and smaller copies of a cut-out picture that keep as much of it visible as the first one:
// a plain average makes grass vanish with distance. Pure, runs in the worker.

/** Share of the mask above which a pixel counts as seen; the shader cuts at the same value. */
export const CUT = 0.4;
const CUT_BYTE = CUT * 255;
/** The mask of a small level is never made stronger than this. */
const MOST = 4;

/** Place of one picture in the square: x0, y0, x1, y1 as shares of the side. */
export type Place = readonly [number, number, number, number];

const toLinear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const toSrgb = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
});

/** Half the size: colours averaged as light, the mask as it is. */
export function halve(from: Uint8Array, side: number): Uint8Array {
  const half = side >> 1;
  const out = new Uint8Array(half * half * 4);
  for (let y = 0, o = 0; y < half; y++)
    for (let x = 0; x < half; x++, o += 4) {
      const a = (y * 2 * side + x * 2) * 4;
      const b = a + side * 4;
      for (let k = 0; k < 3; k++)
        out[o + k] =
          toSrgb[
            Math.round(
              (toLinear[from[a + k]!]! +
                toLinear[from[a + 4 + k]!]! +
                toLinear[from[b + k]!]! +
                toLinear[from[b + 4 + k]!]!) *
                1024,
            )
          ]!;
      out[o + 3] = (from[a + 3]! + from[a + 7]! + from[b + 3]! + from[b + 7]! + 2) >> 2;
    }
  return out;
}

const pixels = ([x0, y0, x1, y1]: Place, side: number) => {
  const from = [Math.floor(x0 * side), Math.floor(y0 * side)] as const;
  const to = [Math.ceil(x1 * side), Math.ceil(y1 * side)] as const;
  return { from, to, count: (to[0] - from[0]) * (to[1] - from[1]) };
};

/** Numbers of pixels per value of the mask inside a place. */
function histogram(data: Uint8Array, side: number, place: Place): Uint32Array {
  const counts = new Uint32Array(256);
  const { from, to } = pixels(place, side);
  for (let y = from[1]; y < to[1]; y++)
    for (let x = from[0]; x < to[0]; x++) counts[data[(y * side + x) * 4 + 3]!]!++;
  return counts;
}

/** Share of a place that is seen at the cut. */
export function seenShare(data: Uint8Array, side: number, place: Place): number {
  const counts = histogram(data, side, place);
  let seen = 0;
  for (let v = Math.ceil(CUT_BYTE); v < 256; v++) seen += counts[v]!;
  return seen / pixels(place, side).count;
}

/** Makes the mask of a place stronger or weaker until the wanted share of it is seen. */
export function keepShare(data: Uint8Array, side: number, place: Place, wanted: number): void {
  const counts = histogram(data, side, place);
  const { from, to, count } = pixels(place, side);
  // The value whose pixels and everything above them make the wanted share becomes the cut.
  let left = wanted * count;
  let value = 255;
  while (value > 1 && left > counts[value]!) left -= counts[value--]!;
  const factor = Math.min(MOST, CUT_BYTE / value);
  for (let y = from[1]; y < to[1]; y++)
    for (let x = from[0]; x < to[0]; x++) {
      const at = (y * side + x) * 4 + 3;
      data[at] = Math.min(255, Math.round(data[at]! * factor));
    }
}

/** All levels of a square picture down to one pixel, the picture itself first. */
export function coverageLevels(
  picture: Uint8Array,
  side: number,
  places: readonly Place[],
): Uint8Array[] {
  const levels = [picture];
  const wanted = places.map(place => seenShare(picture, side, place));
  let plain = picture;
  for (let size = side >> 1; size >= 1; size >>= 1) {
    plain = halve(plain, size * 2);
    const level = plain.slice();
    if (size >= 8) places.forEach((place, i) => keepShare(level, size, place, wanted[i]!));
    levels.push(level);
  }
  return levels;
}
