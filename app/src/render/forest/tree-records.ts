// The compact form of the tree library: a limb is a row of rings, a leaf card one record.
// `tools/trees/records.py` writes them, `tree-unfold.ts` makes triangles out of them.

export const TREE_VERTEX_BYTES = 20;
export const TREE_UNITS_PER_METRE = 512;
/** Bark repeats per unit of u, v: the picture repeats every 4096 steps. */
export const TREE_BARK_UV = 4096;

/** Bytes per record in the files. */
export const TUBE_BYTES = 8;
export const RING_BYTES = 12;
export const CARD_BYTES = 20;

const CARD_SIZE_STEP = 0.02;
const ATLAS_PIXELS = 1024;

/** A picture in the leaf atlas. */
export interface LeafCell {
  kind: string;
  name: string;
  layer: number;
  /** x, y, width, height of the cell in pixels, and left, top, right, bottom of the leaves in it. */
  rect: [number, number, number, number];
  box: [number, number, number, number];
  /** Width of the cell in metres. */
  metres: number;
  /** Where the stalk begins, as shares of the cell from the left and from the bottom. */
  pivot: [number, number];
  /** Share of the light that shines through. */
  through: number;
}

export interface TreeRecords {
  tubes: Uint8Array;
  rings: Uint8Array;
  cards: Uint8Array;
}
export interface RecordCounts {
  tubes: number;
  rings: number;
  cards: number;
}

/** A leaf cell as the cards need it: edges in metres from the stalk and in steps of u, v. */
export interface CellFrame {
  left: number;
  right: number;
  foot: number;
  head: number;
  u: [number, number];
  v: [number, number];
  look: number;
}

/** Kinds of leaf that stay through the winter; their cards carry kind 2 instead of 1. */
const EVERGREEN: ReadonlySet<string> = new Set(['spruce', 'spruce_blue', 'pine', 'thuja']);

export function frameOf(cell: LeafCell): CellFrame {
  const [x, y, width, height] = cell.rect;
  const [left, top, right, bottom] = cell.box;
  const k = (cell.metres * CARD_SIZE_STEP) / width;
  const step = (pixel: number): number => Math.round((pixel / ATLAS_PIXELS) * 65535);
  return {
    left: (left - cell.pivot[0] * width) * k,
    right: (right - cell.pivot[0] * width) * k,
    foot: ((1 - cell.pivot[1]) * height - bottom) * k,
    head: ((1 - cell.pivot[1]) * height - top) * k,
    u: [step(x + left), step(x + right)],
    v: [step(y + bottom), step(y + top)],
    look:
      cell.layer |
      ((EVERGREEN.has(cell.kind) ? 2 : 1) << 8) |
      (Math.round(cell.through * 255) << 24),
  };
}
