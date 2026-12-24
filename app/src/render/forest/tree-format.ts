// The tree library `assets/trees`: what the files hold, and how they become one vertex buffer and one
// index buffer. Made by `tools/trees`; the compact form of the trees is unfolded by `tree-unfold.ts`.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import {
  CARD_BYTES,
  RING_BYTES,
  TREE_VERTEX_BYTES,
  TREE_UNITS_PER_METRE,
  TREE_BARK_UV,
  TUBE_BYTES,
  type LeafCell,
  type RecordCounts,
  type TreeRecords,
} from './tree-records';
import { TreeUnfolder } from './tree-unfold';

export { TREE_BARK_UV, TREE_UNITS_PER_METRE, TREE_VERTEX_BYTES };

/** Order of the species numbers of the map (`vegetation.bin`). */
export const TREE_SPECIES = [
  'spruce',
  'oak',
  'birch',
  'linden',
  'poplar',
  'willow',
  'pine',
  'chestnut',
  'maple',
  'fruit',
  'alder',
  'locust',
  'blue spruce',
  'thuja',
  'lilac',
  'shrub',
  'walnut',
  'willow bush',
] as const;
/** Barks by layer: `bark-<n>.webp`. The lime wash covers the foot of town trees up to 1.3 m. */
export const TREE_BARKS = ['rough', 'pine', 'birch', 'birch_old', 'whitewash'] as const;
export const TREE_BARK_LAYERS = TREE_BARKS.length;
export const TREE_LEAF_LAYERS = 6;
/** Leaves are cut out where alpha is over this; the pictures are made so that mips keep their cover. */
export const TREE_ALPHA_TEST = 0.4;

/**
 * A vertex, 20 bytes: i16 x, y, z (1/512 m, foot at 0), u8 sway, u8 phase, i8 normal x, y, z, i8
 * openness, u16 u, v (leaves: / 65535 in the atlas, bark: / 4096 repeats), u8 layer, u8 kind (0 bark,
 * 1 leaf card), u8 tint, u8 light shining through.
 */
export const TREE_ATTRIBUTES = {
  place: { offset: 0, size: 3, type: 'i16', normalized: false },
  sway: { offset: 6, size: 2, type: 'u8', normalized: true },
  normalOpen: { offset: 8, size: 4, type: 'i8', normalized: true },
  uv: { offset: 12, size: 2, type: 'u16', normalized: false },
  look: { offset: 16, size: 4, type: 'u8', normalized: false },
} as const;

/** The tint byte (0..1) as a factor on the linear albedo; 0.5 leaves it as it is. */
export const TREE_TINT_GLSL = `
vec3 treeTint(float tint) { return 1.0 + (tint * 2.0 - 1.0) * vec3(0.55, 0.45, 0.35); }
`;

export interface TreeLevel {
  /** Range in the index buffer of the whole library. */
  first: number;
  count: number;
  /** Metres up to which this level is meant to be drawn. */
  to: number;
}
export interface TreeVariant {
  height: number;
  /** Radius of the crown, m. */
  crown: number;
  /** Near, middle, low; without the near file only the last two. */
  levels: TreeLevel[];
  /** White foot of the trunk: trees along streets, in yards and parks, never in woods. */
  whitewashed: boolean;
  /** Cut back by the town: for plants of width class 3. */
  pruned: boolean;
}
export interface TreeLibrary {
  /** One entry per species number, in the order of `TREE_SPECIES`. */
  species: { name: string; variants: TreeVariant[] }[];
  hasNear: boolean;
  /** 20 bytes per vertex, see `TREE_ATTRIBUTES`. */
  vertices: Uint8Array;
  indices: Uint32Array;
}

