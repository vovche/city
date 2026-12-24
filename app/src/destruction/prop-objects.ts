// Puts the pieces of a tile together into things a car can hit: a lamp is a post, an arm and a
// head from two materials, a fence section is a panel with its plinth. Pure, no Babylon.
import type { GroundBox } from '../drive/city-collision';
import type { HitMaterial } from './crash-effects';
import { footprint } from './prop-box';
import { kindByShape, panelFeel, PROP_FEEL, type PropFamily, type PropKind } from './prop-families';
import { connectedPieces, Groups, sectionPieces, type Piece, type Soup } from './prop-pieces';

/** One material of a tile: some triangles of one mesh. `M` is whatever the owner draws. */
export interface PropSource<M = unknown> {
  mesh: M;
  soup: Soup;
  /** Two texture coordinates per vertex, for the fence atlas. */
  uvs: ArrayLike<number> | null;
  material: string;
  family: PropFamily;
  firstTriangle: number;
  triangleCount: number;
}

export interface PropPart<M = unknown> {
  source: PropSource<M>;
  piece: Piece;
  /** How many broken things hide it: a wire hangs on two poles. */
  hidden: number;
}

export interface PropObject<M = unknown> {
  /** The same thing after its tile was loaded again. */
  key: string;
  kind: PropKind;
  hit: HitMaterial;
  parts: PropPart<M>[];
  /** Wires that come down with the pole. */
  wires: PropPart<M>[];
  box: GroundBox;
  minY: number;
  maxY: number;
}

/** Parts of one thing overlap or nearly touch, m. */
const TOUCH_M = 0.1;
/** Panel, plinth and both posts halves share their middle, m. */
const SAME_MIDDLE_M = 0.15;
/** Longer things of welded parts are runs of a fence, m. */
const MAX_LENGTH_M = 7;
/** What starts higher above the ground hangs on a house, m. */
const STANDS_WITHIN_M = 0.7;
/** Cars hit what is lower than this above its foot, m. */
const CAR_REACH_M = 1.7;
/** A wire ends this close to the top of its pole, m. */
const WIRE_END_M = 1.8;
/** Cells of the neighbour search, m. */
const CELL_M = 4;
const STRIDE = 24;
const LIST_STRIDE = 512;

const cellKey = (x: number, z: number): number =>
  Math.floor(x / CELL_M) * 2 ** 20 + Math.floor(z / CELL_M);

/** Joins the pieces for which `together` holds; asks only about neighbours. */
function* joinNeighbours<M>(
  parts: readonly PropPart<M>[],
  margin: number,
  together: (a: Piece, b: Piece) => boolean,
): Generator<void, PropPart<M>[][]> {
  const groups = new Groups(parts.length);
  const cells = new Map<number, number[]>();
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i]!.piece;
    for (let x = a.minX - margin; ; x = Math.min(x + CELL_M, a.maxX + margin)) {
      for (let z = a.minZ - margin; ; z = Math.min(z + CELL_M, a.maxZ + margin)) {
        const key = cellKey(x, z);
        const cell = cells.get(key);
        if (!cell) cells.set(key, [i]);
        else if (cell.at(-1) !== i) {
          for (const j of cell) if (together(a, parts[j]!.piece)) groups.join(i, j);
          cell.push(i);
        }
        if (z >= a.maxZ + margin) break;
      }
      if (x >= a.maxX + margin) break;
    }
    if (i % STRIDE === STRIDE - 1) yield;
  }
  yield;
  const byRoot = new Map<number, PropPart<M>[]>();
  for (let i = 0; i < parts.length; i++) {
    const root = groups.root(i);
    const list = byRoot.get(root);
    if (list) list.push(parts[i]!);
    else byRoot.set(root, [parts[i]!]);
    if (i % LIST_STRIDE === LIST_STRIDE - 1) yield;
  }
  yield;
  return [...byRoot.values()];
}

const touching = (a: Piece, b: Piece): boolean =>
  a.minX <= b.maxX + TOUCH_M &&
  b.minX <= a.maxX + TOUCH_M &&
  a.minY <= b.maxY + TOUCH_M &&
  b.minY <= a.maxY + TOUCH_M &&
  a.minZ <= b.maxZ + TOUCH_M &&
  b.minZ <= a.maxZ + TOUCH_M;

const sameMiddle = (a: Piece, b: Piece): boolean =>
  Math.abs(a.minX + a.maxX - b.minX - b.maxX) < 2 * SAME_MIDDLE_M &&
  Math.abs(a.minZ + a.maxZ - b.minZ - b.maxZ) < 2 * SAME_MIDDLE_M;

const lengthOf = (p: Piece): number => Math.hypot(p.maxX - p.minX, p.maxZ - p.minZ);

