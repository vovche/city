// Hedges of the map (`hedges.json`) as walls of leaves with tufts along the upper edges. Heights are
// above the ground: the shader adds what the survey knows. Pure.
import type { PlantManifest } from './plant-pictures';
import { chanceAt } from './bush-plan';

export interface HedgeRow {
  kind: 'clipped' | 'thuja' | 'lilac' | 'vine';
  /** m */
  height: number;
  width: number;
  /** x, z, x, z ... in metres of the world. */
  points: number[];
}

/** Five floats (x, z, height, place in the picture), four bytes normal + layer, four bytes tint. */
export const HEDGE_VERTEX_BYTES = 28;
/** Hedges are drawn by squares of this side, m. */
const SQUARE_M = 64;
/** Distance between two cross-sections, m. */
const STEP_M = 0.8;
/** Outline from foot to foot: share of half the width, share of the height. */
const OUTLINE = [
  [-0.92, 0],
  [-1, 0.5],
  [-0.82, 1],
  [0.82, 1],
  [1, 0.5],
  [0.92, 0],
] as const;

/** Look of each kind: how uneven it is, m, half the size of the tufts on top, m, its tint, and
 * the picture of the tufts. */
const KINDS = {
  clipped: { rough: 0.05, leaves: 0.16, tint: [0.8, 0.8, 0.8], tuft: 'box' },
  thuja: { rough: 0.1, leaves: 0.2, tint: [0.65, 0.72, 0.8], tuft: 'box' },
  lilac: { rough: 0.3, leaves: 0.42, tint: [0.95, 0.9, 0.9], tuft: 'lilac' },
  vine: { rough: 0.2, leaves: 0.34, tint: [1, 1, 0.8], tuft: 'currant' },
} as const;

export interface HedgeSquare {
  /** Middle and how far it reaches, m. */
  x: number;
  z: number;
  radius: number;
  firstIndex: number;
  indices: number;
}

export interface HedgeMesh {
  vertices: ArrayBuffer;
  indices: Uint32Array;
  squares: HedgeSquare[];
}

interface Vertex {
  at: readonly [number, number, number];
  uv: readonly [number, number];
  normal: readonly [number, number, number];
  layer: number;
  tint: readonly [number, number, number];
}

export function hedgeMesh(
  rows: readonly HedgeRow[],
  pictures: PlantManifest['pictures'],
): HedgeMesh {
  const tile = pictures.hedge!;
  const vertices: Vertex[] = [];
  /** Indices by square, so that a square is one draw. */
  const bySquare = new Map<string, number[]>();
  const push = (vertex: Vertex): number => vertices.push(vertex) - 1;
  const quad = (list: number[], a: number, b: number, c: number, d: number): void =>
    void list.push(a, b, c, a, c, d);

  for (const { kind, height, width, points } of rows) {
    const look = KINDS[kind] ?? KINDS.clipped;
    const tuft = pictures[look.tuft]!;
    const half = width / 2;
    let along = 0;
    for (let p = 0; p + 3 < points.length; p += 2) {
      const [x0, z0, x1, z1] = [points[p]!, points[p + 1]!, points[p + 2]!, points[p + 3]!];
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < 0.1) continue;
      const [ax, az] = [(x1 - x0) / length, (z1 - z0) / length];
      const steps = Math.max(1, Math.round(length / STEP_M));
      let before: number[] = [];
      for (let s = 0; s <= steps; s++) {
        const [x, z] = [x0 + (ax * length * s) / steps, z0 + (az * length * s) / steps];
        const u = along + (length * s) / steps;
        const key = `${Math.floor(x / SQUARE_M)},${Math.floor(z / SQUARE_M)}`;
        const list = bySquare.get(key) ?? [];
        bySquare.set(key, list);
        const uneven = (salt: number): number =>
          look.rough * (chanceAt(Math.round(x * 10), Math.round(z * 10), salt) - 0.5);
        let around = 0;
        const ring = OUTLINE.map(([side, up], k) => {
          const across = side * half + uneven(k);
          const y = up * height + (up > 0.9 ? uneven(k + 10) : 0);
          const previous = OUTLINE[k - 1];
          if (previous)
            around += Math.hypot((side - previous[0]) * half, (up - previous[1]) * height);
          return push({
            at: [x - az * across, y, z + ax * across],
            uv: [u, around],
            normal: [-az * side, up > 0.9 ? 0.9 : 0.25, ax * side],
            layer: tile.layer,
            tint: look.tint,
          });
        });
        for (let k = 0; s > 0 && k + 1 < ring.length; k++)
          quad(list, before[k]!, ring[k]!, ring[k + 1]!, before[k + 1]!);
        if (s === 0 || s === steps) {
          const out = s === 0 ? -1 : 1;
          const cap = OUTLINE.map(([side, up], k) =>
            push({
              ...vertices[ring[k]!]!,
              uv: [side * half, up * height],
              normal: [ax * out, 0.3, az * out],
            }),
          );
          for (let k = 1; k + 1 < cap.length; k++) list.push(cap[0]!, cap[k]!, cap[k + 1]!);
        }
        // Leaves that stick out break the straight upper edge.
        for (const side of [-0.6, 0.6]) {
          const chance = chanceAt(Math.round(x * 10), Math.round(z * 10), 20 + side * 10);
          const size = look.leaves * (0.7 + 0.8 * chance);
          const shift = (chance * 7) % 1;
          const [cx, cz] = [
            x + ax * shift * STEP_M - az * side * half,
            z + az * shift * STEP_M + ax * side * half,
          ];
          const turn = (((chance * 31) % 1) - 0.5) * 2;
          const [tx, tz] = [
            ax * Math.cos(turn) - az * Math.sin(turn),
            az * Math.cos(turn) + ax * Math.sin(turn),
          ];
          const [left, top, right, bottom] = tuft.rect;
          const corner = (e: number, up: number): number =>
            push({
              at: [cx + tx * e * size, height + (up - 0.35) * size * 0.8, cz + tz * e * size],
              uv: [e < 0 ? left : right, up < 0 ? bottom : top],
              normal: [-az * side, 0.9, ax * side],
              layer: tuft.layer,
              tint: look.tint,
            });
          quad(list, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
        }
        before = ring;
      }
      along += length;
    }
  }

  const buffer = new ArrayBuffer(vertices.length * HEDGE_VERTEX_BYTES);
  const view = new DataView(buffer);
  vertices.forEach(({ at, uv, normal, layer, tint }, i) => {
    const o = i * HEDGE_VERTEX_BYTES;
    [at[0], at[2], at[1], ...uv].forEach((v, k) => view.setFloat32(o + k * 4, v, true));
    const size = Math.hypot(...normal) || 1;
    normal.forEach((v, k) => view.setInt8(o + 20 + k, Math.round((v / size) * 127)));
    view.setInt8(o + 23, layer);
    tint.forEach((v, k) => view.setUint8(o + 24 + k, Math.round(v * 255)));
  });
  const indices: number[] = [];
  const squares = [...bySquare].map(([key, list]) => {
    const [cx, cz] = key.split(',').map(Number) as [number, number];
    const firstIndex = indices.length;
    for (const index of list) indices.push(index);
    return {
      x: (cx + 0.5) * SQUARE_M,
      z: (cz + 0.5) * SQUARE_M,
      radius: SQUARE_M * Math.SQRT1_2 + 3,
      firstIndex,
      indices: list.length,
    };
  });
  return { vertices: buffer, indices: Uint32Array.from(indices), squares };
}
