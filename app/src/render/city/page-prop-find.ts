// Finds what a car can knock over in the parts of a tile, before the page is packed: the same
// search as on the classic path, on plain arrays, at once. Pure, runs in the worker.
import { propFamily } from '../../destruction/prop-families';
import { findProps, type PropObject, type PropSource } from '../../destruction/prop-objects';
import type { Piece } from '../../destruction/prop-pieces';
import { findKiosks } from './page-kiosks';
import type { SourcePart } from './page-source';

/** Triangles of one part that belong to a thing. */
export interface OwnedPiece {
  /** Index of the part in the tile. */
  part: number;
  triangles: readonly number[];
}

export interface FoundProp {
  id: string;
  pieces: OwnedPiece[];
  thing: PropObject;
  /** Indices in `FoundProps.wires`. */
  wires: number[];
}

export interface FoundProps {
  things: FoundProp[];
  wires: { id: string; pieces: OwnedPiece[] }[];
}

/** Hero buildings and landmarks have furniture of their own that belongs to them. */
const TILE_NODE = /^static\/okhtyrka\//;

/** Taller things without a family of their own are pipes down the wall of a house, m. */
const PIPE_M = 5;
/** Legs and seat of a bench: lamp metal, but no lamp, m. */
const SEAT_M = 1;
/** The backrest floats this close to its seat, m. */
const BACKREST_M = 0.4;

const isPipe = ({ parts, minY, maxY }: PropObject): boolean =>
  maxY - minY > PIPE_M && parts.every(({ source }) => /^(fence_metal|gate_)/.test(source.material));

/** The search sees a bench as a tiny lamp with a board above it: here they become one bench. */
function mendBenches<M>(objects: readonly PropObject<M>[]): PropObject<M>[] {
  const isSeat = ({ kind, minY, maxY }: PropObject): boolean =>
    kind === 'lamp' && maxY - minY < SEAT_M;
  const backs = objects.filter(({ kind }) => kind === 'bench');
  const used = new Set<PropObject<M>>();
  const benches = objects.filter(isSeat).map((seat): PropObject<M> => {
    const { cx, cz } = seat.box;
    const back = backs.find(({ box }) => Math.hypot(box.cx - cx, box.cz - cz) < BACKREST_M);
    if (back) used.add(back);
    return {
      ...seat,
      key: seat.key.replace('lamp', 'bench'),
      kind: 'bench',
      hit: 'wood',
      parts: [...seat.parts, ...(back?.parts ?? [])],
      maxY: Math.max(seat.maxY, back?.maxY ?? seat.maxY),
    };
  });
  return [...objects.filter(object => !isSeat(object) && !used.has(object)), ...benches];
}

const middle = (a: number, b: number): string => ((a + b) / 2).toFixed(1);
const wireId = ({ minX, minY, minZ, maxX, maxY, maxZ }: Piece): string =>
  `wire:${middle(minX, maxX)}:${middle(minY, maxY)}:${middle(minZ, maxZ)}`;

const finish = <T>(work: Generator<void, T>): T => {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
};

/** `groundAt` may answer NaN outside the terrain: there everything counts as standing. */
export function findPageProps(
  parts: readonly SourcePart[],
  groundAt: (x: number, z: number) => number,
): FoundProps {
  const sources: PropSource<number>[] = [];
  parts.forEach((part, i) => {
    const family = TILE_NODE.test(part.node) ? propFamily(part.material) : null;
    if (!family) return;
    sources.push({
      mesh: i,
      soup: part,
      uvs: part.uv,
      material: part.material,
      family,
      firstTriangle: 0,
      triangleCount: Math.floor(part.indices.length / 3),
    });
  });
  const tileParts = parts.map((part, i) => ({ part, i })).filter(e => TILE_NODE.test(e.part.node));
  const objects = [
    ...mendBenches(finish(findProps(sources, groundAt)).filter(object => !isPipe(object))),
    ...findKiosks(tileParts, groundAt),
  ] as PropObject<number>[];

  const owned = (list: PropObject<number>['parts']): OwnedPiece[] =>
    list.map(({ source, piece }) => ({ part: source.mesh, triangles: piece.triangles }));
  const wires: FoundProps['wires'] = [];
  const wireNumbers = new Map<string, number>();
  const things = new Map<string, FoundProp>();
  for (const object of objects) {
    const held = object.wires.map(wire => {
      const id = wireId(wire.piece);
      let number = wireNumbers.get(id);
      if (number === undefined) {
        number = wires.push({ id, pieces: owned([wire]) }) - 1;
        wireNumbers.set(id, number);
      } else if (wires[number]!.pieces.every(p => p.triangles !== wire.piece.triangles))
        wires[number]!.pieces.push(...owned([wire]));
      return number;
    });
    // Some things stand twice in the same place: they fall together.
    const twin = things.get(object.key);
    if (twin) {
      twin.pieces.push(...owned(object.parts));
      twin.wires.push(...held.filter(wire => !twin.wires.includes(wire)));
    } else
      things.set(object.key, {
        id: object.key,
        pieces: owned(object.parts),
        thing: object,
        wires: held,
      });
  }
  return { things: [...things.values()], wires };
}
