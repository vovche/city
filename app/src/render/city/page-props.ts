// The breakable things of a page as plain arrays: a tile has up to four thousand, and objects would
// cost the main thread milliseconds to receive. The worker fills it (page-prop-pack.ts), the store
// digs holes with it, the destruction reads what a car can hit. Pure.
import { PROP_FEEL, type PropKind } from '../../destruction/prop-families';
import type { HitMaterial } from '../../destruction/crash-effects';

export const PROP_KINDS = Object.keys(PROP_FEEL) as PropKind[];
export const PROP_HITS = [
  'metal',
  'wood',
  'stone',
  'glass',
] as const satisfies readonly HitMaterial[];

/** Numbers of `boxes` per thing. */
export const PROP_BOX = { x: 0, z: 1, ux: 2, uz: 3, hu: 4, hv: 5, minY: 6, maxY: 7 } as const;
export const PROP_BOX_FLOATS = 8;
/** Numbers of `heads` per lamp head: number of the thing, x, y, z. */
export const HEAD_FLOATS = 4;

export interface PageProps {
  /** Things number 0 to `things` - 1; the wires that hang on them follow. */
  things: number;
  wires: number;
  /** Their names, one after the other, and where each starts. The same whenever the tile loads. */
  ids: string;
  idStarts: Uint32Array;
  /** Hashes of the names in ascending order, and whose they are. */
  hashes: Uint32Array;
  hashed: Uint32Array;
  boxes: Float32Array;
  /** Around the middles of the things: x0, z0, x1, z1; and the things by square, see page-prop-squares.ts. */
  bounds: readonly [number, number, number, number];
  squareStarts: Uint32Array;
  squareOrder: Uint16Array;
  /** Index in `PROP_KINDS` and in `PROP_HITS`. */
  kinds: Uint8Array;
  hits: Uint8Array;
  /** Runs of the index buffer, pairs of first and count; of thing n from `runStarts[n]` pairs on. */
  runStarts: Uint32Array;
  runs: Uint32Array;
  /** Wires of a thing, as numbers of things. */
  wireStarts: Uint32Array;
  wireOf: Uint16Array;
  /** A copy of the corners that fly, in `LOOSE_BYTES`, from the middle of the box at `minY`. */
  cornerStarts: Uint32Array;
  corners: ArrayBuffer;
  /** Three corners per triangle, counted from the first corner of the thing. */
  indexStarts: Uint32Array;
  indices: Uint16Array;
  heads: Float32Array;
}

export const NO_PROPS: PageProps = {
  things: 0,
  wires: 0,
  ids: '',
  idStarts: new Uint32Array(1),
  hashes: new Uint32Array(0),
  hashed: new Uint32Array(0),
  boxes: new Float32Array(0),
  bounds: [0, 0, 0, 0],
  squareStarts: new Uint32Array(1),
  squareOrder: new Uint16Array(0),
  kinds: new Uint8Array(0),
  hits: new Uint8Array(0),
  runStarts: new Uint32Array(1),
  runs: new Uint32Array(0),
  wireStarts: new Uint32Array(1),
  wireOf: new Uint16Array(0),
  cornerStarts: new Uint32Array(1),
  corners: new ArrayBuffer(0),
  indexStarts: new Uint32Array(1),
  indices: new Uint16Array(0),
  heads: new Float32Array(0),
};

/** The memory that moves with the page; an empty list is shared by all pages without things. */
export const propBuffers = (props: PageProps): ArrayBuffer[] =>
  props === NO_PROPS
    ? []
    : Object.values(props as unknown as Record<string, unknown>).flatMap(value =>
        value instanceof ArrayBuffer
          ? [value]
          : ArrayBuffer.isView(value)
            ? [value.buffer as ArrayBuffer]
            : [],
      );

/** FNV-1a: 32 bits that spread short names well. */
function hashOf(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/** The names of a page and the way back from a name to its number, without an object per name. */
export function packNames(
  ids: readonly string[],
): Pick<PageProps, 'ids' | 'idStarts' | 'hashes' | 'hashed'> {
  const idStarts = new Uint32Array(ids.length + 1);
  ids.forEach((id, n) => (idStarts[n + 1] = idStarts[n]! + id.length));
  const all = ids.map(hashOf);
  const hashed = Uint32Array.from(ids.keys()).sort((a, b) => all[a]! - all[b]!);
  return { ids: ids.join(''), idStarts, hashed, hashes: Uint32Array.from(hashed, n => all[n]!) };
}

export const propId = ({ ids, idStarts }: PageProps, n: number): string =>
  ids.slice(idStarts[n], idStarts[n + 1]);

/** Number of a thing or wire by its name; undefined when the page does not have it. */
export function propNumber(props: PageProps, id: string): number | undefined {
  const { hashes, hashed } = props;
  const wanted = hashOf(id);
  let low = 0;
  let high = hashes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (hashes[middle]! < wanted) low = middle + 1;
    else high = middle;
  }
  for (; hashes[low] === wanted; low++) if (propId(props, hashed[low]!) === id) return hashed[low]!;
  return undefined;
}

/** Appends the index runs of a thing. */
export function propRuns(
  { runStarts, runs }: PageProps,
  n: number,
  out: (readonly [first: number, count: number])[],
): void {
  for (let r = runStarts[n]!; r < runStarts[n + 1]!; r++)
    out.push([runs[r * 2]!, runs[r * 2 + 1]!]);
}
