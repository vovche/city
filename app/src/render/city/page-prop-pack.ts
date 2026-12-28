// Turns the things that were found and the packed page into the plain arrays of page-props.ts: where
// their holes are, and a small copy of the corners that fly. Pure, runs in the worker.
import type { PropObject } from '../../destruction/prop-objects';
import { connectedPieces } from '../../destruction/prop-pieces';
import { LOOSE, LOOSE_BYTES, looseStep } from './loose-format';
import {
  CELLS_PER_SIDE,
  FINE_CELLS,
  FRAME_WORDS,
  HEIGHT_STEPS,
  KEY_FRAME_BITS,
  POSITION_BYTES,
  SURFACE_BYTES,
  type CityPage,
  type PageThing,
} from './page-format';
import type { FoundProps } from './page-prop-find';
import { sortIntoSquares } from './page-prop-squares';
import {
  NO_PROPS,
  PROP_BOX_FLOATS,
  PROP_HITS,
  PROP_KINDS,
  packNames,
  type PageProps,
} from './page-props';

const LAMP_HEAD = 'lamp_head';
/** Everything of a kiosk above this belongs to its roof, m above the foot of its walls. */
const KIOSK_WALL_M = 2.5;
/** Part numbers are bytes. */
const MAX_PART = 255;

type Packed = Omit<CityPage, 'props'>;

/** Reads places of a page back into the world. */
function placeReader(page: Packed): (v: number, out: number[]) => void {
  const place = new Int16Array(page.vertices, 0, page.vertexCount * 4);
  const [x0, z0, x1] = page.bounds;
  const cell = (x1 - x0) / CELLS_PER_SIDE;
  return (v, out) => {
    const frame = place[v * 4 + 3]! & ((1 << KEY_FRAME_BITS) - 1);
    const fine = frame < FINE_CELLS;
    const o = (frame - FINE_CELLS) * FRAME_WORDS;
    const step = fine ? 1 / page.fineSteps : page.frames[o + 2]!;
    const x = fine ? x0 + ((frame % CELLS_PER_SIDE) + 0.5) * cell : page.frames[o]!;
    const z = fine ? z0 + (Math.floor(frame / CELLS_PER_SIDE) + 0.5) * cell : page.frames[o + 1]!;
    out[0] = place[v * 4]! * step + x;
    out[1] = place[v * 4 + 1]! / HEIGHT_STEPS;
    out[2] = place[v * 4 + 2]! * step + z;
  };
}

/** The side of a house a triangle is on: its unit normal in halves, before or behind the middle. */
function facing(positions: readonly number[], [a, b, c]: readonly number[]): string {
  const at = (corner: number, axis: number): number => positions[corner * 3 + axis]!;
  const [ux, uy, uz] = [0, 1, 2].map(k => at(b!, k) - at(a!, k)) as [number, number, number];
  const [vx, vy, vz] = [0, 1, 2].map(k => at(c!, k) - at(a!, k)) as [number, number, number];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(...n) || 1;
  const ahead = n[0]! * at(a!, 0) + n[2]! * at(a!, 2) > 0;
  return [...n.map(value => Math.round((value / length) * 2)), ahead].join(':');
}

/** Part of every triangle: parts come apart. By connection, a kiosk by the side it shows. */
function numberParts(
  kind: PropObject['kind'],
  positions: readonly number[],
  looks: readonly number[],
  indices: readonly number[],
): Uint8Array {
  const out = new Uint8Array(indices.length / 3);
  if (kind === 'kiosk') {
    const known = new Map<string, number>();
    for (let t = 0; t < out.length; t++) {
      const corners = indices.slice(t * 3, t * 3 + 3);
      // Roof and sign stay whole, walls fall one by one. The roof starts where the walls end.
      const isRoof = corners.every(corner => positions[corner * 3 + 1]! > KIOSK_WALL_M);
      const side = isRoof ? 'roof' : `${looks[corners[0]!]}:${facing(positions, corners)}`;
      let part = known.get(side);
      if (part === undefined) known.set(side, (part = known.size));
      out[t] = part;
    }
  }
  if (kind !== 'shelter') return out;
  let next = 0;
  for (const look of new Set(looks)) {
    const triangles = [...out.keys()].filter(t => looks[indices[t * 3]!] === look);
    const work = connectedPieces({ positions, indices }, triangles);
    let step = work.next();
    while (!step.done) step = work.next();
    for (const piece of step.value) {
      for (const t of piece.triangles) out[t] = Math.min(next, MAX_PART);
      next++;
    }
  }
  return out;
}

