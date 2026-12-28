// The page: one map tile as one vertex buffer and one index buffer. Pure layout, shared by the
// worker that packs it, the store that uploads it and the shaders that read it.
import type { PageProps } from './page-props';

/** Bytes a vertex takes in the position run: i16 x, y, z and u16 key. */
export const POSITION_BYTES = 8;
/**
 * Bytes a vertex takes in the surface run, which follows all positions in the same buffer:
 * i8 normal x, z (octahedral) | u8 height above its own foot | u8 seed of the building (on the ground: ground/ribbons.ts)
 * f32 u, v
 * u8 ambient | u8 flags | u8 wear | u8 spare
 */
export const SURFACE_BYTES = 16;

/** Fine cells per tile side. */
export const CELLS_PER_SIDE = 4;
export const FINE_CELLS = CELLS_PER_SIDE * CELLS_PER_SIDE;
/**
 * A position counts from the middle of its frame. Frames 0-15 are the fine cells of the tile, 16
 * is the whole tile, and up to 15 more hold what a tile at the edge of the town owns far outside
 * it: rails, poles, rivers.
 */
export const TILE_FRAME = FINE_CELLS;
export const MAX_FRAMES = 32;
/** Words of `CityPage.frames` per frame from `TILE_FRAME` on: middle x, z, metres per step, 0. */
export const FRAME_WORDS = 4;
/** Height steps per metre. Steps along x and z depend on the size of the tile, see `frameSteps`. */
export const HEIGHT_STEPS = 64;
/** Largest value of a position, one step inside the i16 range. */
export const MAX_STEP = 32766;
/** One step of "height above its own foot", m; 63.75 m at most. */
export const FOOT_STEP_M = 0.25;

/** The key holds the frame in its low 5 bits and the look (row of the page's own table) above. */
export const KEY_FRAME_BITS = 5;
export const MAX_LOOKS = 1 << (16 - KEY_FRAME_BITS);

/** Draw classes, in index order. Ground lies top layer first: what covers is drawn before. */
export const BUCKET = { solid: 0, detail: 1, ground: 2, water: 3, masked: 4 } as const;
export type Bucket = (typeof BUCKET)[keyof typeof BUCKET];
export const BUCKETS = 5;
/** Extra bits in a range's draw mask. The cover map needs the whole ground bucket. */
export const GROUND_PASS = { sealed: 1 << BUCKETS, soil: 1 << (BUCKETS + 1) } as const;

/** Levels of coplanar ground, from the terrain up. */
export const GROUND_LAYERS = [
  'terrain',
  'yard',
  'sidewalk',
  'path',
  'service',
  'minor',
  'major',
  'marking',
] as const;
/**
 * Flags byte. Bits 0-2: how many levels of ground may lie on top of this one (7 for terrain, 0 for
 * road markings and for everything that stands); the shader moves it that much away from the eye.
 * Bits 3-6: its entry in the layers menu, an index in `LAYER_IDS`.
 */
export const FLAG_DEPTH_MASK = 7;
export const FLAG_GROUP_SHIFT = 3;

/**
 * Triangles of a range are sorted by the size of the connected piece they belong to, so that a
 * far range is drawn as a prefix. Class k holds pieces of at least PIECE_SIZES_M[k] metres; the
 * last class holds the rest.
 */
export const PIECE_SIZES_M = [4, 2, 1, 0.5, 0.25] as const;
export const PIECE_CLASSES = PIECE_SIZES_M.length + 1;

/** One range: words of `ranges`. `ends[k]` = indices of the classes 0..k. */
export const RANGE_WORDS = 3 + PIECE_CLASSES;
export const RANGE = { draws: 0, frame: 1, first: 2, ends: 3 } as const;
/** Box of a range in world metres: x0, y0, z0, x1, y1, z1. */
export const BOX_WORDS = 6;

/** What somebody may take out of the picture: its triangles are whole runs of the index buffer. */
export type ThingKind = 'prop' | 'site' | 'hero' | 'editor';
export interface PageThing {
  kind: ThingKind;
  /** Key of the prop, name of the house site or of the hero LOD node. */
  id: string;
  /** World box, as BOX_WORDS. */
  box: readonly number[];
  /** first index, count; each run lies inside one range and one piece class. */
  runs: readonly (readonly [first: number, count: number])[];
}

/** Everything the look table needs to know about one material of the file. */
export interface PageLook {
  /** Material name of the exporter: a role of the surface table, or `<surface>__<rrggbb>`. */
  name: string;
  /** Linear base colour with alpha. */
  colour: readonly [number, number, number, number];
  metal: number;
  rough: number;
  /** Linear emitted colour, already times its strength. */
  glow: readonly [number, number, number];
  /** `atlases/<hash>.<ext>` of the map package, SHOP_SHEET, or null. */
  image: string | null;
  /** Some of the glass triangles using this look have a shop behind them. */
  shopRooms?: boolean;
}

export interface CityPage {
  id: string;
  variant: 'near' | 'far';
  /** World rectangle of the tile and its centre; heights are absolute. */
  bounds: readonly [x0: number, z0: number, x1: number, z1: number];
  vertexCount: number;
  /** Position run, then the surface run. */
  vertices: ArrayBuffer;
  indexBytes: 2 | 4;
  indices: ArrayBuffer;
  /** Steps per metre along x and z inside a fine cell. */
  fineSteps: number;
  /** The frames after the fine cells, see `FRAME_WORDS`. */
  frames: Float32Array;
  ranges: Uint32Array;
  boxes: Float32Array;
  looks: PageLook[];
  /** House sites and hero models. */
  things: PageThing[];
  /** Everything a car can knock over; there are too many for objects. */
  props: PageProps;
  /** Transforms for the small mouldings and rainwater goods of nearby buildings. */
  trim?: Float32Array | undefined;
}

/** Power-of-two steps per metre that keep a frame of `reachM` around its centre inside i16. */
export function frameSteps(reachM: number): number {
  return 2 ** Math.floor(Math.log2(MAX_STEP / reachM));
}

export function rangeCount(page: Pick<CityPage, 'ranges'>): number {
  return page.ranges.length / RANGE_WORDS;
}

/** Bytes the page takes on the GPU. */
export function pageBytes(page: Pick<CityPage, 'vertices' | 'indices'>): number {
  return page.vertices.byteLength + page.indices.byteLength;
}
