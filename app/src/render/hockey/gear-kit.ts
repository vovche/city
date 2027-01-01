// Small modelling kit for the hockey gear: lofts and boxes skinned to the bones of the crowd, packed
// behind the vertices of the crowd file. Pure: no Babylon imports.
import type { CrowdData } from '../avatars/crowd-data';
import { VERTEX_WORDS, type PieceRange } from '../avatars/crowd-format';
import { packVertex, type CrowdVertex, type Point } from '../avatars/crowd-vertex';

/** Bones and their shares, which sum to one. */
export interface Skin {
  bones: Point;
  weights: Point;
}
export const rigid = (bone: number): Skin => ({ bones: [bone, 0, 0], weights: [1, 0, 0] });
/** `t` = 0 all `a`, 1 all `b`. */
export const between = (a: number, b: number, t: number): Skin => ({
  bones: [a, b, 0],
  weights: [1 - t, t, 0],
});

export const add = (a: Point, b: Point, k = 1): Point => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const sub = (a: Point, b: Point): Point => add(a, b, -1);
export const lerp = (a: Point, b: Point, t: number): Point => add(a, sub(b, a), t);
export const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: Point): Point => {
  const k = 1 / (Math.hypot(...a) || 1);
  return [a[0] * k, a[1] * k, a[2] * k];
};

/** One cut through a part: an oval in the plane of two axes. */
export interface Cut {
  at: Point;
  /** Half sizes along `side` and `front`, m. */
  w: number;
  d: number;
  side: Point;
  front: Point;
  /** 2 = an oval, more = a box with round corners. */
  square?: number;
  skin: Skin;
  /** Colour of the band from this cut to the next one. */
  region: number;
  shade?: number;
}

export interface GearKit {
  /** Near bodies have twice the faces around. */
  readonly round: number;
  loft(cuts: readonly Cut[], ends?: { start?: boolean; end?: boolean }): void;
  /** A box given by its middle and its three half edges. */
  box(at: Point, x: Point, y: Point, z: Point, region: number, skin: Skin): void;
  /** Any surface: `outward` tells which side is the outer one. */
  sheet(
    rows: readonly (readonly Point[])[],
    outward: (p: Point) => Point,
    region: number,
    skin: Skin,
    closed?: boolean,
  ): void;
  /** What was added since the last call, as one piece. */
  piece(): PieceRange;
}

interface Corner {
  p: Point;
  skin: Skin;
  region: number;
  shade: number;
}

const ring = (cut: Cut, round: number): Point[] =>
  Array.from({ length: round }, (_, i) => {
    const angle = (i / round) * 2 * Math.PI;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const k = 2 / (cut.square ?? 2);
    const x = Math.sign(c) * Math.abs(c) ** k * cut.w;
    const z = Math.sign(s) * Math.abs(s) ** k * cut.d;
    return add(add(cut.at, cut.side, x), cut.front, z);
  });