export function packProps(
  page: Packed,
  found: FoundProps,
  things: readonly PageThing[],
): PageProps {
  if (!found.things.length) return NO_PROPS;
  const runsById = new Map(things.map(({ id, runs }) => [id, runs]));
  const count = found.things.length;
  const total = count + found.wires.length;
  const ids = [...found.things, ...found.wires].map(({ id }) => id);
  const runStarts = new Uint32Array(total + 1);
  const runs: number[] = [];
  ids.forEach((id, n) => {
    for (const [first, length] of runsById.get(id) ?? []) runs.push(first, length);
    runStarts[n + 1] = runs.length / 2;
  });

  const boxes = new Float32Array(count * PROP_BOX_FLOATS);
  const kinds = new Uint8Array(count);
  const hits = new Uint8Array(count);
  const wireStarts = new Uint32Array(count + 1);
  const wireOf: number[] = [];
  const cornerStarts = new Uint32Array(count + 1);
  const indexStarts = new Uint32Array(count + 1);
  const heads: number[] = [];
  const indices: number[] = [];
  /** Page vertex of every corner, with the part it belongs to. */
  const corners: number[] = [];
  const parts: number[] = [];
  const index =
    page.indexBytes === 2 ? new Uint16Array(page.indices) : new Uint32Array(page.indices);
  const placeAt = placeReader(page);
  const keys = new Uint16Array(page.vertices, 0, page.vertexCount * 4);
  const surface = new Uint32Array(page.vertices, page.vertexCount * POSITION_BYTES);
  const byVertex = new Uint32Array(page.vertexCount);
  const at = [0, 0, 0];

  found.things.forEach(({ thing, wires }, n) => {
    const { box, minY, maxY, kind, hit } = thing;
    boxes.set([box.cx, box.cz, box.ux, box.uz, box.hu, box.hv, minY, maxY], n * PROP_BOX_FLOATS);
    kinds[n] = PROP_KINDS.indexOf(kind);
    hits[n] = Math.max(0, (PROP_HITS as readonly string[]).indexOf(hit));
    for (const wire of wires) wireOf.push(count + wire);
    wireStarts[n + 1] = wireOf.length;
    for (const { source, piece } of thing.parts)
      if (source.material === LAMP_HEAD)
        heads.push(
          n,
          (piece.minX + piece.maxX) / 2,
          (piece.minY + piece.maxY) / 2,
          (piece.minZ + piece.maxZ) / 2,
        );

    // Only kiosks and shelters need to split a vertex between parts.
    // Other props use part zero, so the page vertex alone identifies a corner.
    const split: number[] | null = kind === 'kiosk' || kind === 'shelter' ? [] : null;
    const base = corners.length;
    for (let r = runStarts[n]!; r < runStarts[n + 1]!; r++) {
      const first = runs[r * 2]!;
      const end = first + runs[r * 2 + 1]!;
      for (let i = first; i < end; i++) {
        const v = index[i]!;
        if (split) {
          split.push(v);
          continue;
        }
        // One-based page-wide corner numbers let us reuse the table across props.
        if (byVertex[v]! <= base) {
          byVertex[v] = corners.push(v);
          parts.push(0);
        }
        indices.push(byVertex[v]! - base - 1);
      }
    }
    if (split) {
      const vertices = [...new Set(split)];
      const numbers = new Map(vertices.map((v, i) => [v, i]));
      const partOf = numberParts(
        kind,
        vertices.flatMap(v => {
          placeAt(v, at);
          return [at[0]! - box.cx, at[1]! - minY, at[2]! - box.cz];
        }),
        vertices.map(v => keys[v * 4 + 3]! >> KEY_FRAME_BITS),
        split.map(v => numbers.get(v)!),
      );
      // Walls share the corners of a house: a corner is copied once per part.
      const local = new Map<number, number>();
      split.forEach((v, i) => {
        const part = partOf[Math.floor(i / 3)]!;
        const name = v * (MAX_PART + 1) + part;
        let corner = local.get(name);
        if (corner === undefined) {
          local.set(name, (corner = local.size));
          corners.push(v);
          parts.push(part);
        }
        indices.push(corner);
      });
    }
    cornerStarts[n + 1] = corners.length;
    indexStarts[n + 1] = indices.length;
  });

  const copy = new ArrayBuffer(corners.length * LOOSE_BYTES);
  const place = new Int16Array(copy);
  const words = new Uint16Array(copy);
  const bytes = new Int8Array(copy);
  const copied = new Uint32Array(copy);
  for (let n = 0; n < count; n++) {
    const b = n * PROP_BOX_FLOATS;
    for (let c = cornerStarts[n]!; c < cornerStarts[n + 1]!; c++) {
      const v = corners[c]!;
      const word = (c * LOOSE_BYTES) / 2;
      placeAt(v, at);
      place[word] = looseStep(at[0]! - boxes[b]!);
      place[word + 1] = looseStep(at[1]! - boxes[b + 6]!);
      place[word + 2] = looseStep(at[2]! - boxes[b + 1]!);
      words[word + 3] = keys[v * 4 + 3]! >> KEY_FRAME_BITS;
      // Both surface runs are word-aligned. Copy raw bits without a view per corner.
      const from = v * (SURFACE_BYTES / 4);
      const to = (c * LOOSE_BYTES + LOOSE.normal) / 4;
      for (let i = 0; i < SURFACE_BYTES / 4; i++) copied[to + i] = surface[from + i]!;
      bytes[c * LOOSE_BYTES + LOOSE.part] = parts[c]!;
    }
  }
  return {
    things: count,
    wires: found.wires.length,
    ...packNames(ids),
    boxes,
    ...sortIntoSquares(boxes, count),
    kinds,
    hits,
    runStarts,
    runs: Uint32Array.from(runs),
    wireStarts,
    wireOf: Uint16Array.from(wireOf),
    cornerStarts,
    corners: copy,
    indexStarts,
    indices: Uint16Array.from(indices),
    heads: Float32Array.from(heads),
  };
}
