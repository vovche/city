// The tiles send three packed arrays to the main thread. Each row is a nonempty
// cell in key order. Its triangle numbers stay in source order for ties in height.
import type { PreparedSurface, SurfaceBounds } from './surface-arrays';

// Two signed 26-bit coordinates fit exactly in a double.
export const CELL_RANGE = 2 ** 25;
export const MAX_CELLS = 131072;
export const MAX_REFS = 2097152;
const cellKey = (x: number, z: number) => x * (2 * CELL_RANGE) + z;

/** A probe outside the packed range can only hit overflow. */
export function surfaceKey(x: number, z: number): number {
  return Math.min(x, z) < -CELL_RANGE || Math.max(x, z) >= CELL_RANGE ? Infinity : cellKey(x, z);
}

/** Returns the index of a cell's row, or -1 if only overflow can contribute. */
export function surfaceRow(keys: Float64Array, k: number): number {
  if (!keys.length || k < keys[0]! || k > keys[keys.length - 1]!) return -1;
  let lo = 0,
    hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (keys[mid]! < k) lo = mid + 1;
    else hi = mid;
  }
  return keys[lo] === k ? lo : -1;
}

interface Grid {
  /** Number of occupied cells so far, for the overflow budget. */
  readonly size: number;
  add(face: number, x0: number, x1: number, z0: number, z1: number): void;
  pack(count: number): Pick<PreparedSurface, 'keys' | 'offsets' | 'refs'>;
}

/** Water arrives without bounds. Oversized ground can span a continent with just two faces. */
function sparseGrid(): Grid {
  const cells = new Map<number, number[]>();
  return {
    get size() {
      return cells.size;
    },
    add(face, x0, x1, z0, z1) {
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const k = cellKey(x, z),
            row = cells.get(k);
          if (row) row.push(face);
          else cells.set(k, [face]);
        }
    },
    pack(count) {
      const keys = Float64Array.from(cells.keys()).sort(),
        offsets = new Uint32Array(keys.length + 1),
        refs = new Uint32Array(count);
      let cursor = 0;
      for (let i = 0; i < keys.length; i++) {
        const row = cells.get(keys[i]!)!;
        refs.set(row, cursor);
        cursor += row.length;
        offsets[i + 1] = cursor;
      }
      return { keys, offsets, refs };
    },
  };
}

/** A ground tile usually fills its rectangle. Count and write its rows in place,
 * without one array per cell or sorting thousands of keys. */
export function surfaceGrid(bounds: SurfaceBounds | undefined, cellM: number, faces: number): Grid {
  if (!bounds || faces > MAX_REFS) return sparseGrid();
  // Bounds retain the original doubles. The triangle coordinates are stored as floats.
  // As with Map keys, normalise -0 to +0 in the packed result.
  const cell = (v: number) => Math.floor(Math.fround(v) / cellM) + 0;
  const left = cell(bounds.minX),
    right = cell(bounds.maxX),
    top = cell(bounds.minZ),
    bottom = cell(bounds.maxZ);
  const depth = bottom - top + 1;
  const area = (right - left + 1) * depth;
  if (
    !(area > 0 && area <= MAX_CELLS) ||
    Math.min(left, top) < -CELL_RANGE ||
    Math.max(right, bottom) >= CELL_RANGE
  )
    return sparseGrid();

  // First and last column start, and span along z. Overflow faces keep a zero span.
  const rectangles = new Uint32Array(faces * 3);
  const starts = new Uint32Array(area);
  let size = 0;
  return {
    get size() {
      return size;
    },
    add(face, x0, x1, z0, z1) {
      const start = (x0 - left) * depth + z0 - top;
      const end = start + (x1 - x0) * depth;
      const span = z1 - z0 + 1;
      rectangles[face * 3] = start;
      rectangles[face * 3 + 1] = end;
      rectangles[face * 3 + 2] = span;
      for (let x = start; x <= end; x += depth)
        for (let i = x; i < x + span; i++) if (starts[i]!++ === 0) size++;
    },
    pack(count) {
      const keys = new Float64Array(size);
      const offsets = new Uint32Array(size + 1);
      const refs = new Uint32Array(count);
      let at = 0,
        row = 0,
        cursor = 0;
      for (let x = left; x <= right; x++)
        for (let z = top; z <= bottom; z++, at++) {
          const length = starts[at]!;
          if (!length) continue;
          keys[row] = cellKey(x, z);
          starts[at] = cursor;
          cursor += length;
          offsets[++row] = cursor;
        }
      for (let f = 0; f < faces; f++) {
        const start = rectangles[f * 3]!,
          end = rectangles[f * 3 + 1]!,
          span = rectangles[f * 3 + 2]!;
        for (let x = start; x <= end; x += depth)
          for (let i = x; i < x + span; i++) refs[starts[i]!++] = f;
      }
      return { keys, offsets, refs };
    },
  };
}
