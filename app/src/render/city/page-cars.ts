// Takes the parked cars out that the generator baked into a tile: the game draws real ones in the
// same places. Some buildings are painted with the colours of cars, though: the seats of the
// stadium stand, the base of a corner house. They stay. Pure, runs in the worker.
import { footprint } from '../../destruction/prop-box';
import { Groups, connectedPieces, type Piece } from '../../destruction/prop-pieces';
import { isBakedCar } from './page-classify';
import type { SourcePart } from './page-source';

/** What rolls is a car, however long: in a full car park bumper touches bumper. */
const WHEEL = /^car_tyre$/;
/** A pane on its own was cut off its car at the edge of the tile. */
const PANE = /^car_glass$/;
/** No car is longer, m. */
const LONGEST_CAR_M = 7;
/** What starts higher above the ground is no car, m. */
const ON_GROUND_M = 1;
/** Body, glass, wheels and lamps of one car touch or nearly touch, m. */
const TOUCH_M = 0.1;
const CELL_M = 8;

interface CarPiece {
  part: number;
  piece: Piece;
}

const near = (a: Piece, b: Piece): boolean =>
  a.minX <= b.maxX + TOUCH_M &&
  b.minX <= a.maxX + TOUCH_M &&
  a.minY <= b.maxY + TOUCH_M &&
  b.minY <= a.maxY + TOUCH_M &&
  a.minZ <= b.maxZ + TOUCH_M &&
  b.minZ <= a.maxZ + TOUCH_M;

function join(pieces: readonly CarPiece[]): CarPiece[][] {
  const groups = new Groups(pieces.length);
  const cells = new Map<number, number[]>();
  pieces.forEach(({ piece }, i) => {
    const from = (v: number): number => Math.floor((v - TOUCH_M) / CELL_M);
    const to = (v: number): number => Math.floor((v + TOUCH_M) / CELL_M);
    for (let x = from(piece.minX); x <= to(piece.maxX); x++)
      for (let z = from(piece.minZ); z <= to(piece.maxZ); z++) {
        const key = x * 2 ** 20 + z;
        const cell = cells.get(key);
        if (!cell) cells.set(key, [i]);
        else {
          for (const j of cell) if (near(piece, pieces[j]!.piece)) groups.join(i, j);
          cell.push(i);
        }
      }
  });
  const bodies = new Map<number, CarPiece[]>();
  pieces.forEach((piece, i) => {
    const root = groups.root(i);
    const body = bodies.get(root);
    if (body) body.push(piece);
    else bodies.set(root, [piece]);
  });
  return [...bodies.values()];
}

function isCar(
  body: readonly CarPiece[],
  parts: readonly SourcePart[],
  groundAt: (x: number, z: number) => number,
): boolean {
  const made = (of: RegExp) => (piece: CarPiece) => of.test(parts[piece.part]!.material);
  if (body.some(made(WHEEL)) || body.every(made(PANE))) return true;
  const box = footprint(
    body.map(({ part, piece }) => ({ soup: parts[part]!, triangles: piece.triangles })),
    Infinity,
  );
  if (!box) return true;
  const foot = Math.min(...body.map(({ piece }) => piece.minY));
  // Outside the terrain the height is NaN: that says nothing against a car.
  const lifted = foot > groundAt(box.cx, box.cz) + ON_GROUND_M;
  return Math.max(box.hu, box.hv) * 2 <= LONGEST_CAR_M && !lifted;
}

/** The parts without their parked cars; parts that hold none are passed on as they are. */
export function withoutParkedCars(
  parts: readonly SourcePart[],
  groundAt: (x: number, z: number) => number,
): SourcePart[] {
  const pieces: CarPiece[] = [];
  parts.forEach((part, i) => {
    const count = Math.floor(part.indices.length / 3);
    if (!isBakedCar(part.material) || !count) return;
    const work = connectedPieces(
      part,
      Array.from({ length: count }, (_, t) => t),
    );
    let step = work.next();
    while (!step.done) step = work.next();
    for (const piece of step.value) pieces.push({ part: i, piece });
  });
  const kept = new Map<number, number[]>();
  for (const body of join(pieces)) {
    if (isCar(body, parts, groundAt)) continue;
    for (const { part, piece } of body) {
      const list = kept.get(part) ?? [];
      list.push(...piece.triangles);
      kept.set(part, list);
    }
  }
  return parts.flatMap((part, i) => {
    if (!isBakedCar(part.material)) return [part];
    const triangles = kept.get(i);
    if (!triangles) return [];
    const { indices } = part;
    triangles.sort((a, b) => a - b);
    return [
      {
        ...part,
        indices: Uint32Array.from(triangles.flatMap(t => [0, 1, 2].map(c => indices[t * 3 + c]!))),
      },
    ];
  });
}