/** The thing made of `parts`, or null when it is no obstacle: too big, or up on a house. */
function assemble<M>(
  parts: PropPart<M>[],
  groundAt: (x: number, z: number) => number,
): PropObject<M> | null {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { piece } of parts) {
    minY = Math.min(minY, piece.minY);
    maxY = Math.max(maxY, piece.maxY);
  }
  const box = footprint(
    parts.map(({ source, piece }) => ({ soup: source.soup, triangles: piece.triangles })),
    minY + CAR_REACH_M,
  );
  if (!box || minY > groundAt(box.cx, box.cz) + STANDS_WITHIN_M) return null;
  const leader = parts.find(part => part.source.family.role !== 'part');
  if (!leader) return null;
  const { family, material, uvs, soup } = leader.source;
  let kind: PropKind;
  let hit: HitMaterial;
  if (family.role === 'fence') {
    const corner = soup.indices[leader.piece.triangles[0]! * 3]!;
    // Half a strip inside the texture: the corner itself lies on the line between two strips.
    const v = uvs ? Math.min(0.999, uvs[corner * 2 + 1]!) : null;
    ({ kind, hit } = panelFeel(material, v));
  } else {
    kind =
      family.kind ??
      parts.find(part => part.source.family.kind)?.source.family.kind ??
      kindByShape(box.hu * 2, maxY - minY);
    hit = PROP_FEEL[kind].hit;
    if (kind === 'fence' && /metal/.test(material)) hit = 'metal';
  }
  const key = `${kind}:${box.cx.toFixed(1)}:${box.cz.toFixed(1)}:${minY.toFixed(1)}`;
  return { key, kind, hit, parts, wires: [], box, minY, maxY };
}

const isPole = ({ kind }: PropObject): boolean => kind === 'concretePole' || kind === 'woodPole';

/** Gives every pole the wires of the spans that end at it. */
function* hangWires<M>(
  wires: readonly PropPart<M>[],
  poles: readonly PropObject<M>[],
): Generator<void, void> {
  const cells = new Map<number, PropObject<M>[]>();
  for (const pole of poles)
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const key = cellKey(pole.box.cx + dx * CELL_M, pole.box.cz + dz * CELL_M);
        const cell = cells.get(key);
        if (cell) cell.push(pole);
        else cells.set(key, [pole]);
      }
  /** Ends of wires in the air: the middle of a span, where its halves meet. */
  const loose = new Map<string, number>();
  const spans = new Groups(wires.length);
  const owners = wires.map(() => new Set<PropObject<M>>());
  for (let i = 0; i < wires.length; i++) {
    const { source, piece } = wires[i]!;
    const { positions, indices } = source.soup;
    for (const t of piece.triangles)
      for (let c = t * 3; c < t * 3 + 3; c++) {
        const v = indices[c]! * 3;
        const x = positions[v]!;
        const z = positions[v + 2]!;
        const pole = cells
          .get(cellKey(x, z))
          ?.find(({ box }) => Math.hypot(box.cx - x, box.cz - z) < WIRE_END_M);
        if (pole) {
          owners[i]!.add(pole);
          continue;
        }
        const end = `${x.toFixed(1)}:${positions[v + 1]!.toFixed(1)}:${z.toFixed(1)}`;
        const other = loose.get(end);
        if (other === undefined) loose.set(end, i);
        else spans.join(i, other);
      }
    if (i % STRIDE === STRIDE - 1) yield;
  }
  yield;
  const spanOwners = new Map<number, Set<PropObject<M>>>();
  owners.forEach((own, i) => {
    const root = spans.root(i);
    const all = spanOwners.get(root) ?? new Set();
    for (const pole of own) all.add(pole);
    spanOwners.set(root, all);
  });
  wires.forEach((wire, i) => {
    for (const pole of spanOwners.get(spans.root(i))!) pole.wires.push(wire);
  });
}

/** All breakable things in the meshes of one tile. */
export function* findProps<M>(
  sources: readonly PropSource<M>[],
  groundAt: (x: number, z: number) => number,
): Generator<void, PropObject<M>[]> {
  const things: PropPart<M>[] = [];
  const panels: PropPart<M>[] = [];
  const wires: PropPart<M>[] = [];
  for (const source of sources) {
    const { soup, family, firstTriangle, triangleCount } = source;
    if (!triangleCount) continue;
    const runs = family.role === 'fence' || family.role === 'wire';
    const triangles: number[] = [];
    for (let i = 0; i < triangleCount; i++) {
      triangles.push(firstTriangle + i);
      if (i % (8 * LIST_STRIDE) === 0) yield;
    }
    yield;
    const pieces = yield* (runs ? sectionPieces : connectedPieces)(soup, triangles);
    const target = family.role === 'wire' ? wires : runs ? panels : things;
    for (const piece of pieces) {
      if (runs || lengthOf(piece) <= MAX_LENGTH_M) target.push({ source, piece, hidden: 0 });
      else if (family.role === 'stand')
        // A run of welded gates or rails: take it apart like a fence.
        for (const section of yield* sectionPieces(soup, piece.triangles))
          panels.push({ source, piece: section, hidden: 0 });
    }
    yield;
  }
  const objects: PropObject<M>[] = [];
  const add = (parts: PropPart<M>[]): void => {
    const object = assemble(parts, groundAt);
    if (object && object.box.hu * 2 <= MAX_LENGTH_M * 1.5) objects.push(object);
  };
  const joined = [
    ...(yield* joinNeighbours(things, TOUCH_M, touching)),
    ...(yield* joinNeighbours(panels, SAME_MIDDLE_M, sameMiddle)),
  ];
  for (let i = 0; i < joined.length; i++) {
    add(joined[i]!);
    if (i % STRIDE === STRIDE - 1) yield;
  }
  yield* hangWires(wires, objects.filter(isPole));
  return objects;
}
