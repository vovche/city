// The static broad phase. Parked cars can be shoved and keep their original collider IDs.
import type { GroundBox } from './city-collision';
import type { ConvexQuad } from './drive-parts';

export const CELL_M = 80;
/** Probe squares must fit wholly inside a single broad-phase cell. */
const PROBE_M = CELL_M / 10;
const CACHE_SLOTS = 1024;
/** Spread adjacent rows and columns over the power-of-two cache. */
const COLUMN_STRIDE = 31;
/** Leave a fraction of a millimetre for rounding and the edge tolerance of resolveQuad. */
const BOUNDS_EPS_M = 1e-4;
export const PADDING_M = 3;
/** Two signed 26-bit bucket numbers fit exactly in a double. */
const BUCKET_KEY_STRIDE = 2 ** 26;
export const bucketKey = (ix: number, iz: number): number => ix * BUCKET_KEY_STRIDE + iz;

export const cellAt = (x: number, z: number) =>
  bucketKey(Math.floor(x / CELL_M), Math.floor(z / CELL_M));

const atCellEdge = (value: number) =>
  Math.abs(value - Math.round(value / CELL_M) * CELL_M) <= BOUNDS_EPS_M;

export interface IndexedBox extends GroundBox {
  kind: 'box';
  /** Building boxes are always solid, parked cars only where the tile is drawn near. */
  parked: boolean;
  carIndex: number;
  gated: boolean;
  rail?: boolean;
  railTop?: number;
  /** Part of a building with ways over and under it: who is above or below it passes. */
  span?: { bottom: number; top: number };
  /** Stops cars; walkers and bicycles pass. */
  carOnly?: boolean;
  /** Broken through: the way out, a unit vector. */
  broken?: { x: number; z: number } | undefined;
}

interface IndexedQuad {
  kind: 'quad';
  quad: ConvexQuad;
}

type IndexedCollider = IndexedBox | IndexedQuad;

type Cells = Map<number, number[]>;
type Bounds = { minX: number; minZ: number; maxX: number; maxZ: number };

/** Axis-aligned bounds of the rotated box, expanded by the query radius. */
export function overlapsBoxBounds(box: GroundBox, dx: number, dz: number, radius: number) {
  const reach = radius + BOUNDS_EPS_M;
  return (
    Math.abs(dx) <= Math.abs(box.ux) * box.hu + Math.abs(box.vx) * box.hv + reach &&
    Math.abs(dz) <= Math.abs(box.uz) * box.hu + Math.abs(box.vz) * box.hv + reach
  );
}

export function overlapsQuadBounds(q: ConvexQuad, x: number, z: number, radius: number) {
  const reach = radius + BOUNDS_EPS_M;
  return x >= q.minX - reach && x <= q.maxX + reach && z >= q.minZ - reach && z <= q.maxZ + reach;
}

function boxCells(box: GroundBox, out: Bounds) {
  const ex = Math.abs(box.ux) * box.hu + Math.abs(box.vx) * box.hv + PADDING_M;
  const ez = Math.abs(box.uz) * box.hu + Math.abs(box.vz) * box.hv + PADDING_M;
  out.minX = Math.floor((box.cx - ex) / CELL_M);
  out.maxX = Math.floor((box.cx + ex) / CELL_M);
  out.minZ = Math.floor((box.cz - ez) / CELL_M);
  out.maxZ = Math.floor((box.cz + ez) / CELL_M);
}

function insert(cells: Cells, id: number, index: number) {
  const list = cells.get(id);
  if (list) list.push(index);
  else cells.set(id, [index]);
}

function remove(cells: Cells, id: number, index: number) {
  const list = cells.get(id);
  if (!list) return;
  const at = list.indexOf(index);
  if (at >= 0) list.splice(at, 1);
  if (!list.length) cells.delete(id);
}

