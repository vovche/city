// The models of the trees as the forest draws them: one vertex buffer, one index buffer, and per
// level where its bark ends and its leaves begin. The format is that of the file `trees.json`.
import { LOOK_TENDED, LOOK_WIDTH, PRUNED } from './plants';
import { SPECIES, SPECIES_NUMBER } from './species';
import {
  TREE_BARK_UV,
  TREE_UNITS_PER_METRE,
  TREE_VERTEX_BYTES,
  type TreeVariant,
} from './tree-format';

/** Bytes of a vertex and where its parts lie. */
export const VERTEX = {
  bytes: TREE_VERTEX_BYTES,
  /** i16 x, y, z in 1/512 m; then u8 sway, u8 phase of the branch. */
  place: 0,
  sway: 6,
  /** i8 normal x, y, z, i8 openness 0..127. */
  normal: 8,
  /** u16 u, v. */
  uv: 12,
  /** u8 layer, u8 kind (0 bark, 1 leaves), u8 tone, u8 light that shines through. */
  kind: 16,
} as const;
export const PLACE_STEPS = TREE_UNITS_PER_METRE;
export const BARK_REPEAT_STEPS = TREE_BARK_UV;

export interface TreeLevel {
  /** Indices of the level; the first `bark` of them are wood, the rest leaves. */
  first: number;
  count: number;
  bark: number;
  /** The level is meant to be drawn up to here, m. */
  to: number;
}
export interface TreeModel {
  height: number;
  /** Largest distance of a leaf from the trunk, m. */
  reach: number;
  levels: TreeLevel[];
  /** Cut back by the town. */
  pruned: boolean;
}
/** Models by the place a tree stands at; none of the lists is empty. */
export interface SpeciesModels {
  wild: number[];
  tended: number[];
  pruned: number[];
}
export interface TreePictures {
  leaves: TexImageSource[];
  leafNormals: TexImageSource[];
  barks: TexImageSource[];
}
export interface TreeLibrary {
  /** Per species number the models it is drawn with. */
  species: SpeciesModels[];
  models: TreeModel[];
  vertices: Uint8Array;
  indices: Uint32Array;
  pictures: TreePictures;
}

/** A variant; what it says about the place it is made for may be missing. */
type Shape = Pick<TreeVariant, 'height' | 'crown' | 'levels'> &
  Partial<Pick<TreeVariant, 'whitewashed' | 'pruned'>>;

/** What `decodeTrees` (tree-format.ts) or the stand-in trees give. */
export interface TreeShapes {
  /** One entry per species number; near, middle and low level, or only the last two. */
  species: { name: string; variants: Shape[] }[];
  vertices: Uint8Array;
  indices: Uint32Array;
}

/** Puts the triangles of wood before those of leaves; returns how many indices are wood. */
export function woodFirst(
  indices: Uint32Array,
  vertices: Uint8Array,
  first: number,
  count: number,
): number {
  const leaves: number[] = [];
  let to = first;
  for (let i = first; i < first + count; i += 3) {
    const isLeaf = vertices[indices[i]! * VERTEX.bytes + VERTEX.kind + 1] === 1;
    for (let k = 0; k < 3; k++)
      if (isLeaf) leaves.push(indices[i + k]!);
      else indices[to++] = indices[i + k]!;
  }
  indices.set(leaves, to);
  return to - first;
}

const NO_PICTURES: TreePictures = { leaves: [], leafNormals: [], barks: [] };

export function readLibrary(
  { species: kinds, vertices, indices }: TreeShapes,
  pictures: TreePictures = NO_PICTURES,
): TreeLibrary {
  const models: TreeModel[] = [];
  /** Species that borrow the shapes of another one share its models. */
  const known = new Map<number, number>();
  const species = SPECIES.map((_, number): SpeciesModels => {
    const variants = kinds[number]?.variants ?? kinds[SPECIES_NUMBER.linden]!.variants;
    const groups: SpeciesModels = { wild: [], tended: [], pruned: [] };
    for (const { height, crown, levels, whitewashed, pruned } of variants) {
      let model = known.get(levels.at(-1)!.first);
      if (model === undefined) {
        const read = levels.map(({ first, count, to }) => {
          return { first, count, to, bark: woodFirst(indices, vertices, first, count) };
        });
        // Three levels always: a missing near one is drawn with the next.
        while (read.length < 3) read.unshift({ ...read[0]! });
        model = models.push({ height, reach: crown, levels: read, pruned: !!pruned }) - 1;
        known.set(levels.at(-1)!.first, model);
      }
      groups[pruned ? 'pruned' : whitewashed ? 'tended' : 'wild'].push(model);
    }
    const any = [groups.wild, groups.tended, groups.pruned].find(list => list.length)!;
    if (!groups.wild.length) groups.wild = any;
    if (!groups.tended.length) groups.tended = groups.wild;
    if (!groups.pruned.length) groups.pruned = groups.tended;
    return groups;
  });
  return { species, models, vertices, indices, pictures };
}

/** The model of a plant: its seed picks one of the shapes its species has for such a place. */
export function modelOf(library: TreeLibrary, species: number, seed: number, look: number): number {
  const { wild, tended, pruned } = library.species[species]!;
  const isPruned = (look & LOOK_WIDTH) === PRUNED;
  const choice = isPruned ? pruned : look & LOOK_TENDED ? tended : wild;
  return choice[seed % choice.length]!;
}