/** What `trees.json` says about a tree; levels are records in the files, in this order. */
export interface PackedVariant {
  height: number;
  crown: number;
  whitewashed?: true;
  pruned?: true;
  /** Near, middle, low: tubes, rings, cards, metres. */
  levels: [number, number, number, number][];
}
export interface PackedPart {
  file: string;
  vertices: number;
  indices: number;
  /** Packed size in bytes and number of records, one behind the other in the file. */
  tubes: [number, number];
  rings: [number, number];
  cards: [number, number];
}
export interface TreesJson {
  version: 1;
  /** Middle and low levels. */
  base: PackedPart;
  /** Near levels; phones do without. */
  near: PackedPart;
  cells: LeafCell[];
  species: { name: string; like?: number; variants?: PackedVariant[] }[];
}

const NEAR_LEVELS = 1;

function readPart(part: PackedPart, file: Uint8Array): TreeRecords {
  let at = 0;
  const next = ([bytes, count]: [number, number], stride: number): Uint8Array => {
    const out = new Uint8Array(count * stride);
    if (at + bytes > file.length) throw new Error(`${part.file} is cut off`);
    MeshoptDecoder.decodeVertexBuffer(out, count, stride, file.subarray(at, at + bytes));
    at += bytes;
    return out;
  };
  return {
    tubes: next(part.tubes, TUBE_BYTES),
    rings: next(part.rings, RING_BYTES),
    cards: next(part.cards, CARD_BYTES),
  };
}

/**
 * Unfolds the files into one vertex and one index buffer: middle and low levels first, the near ones
 * behind them if their file is given. The near file takes about 0.3 s of a desktop processor, the other one 0.03 s:
 * call it in a worker.
 */
export async function decodeTrees(
  json: TreesJson,
  base: Uint8Array,
  near?: Uint8Array,
): Promise<TreeLibrary> {
  if (json.version !== 1) throw new Error(`Tree library version ${json.version as number}`);
  await MeshoptDecoder.ready;
  const extra = near ? json.near : { vertices: 0, indices: 0 };
  const unfolder = new TreeUnfolder(
    json.base.vertices + extra.vertices,
    json.base.indices + extra.indices,
    json.cells,
  );
  const own = json.species.map(({ variants }) =>
    (variants ?? []).map(({ height, crown, whitewashed, pruned }) => ({
      height,
      crown,
      levels: [] as TreeLevel[],
      whitewashed: whitewashed ?? false,
      pruned: pruned ?? false,
    })),
  );
  const unfold = (records: TreeRecords, from: number, to: number): void => {
    unfolder.begin();
    json.species.forEach(({ variants }, s) =>
      variants?.forEach(({ levels }, v) =>
        levels.slice(from, to).forEach(([tubes, rings, cards, metres], i) => {
          const counts: RecordCounts = { tubes, rings, cards };
          const range = unfolder.level(records, counts, from === 0);
          own[s]![v]!.levels[from + i] = { ...range, to: metres };
        }),
      ),
    );
  };
  unfold(readPart(json.base, base), NEAR_LEVELS, Infinity);
  if (near) unfold(readPart(json.near, near), 0, NEAR_LEVELS);
  else for (const variants of own) for (const v of variants) v.levels = v.levels.slice(NEAR_LEVELS);
  return {
    species: json.species.map(({ name, like }, s) => ({ name, variants: own[like ?? s]! })),
    hasNear: near !== undefined,
    vertices: unfolder.vertices,
    indices: unfolder.indices,
  };
}

/** Loads the library from its folder (with a slash at the end). */
export async function loadTrees(folder: string, withNear: boolean): Promise<TreeLibrary> {
  const get = async (file: string): Promise<Response> => {
    const answer = await fetch(folder + file);
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    return answer;
  };
  const bytes = async (file: string): Promise<Uint8Array> =>
    new Uint8Array(await (await get(file)).arrayBuffer());
  const json = (await (await get('trees.json')).json()) as TreesJson;
  const [base, near] = await Promise.all([
    bytes(json.base.file),
    withNear ? bytes(json.near.file) : undefined,
  ]);
  return decodeTrees(json, base, near);
}