export function createCollisionGrid() {
  const colliders: IndexedCollider[] = [];
  const all: Cells = new Map();
  const cars: Cells = new Map();
  const rails: Cells = new Map();
  const from = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
  const to = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
  function addCells(index: number, bounds: Bounds, also?: Cells) {
    for (let ix = bounds.minX; ix <= bounds.maxX; ix++)
      for (let iz = bounds.minZ; iz <= bounds.maxZ; iz++) {
        const id = bucketKey(ix, iz);
        insert(all, id, index);
        if (also) insert(also, id, index);
      }
  }
  function add(entry: IndexedCollider) {
    staticProbe.invalidate();
    if (entry.kind === 'box' && entry.parked) carProbe.invalidate();
    const index = colliders.push(entry) - 1;
    if (entry.kind === 'quad') {
      const quad = entry.quad;
      addCells(index, {
        minX: Math.floor((quad.minX - PADDING_M) / CELL_M),
        maxX: Math.floor((quad.maxX + PADDING_M) / CELL_M),
        minZ: Math.floor((quad.minZ - PADDING_M) / CELL_M),
        maxZ: Math.floor((quad.maxZ + PADDING_M) / CELL_M),
      });
    } else {
      boxCells(entry, to);
      addCells(index, to, entry.parked ? cars : entry.rail ? rails : undefined);
    }
    return index;
  }
  /** Preserve insertion order if the car stays in the same cells. */
  function moveParked(index: number, box: GroundBox) {
    staticProbe.invalidate();
    carProbe.invalidate();
    const old = colliders[index] as IndexedBox;
    boxCells(old, from);
    boxCells(box, to);
    Object.assign(old, box);
    if (
      from.minX === to.minX &&
      from.maxX === to.maxX &&
      from.minZ === to.minZ &&
      from.maxZ === to.maxZ
    )
      return;
    for (let ix = from.minX; ix <= from.maxX; ix++)
      for (let iz = from.minZ; iz <= from.maxZ; iz++) {
        const id = bucketKey(ix, iz);
        remove(all, id, index);
        remove(cars, id, index);
      }
    addCells(index, to, cars);
  }

  // Each collider has PADDING_M of extra coverage. Until the first push, a smaller
  // circle can only touch shapes indexed in its own cell, even at an edge.
  function overlaps(index: number, x: number, z: number, radius: number) {
    const shape = colliders[index]!;
    return shape.kind === 'quad'
      ? overlapsQuadBounds(shape.quad, x, z, radius)
      : overlapsBoxBounds(shape, x - shape.cx, z - shape.cz, radius);
  }
  // The same wheel and crowd probes recur in a small part of an 80 m cell.
  // Cache only shape IDs. Each test still uses the exact position and live state.
  function probes(cells: Cells) {
    const cache: { x: number; z: number; version: number; indices: number[] }[] = [];
    let version = 0;
    return {
      invalidate() {
        version++;
      },
      mayTouch(x: number, z: number, radius: number) {
        if (radius > PADDING_M) return true;
        // An inclusive boarding distance can round to the limit just across a cell edge.
        // Keep the full ordered search there without widening the actual boarding range.
        if (radius >= PADDING_M - BOUNDS_EPS_M && (atCellEdge(x) || atCellEdge(z))) return true;
        const ix = Math.floor(x / PROBE_M),
          iz = Math.floor(z / PROBE_M);
        const slot = (ix * COLUMN_STRIDE + iz) & (CACHE_SLOTS - 1);
        let local = cache[slot];
        if (!local || local.x !== ix || local.z !== iz || local.version !== version) {
          const indices = local?.indices ?? [];
          indices.length = 0;
          const cx = (ix + 0.5) * PROBE_M,
            cz = (iz + 0.5) * PROBE_M;
          for (const index of cells.get(cellAt(cx, cz)) ?? EMPTY) {
            if (overlaps(index, cx, cz, PROBE_M / 2 + PADDING_M)) indices.push(index);
          }
          local = cache[slot] = { x: ix, z: iz, version, indices };
        }
        for (const index of local.indices) if (overlaps(index, x, z, radius)) return true;
        return false;
      },
    };
  }
  const staticProbe = probes(all);
  const carProbe = probes(cars);

  // A push can carry the circle into another cell. Keep the whole neighbourhood's
  // visit order, including repeated entries, whenever a first contact is possible.
  // Scratch belongs to one query at a time.
  const around: number[] = [];
  function nearby(cells: Cells, x: number, z: number, reach = 1): readonly number[] {
    const ix = Math.floor(x / CELL_M),
      iz = Math.floor(z / CELL_M);
    around.length = 0;
    for (let dx = -reach; dx <= reach; dx++)
      for (let dz = -reach; dz <= reach; dz++) {
        const bucket = cells.get(bucketKey(ix + dx, iz + dz));
        if (bucket) for (const index of bucket) around.push(index);
      }
    return around;
  }
  return {
    colliders,
    add,
    moveParked,
    nearby(x: number, z: number, radius: number) {
      return staticProbe.mayTouch(x, z, radius) ? nearby(all, x, z) : EMPTY;
    },
    nearbyRails(x: number, z: number, radius: number) {
      return radius > PADDING_M || rails.has(cellAt(x, z)) ? nearby(rails, x, z) : EMPTY;
    },
    mayTouchCar: carProbe.mayTouch,
    nearbyCars(x: number, z: number, reach = 1) {
      return nearby(cars, x, z, reach);
    },
  };
}

const EMPTY: readonly number[] = [];
