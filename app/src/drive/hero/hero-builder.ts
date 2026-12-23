// Indexed geometry grouped by material slot: the hero car is one mesh per moving part, with one
// sub-mesh per slot. Pure data (no Babylon scene), so unit tests can measure it.
import { SLOT_COUNT, type Slot } from './hero-slots';

export type V3 = [number, number, number];

export interface SlotGroup {
  positions: number[];
  normals: number[];
  indices: number[];
}

export class HeroBuilder {
  readonly groups: SlotGroup[] = Array.from({ length: SLOT_COUNT }, () => ({
    positions: [],
    normals: [],
    indices: [],
  }));

  /** Adds a vertex to a slot group and returns its index inside that group. */
  vertex(slot: Slot, p: V3, n: V3): number {
    const group = this.groups[slot]!;
    const index = group.positions.length / 3;
    group.positions.push(p[0], p[1], p[2]);
    group.normals.push(n[0], n[1], n[2]);
    return index;
  }

  /** Triangle by group-local indices, wound counter-clockwise when seen from outside. */
  tri(slot: Slot, a: number, b: number, c: number): void {
    // Babylon's right-handed scene with default front faces: clockwise index order is front.
    this.groups[slot]!.indices.push(a, c, b);
  }

  /** Flat quad a-b-c-d (counter-clockwise from outside) with one normal. */
  quad(slot: Slot, a: V3, b: V3, c: V3, d: V3): void {
    const n = faceNormal(a, b, c);
    const ia = this.vertex(slot, a, n);
    const ib = this.vertex(slot, b, n);
    const ic = this.vertex(slot, c, n);
    const id = this.vertex(slot, d, n);
    this.tri(slot, ia, ib, ic);
    this.tri(slot, ia, ic, id);
  }

  /**
   * Smooth grid surface: rows × cols points, rows walk one way and cols the other so that
   * (row+1 − row) × (col+1 − col) points outwards. Normals are area-weighted face normals.
   */
  grid(slot: Slot, points: readonly V3[][], closedCols = false, flip = false): void {
    const rows = points.length;
    const cols = points[0]!.length;
    const normals = gridNormals(points, closedCols, flip);
    const base: number[][] = [];
    for (let r = 0; r < rows; r++) {
      base.push(points[r]!.map((p, c) => this.vertex(slot, p, normals[r]![c]!)));
    }
    const lastCol = closedCols ? cols : cols - 1;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < lastCol; c++) {
        const c1 = (c + 1) % cols;
        const a = base[r]![c]!;
        const b = base[r + 1]![c]!;
        const d = base[r]![c1]!;
        const e = base[r + 1]![c1]!;
        if (flip) {
          this.tri(slot, a, d, e);
          this.tri(slot, a, e, b);
        } else {
          this.tri(slot, a, b, e);
          this.tri(slot, a, e, d);
        }
      }
    }
  }

  /**
   * Grid with precomputed normals and a slot per quad (r, c = quad's lower corner); vertices are
   * shared inside a slot. A null slot skips the quad (a patch covers it).
   */
  gridSlots(
    points: readonly V3[][],
    normals: readonly V3[][],
    slotOf: (r: number, c: number) => Slot | null,
    flip = false,
  ): void {
    const rows = points.length;
    const cols = points[0]!.length;
    const caches = new Map<Slot, Map<number, number>>();
    const at = (slot: Slot, r: number, c: number): number => {
      let cache = caches.get(slot);
      if (!cache) caches.set(slot, (cache = new Map()));
      const key = r * cols + c;
      let index = cache.get(key);
      if (index === undefined) {
        index = this.vertex(slot, points[r]![c]!, normals[r]![c]!);
        cache.set(key, index);
      }
      return index;
    };
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const slot = slotOf(r, c);
        if (slot === null) continue;
        const a = at(slot, r, c);
        const b = at(slot, r + 1, c);
        const d = at(slot, r, c + 1);
        const e = at(slot, r + 1, c + 1);
        if (flip) {
          this.tri(slot, a, d, e);
          this.tri(slot, a, e, b);
        } else {
          this.tri(slot, a, b, e);
          this.tri(slot, a, e, d);
        }
      }
    }
  }

  triangleCount(): number {
    return this.groups.reduce((sum, group) => sum + group.indices.length / 3, 0);
  }
}

export function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(v: V3): V3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 1, 0];
}

/** Counter-clockwise a-b-c from outside gives the outward normal. */
export function faceNormal(a: V3, b: V3, c: V3): V3 {
  return normalize(cross(sub(b, a), sub(c, a)));
}

/** Area-weighted vertex normals of a quad grid (see HeroBuilder.grid for the orientation). */
export function gridNormals(points: readonly V3[][], closedCols = false, flip = false): V3[][] {
  const rows = points.length;
  const cols = points[0]!.length;
  const acc: V3[][] = points.map(row => row.map((): V3 => [0, 0, 0]));
  const add = (r: number, c: number, n: V3): void => {
    const t = acc[r]![c]!;
    t[0] += n[0];
    t[1] += n[1];
    t[2] += n[2];
  };
  const lastCol = closedCols ? cols : cols - 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < lastCol; c++) {
      const c1 = (c + 1) % cols;
      const p00 = points[r]![c]!;
      const p10 = points[r + 1]![c]!;
      const p01 = points[r]![c1]!;
      const p11 = points[r + 1]![c1]!;
      // Diagonal cross product: twice the quad area along the normal, robust for slivers.
      let n = cross(sub(p11, p00), sub(p01, p10));
      if (flip) n = [-n[0], -n[1], -n[2]];
      add(r, c, n);
      add(r + 1, c, n);
      add(r, c1, n);
      add(r + 1, c1, n);
    }
  }
  return acc.map(row => row.map(normalize));
}
