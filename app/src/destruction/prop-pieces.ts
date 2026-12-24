// Takes the merged street furniture of a tile apart again. A tile keeps all fences in one mesh and
// all poles in another; here their triangles are grouped back into single things. Pure arrays;
// generators, so the caller can spread the work over frames.

/** Corners closer than this are one corner, m. */
const WELD_M = 0.02;
/** Between two breaks the caller gets at most this many triangles or corners of work. */
const STRIDE = 512;
/** The same for finished pieces. */
const PIECE_STRIDE = 96;
const AXIS = 2 ** 17;

export interface Soup {
  /** World positions, three per vertex. */
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/** Triangles (their numbers in the index buffer) that belong together, with their bounds, m. */
export interface Piece {
  triangles: number[];
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export class Groups {
  private readonly parent: Int32Array;
  constructor(count: number) {
    this.parent = new Int32Array(count);
    for (let i = 0; i < count; i++) this.parent[i] = i;
  }
  root(i: number): number {
    const { parent } = this;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  }
  join(a: number, b: number): void {
    this.parent[this.root(a)] = this.root(b);
  }
}

/** Corner number → number of its place; corners of neighbouring triangles share a place. */
export function* weld(soup: Soup, triangles: readonly number[]): Generator<void, Int32Array> {
  const { positions, indices } = soup;
  const places = new Int32Array(triangles.length * 3);
  const known = new Map<number, number>();
  const [ox, oy, oz] = [0, 1, 2].map(axis => positions[indices[triangles[0]! * 3]! * 3 + axis]!);
  // Relative to the first corner a tile fits in 17 bits per axis, three of them in a double.
  const cell = (value: number, origin: number): number =>
    Math.round((value - origin) / WELD_M) + AXIS / 2;
  for (let c = 0; c < places.length; c++) {
    const v = indices[triangles[Math.floor(c / 3)]! * 3 + (c % 3)]! * 3;
    const key =
      (cell(positions[v]!, ox!) * AXIS + cell(positions[v + 1]!, oy!)) * AXIS +
      cell(positions[v + 2]!, oz!);
    let place = known.get(key);
    if (place === undefined) known.set(key, (place = known.size));
    places[c] = place;
    if (c % STRIDE === STRIDE - 1) yield;
  }
  return places;
}

/** Bounds of some triangles. */
export function measure({ positions, indices }: Soup, triangles: number[]): Piece {
  const piece: Piece = {
    triangles,
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
  };
  for (const t of triangles)
    for (let c = t * 3; c < t * 3 + 3; c++) {
      const v = indices[c]! * 3;
      const x = positions[v]!;
      const y = positions[v + 1]!;
      const z = positions[v + 2]!;
      if (x < piece.minX) piece.minX = x;
      if (y < piece.minY) piece.minY = y;
      if (z < piece.minZ) piece.minZ = z;
      if (x > piece.maxX) piece.maxX = x;
      if (y > piece.maxY) piece.maxY = y;
      if (z > piece.maxZ) piece.maxZ = z;
    }
  return piece;
}

function* collect(
  soup: Soup,
  triangles: readonly number[],
  groups: Groups,
): Generator<void, Piece[]> {
  const byRoot = new Map<number, number[]>();
  for (let t = 0; t < triangles.length; t++) {
    const root = groups.root(t);
    const list = byRoot.get(root);
    if (list) list.push(triangles[t]!);
    else byRoot.set(root, [triangles[t]!]);
    if (t % STRIDE === STRIDE - 1) yield;
  }
  const pieces: Piece[] = [];
  for (const own of byRoot.values()) {
    pieces.push(measure(soup, own));
    if (pieces.length % PIECE_STRIDE === 0) yield;
  }
  return pieces;
}

/** Things that touch nothing else: a pole, a bench leg, a lamp. */
export function* connectedPieces(
  soup: Soup,
  triangles: readonly number[],
): Generator<void, Piece[]> {
  const places = yield* weld(soup, triangles);
  const groups = new Groups(triangles.length);
  const firstAt = new Map<number, number>();
  for (let c = 0; c < places.length; c++) {
    const t = Math.floor(c / 3);
    const other = firstAt.get(places[c]!);
    if (other === undefined) firstAt.set(places[c]!, t);
    else groups.join(t, other);
    if (c % STRIDE === STRIDE - 1) yield;
  }
  return yield* collect(soup, triangles, groups);
}

/**
 * Sections of a run in which everything touches: fence panels, wires. Neighbouring sections meet
 * at upright edges only, so the triangles that share any other edge make one section.
 */
export function* sectionPieces(soup: Soup, triangles: readonly number[]): Generator<void, Piece[]> {
  const { positions, indices } = soup;
  const places = yield* weld(soup, triangles);
  const groups = new Groups(triangles.length);
  const firstOn = new Map<number, number>();
  for (let t = 0; t < triangles.length; t++) {
    for (let side = 0; side < 3; side++) {
      const next = (side + 1) % 3;
      const a = indices[triangles[t]! * 3 + side]! * 3;
      const b = indices[triangles[t]! * 3 + next]! * 3;
      const flat = Math.hypot(positions[a]! - positions[b]!, positions[a + 2]! - positions[b + 2]!);
      if (flat < 2 * WELD_M) continue;
      const from = places[t * 3 + side]!;
      const to = places[t * 3 + next]!;
      const edge = Math.min(from, to) * AXIS * 8 + Math.max(from, to);
      const other = firstOn.get(edge);
      if (other === undefined) firstOn.set(edge, t);
      else groups.join(t, other);
    }
    if (t % STRIDE === STRIDE - 1) yield;
  }
  return yield* collect(soup, triangles, groups);
}