/** Room at the end of the crowd data for what the kit makes. */
export function createGear(data: CrowdData) {
  const words: number[] = [];
  const indices: number[] = [];
  const firstVertex = data.vertices.length / VERTEX_WORDS;
  const firstIndex = data.indices.length;
  const packed = new Uint32Array(VERTEX_WORDS);
  let first = 0;

  /** Smooth over the whole group, also where two colours meet. */
  function emit(corners: readonly Corner[], triangles: readonly number[]): void {
    const normals = new Map<string, Point>();
    const key = (p: Point): string => p.map(n => Math.round(n * 1e4)).join();
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => corners[triangles[i + k]!]!.p) as [Point, Point, Point];
      const n = cross(sub(b, a), sub(c, a));
      for (const p of [a, b, c]) normals.set(key(p), add(normals.get(key(p)) ?? [0, 0, 0], n));
    }
    const base = firstVertex + words.length / VERTEX_WORDS;
    for (const { p, skin, region, shade } of corners) {
      const vertex: CrowdVertex = {
        p,
        n: unit(normals.get(key(p)) ?? [0, 1, 0]),
        ...skin,
        region,
        shade,
      };
      packVertex(vertex, packed, 0);
      words.push(...packed);
    }
    for (const i of triangles) indices.push(base + i);
  }

  const kit = (round: number): GearKit => ({
    round,
    loft(cuts, { start = false, end = false } = {}) {
      const corners: Corner[] = [];
      const triangles: number[] = [];
      const axis = unit(sub(cuts.at(-1)!.at, cuts[0]!.at));
      // Keeps the faces turned outwards whichever way the axes of the cuts run.
      const flip = dot(cross(cuts[0]!.side, cuts[0]!.front), axis) < 0;
      const face = (a: number, b: number, c: number): void => {
        triangles.push(...(flip ? [a, c, b] : [a, b, c]));
      };
      const lay = (cut: Cut, region: number): number => {
        const at = corners.length;
        for (const p of ring(cut, round))
          corners.push({ p, skin: cut.skin, region, shade: cut.shade ?? 1 });
        return at;
      };
      let low = lay(cuts[0]!, cuts[0]!.region);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const { region } = cuts[i]!;
        if (i > 0 && cuts[i - 1]!.region !== region) low = lay(cuts[i]!, region);
        const high = lay(cuts[i + 1]!, region);
        for (let k = 0; k < round; k++) {
          const next = (k + 1) % round;
          face(low + k, low + next, high + k);
          face(low + next, high + next, high + k);
        }
        low = high;
      }
      emit(corners, triangles);
      for (const [cut, wanted, back] of [
        [cuts[0]!, start, true],
        [cuts.at(-1)!, end, false],
      ] as const) {
        if (!wanted) continue;
        const points = ring(cut, round);
        const region = back ? cut.region : cuts.at(-2)!.region;
        const fan: number[] = [];
        for (let k = 1; k + 1 < round; k++)
          fan.push(...(flip === back ? [0, k, k + 1] : [0, k + 1, k]));
        const shade = cut.shade ?? 1;
        emit(
          points.map(p => ({ p, skin: cut.skin, region, shade })),
          fan,
        );
      }
    },
    box(at, x, y, z, region, skin) {
      for (const [n, u, v] of [
        [x, y, z],
        [y, z, x],
        [z, x, y],
      ] as const)
        for (const side of [-1, 1]) {
          const middle = add(at, n, side);
          const corners = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([a, b]) => ({ p: add(add(middle, u, a), v, b), skin, region, shade: 1 }));
          const out = dot(cross(u, v), n) * side > 0;
          emit(corners, out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
        }
    },
    sheet(rows, outward, region, skin, closed = false) {
      const width = rows[0]!.length;
      const corners = rows.flat().map(p => ({ p, skin, region, shade: 1 }));
      const triangles: number[] = [];
      const face = (a: number, b: number, c: number): void => {
        const [p, q, r] = [corners[a]!.p, corners[b]!.p, corners[c]!.p];
        const n = cross(sub(q, p), sub(r, p));
        if (Math.hypot(...n) < 1e-9) return;
        triangles.push(...(dot(n, outward(p)) < 0 ? [a, c, b] : [a, b, c]));
      };
      for (let i = 0; i + 1 < rows.length; i++)
        for (let k = 0; k < (closed ? width : width - 1); k++) {
          const a = i * width + k;
          const b = i * width + ((k + 1) % width);
          face(a, b, a + width);
          face(b, b + width, a + width);
        }
      emit(corners, triangles);
    },
    piece() {
      const range = { first: firstIndex + first, count: indices.length - first };
      first = indices.length;
      return range;
    },
  });

  return {
    kit,
    /** Room for a piece that is filled later, as indices into `data.indices`. */
    reserve(count: number): PieceRange {
      const from = indices.length;
      for (let i = 0; i < count; i++) indices.push(0);
      first = indices.length;
      return { first: firstIndex + from, count };
    },
    /** Adds everything to the data; call once, before the crowd is drawn. */
    finish(): void {
      const vertices = new Uint32Array(data.vertices.length + words.length);
      vertices.set(data.vertices);
      vertices.set(words, data.vertices.length);
      data.vertices = vertices;
      const list = new Uint32Array(data.indices.length + indices.length);
      list.set(data.indices);
      list.set(indices, data.indices.length);
      data.indices = list;
    },
  };
}
export type Gear = ReturnType<typeof createGear>;
