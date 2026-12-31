// The library of things as the GPU holds it: one vertex buffer, one index buffer, a run of indices
// per model and level. Shared by the worker that packs it and the layer that draws it.
import type { PageLook } from '../page-format';

export const VERTEX_BYTES = 16;
/** Steps per metre of a corner; i16 then reaches 40 m, enough for the mast. */
export const PLACE_STEPS = 800;
/** Steps per metre of a texture coordinate. */
export const UV_STEPS = 512;
/** Added to the look of corners that take the paint of the instance. */
export const PAINTED_BIT = 1 << 12;
/**
 * What weather does to a surface; `film` is the skin of a greenhouse, `dry` is paint without snow,
 * `carved` a log with its grain.
 */
export const WEAR = { none: 0, metal: 1, wood: 2, film: 3, paint: 4, dry: 5, carved: 6 } as const;

/** 0 = close, 1 = from afar. */
export const LEVEL_COUNT = 2;

/** How a thing takes a hit: see tools/things/catalog.py. */
export type Feel = 'solid' | 'firm' | 'light' | 'soft';

export interface ThingModel {
  name: string;
  feel: Feel;
  /** Smallest and largest corner, m. */
  box: readonly [number, number, number, number, number, number];
  /** Part of the ground a car cannot cross, smallest and largest x, z; null: it falls over. */
  solid: readonly [number, number, number, number] | null;
  /** First index and number of indices of every level. */
  first: readonly number[];
  count: readonly number[];
  /** Rows of its other paints in `looks`; empty when it comes in one paint. */
  paints: readonly number[];
}

export interface ThingLibrary {
  vertices: ArrayBuffer;
  indices: Uint32Array;
  models: ThingModel[];
  looks: PageLook[];
}

/** things.json of the library. */
export interface LibraryJson {
  version: 1;
  things: Record<
    string,
    {
      feel: Feel;
      box: [[number, number, number], [number, number, number]];
      /** Where the solid part is smaller than the box: x0, z0, x1, z1. */
      solid?: [number, number, number, number];
      triangles: number[];
      /** Material whose paint differs from one instance to the next, and the other paints. */
      paint?: string;
      paints?: string[];
      /** No snow lies on it in winter: it is ice, or it is out for the day only. */
      dry?: boolean;
    }
  >;
}
