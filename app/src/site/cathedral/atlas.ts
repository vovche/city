// All painted pictures of the church live on one canvas, drawn in code: nothing is photographed.

export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}
export type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/** Layout size of the canvas, px; a smaller canvas is the same layout scaled down. */
export const ATLAS_SIZE = 4096;
const GUTTER = 6;

export function createAtlas(ctx: CanvasRenderingContext2D, pixels: number) {
  const ratio = pixels / ATLAS_SIZE;
  let x = 0;
  let y = 0;
  let row = 0;
  const add = (width: number, height: number, paint: Painter): Region => {
    if (x + width + GUTTER > ATLAS_SIZE) {
      x = 0;
      y += row + GUTTER;
      row = 0;
    }
    if (y + height > ATLAS_SIZE) throw new Error('The church atlas is full');
    ctx.save();
    ctx.scale(ratio, ratio);
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    paint(ctx, width, height);
    ctx.restore();
    // Half a texel in from the edge, so that a neighbour never bleeds in.
    const region = {
      u0: (x + 1) / ATLAS_SIZE,
      u1: (x + width - 1) / ATLAS_SIZE,
      v0: 1 - (y + height - 1) / ATLAS_SIZE,
      v1: 1 - (y + 1) / ATLAS_SIZE,
    };
    x += width + GUTTER;
    row = Math.max(row, height);
    return region;
  };
  return { add };
}

export type Atlas = ReturnType<typeof createAtlas>;

/** The same numbers on every build. */
export const seeded = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
