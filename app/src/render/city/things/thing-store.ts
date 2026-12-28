// All things that stand somewhere, in cells: what the layer looks through every frame, and the
// numbers of every thing for the GPU. Pure.
import type { ThingModel } from './library-types';

/** Side of a cell, m: small enough to cull well, large enough to keep the list of cells short. */
export const CELL_M = 64;
/** Floats per thing on the GPU: place in its cell and paint, turn, cell and seed. */
export const RECORD_TEXELS = 3;
const RECORD_FLOATS = RECORD_TEXELS * 4;
/** Things per line of the texture they are kept in. */
export const LINE_THINGS = 256;

export interface PlacedThing {
  /** Index into the models of the library. */
  model: number;
  x: number;
  /** Height of the ground under it, m. */
  y: number;
  z: number;
  /** Its front looks to (-sin yaw, -cos yaw). */
  yaw: number;
  /** 0-1: chooses its paint and its wear. */
  seed: number;
}

export interface ThingCell {
  /** Smallest and largest corner of everything in it, m. */
  readonly box: Float32Array;
  /** Numbers of its things. */
  readonly slots: number[];
}

export interface ThingStore {
  readonly cells: ReadonlyMap<string, ThingCell>;
  /** By slot: model, place of the middle in the world, half of the size. */
  readonly model: Int16Array;
  readonly place: Float64Array;
  readonly records: Float32Array;
  /** Numbers of the lines of `LINE_THINGS` records that the GPU does not have yet. */
  readonly dirty: Set<number>;
  readonly count: number;
  /** Changes to positions or visibility, independent of GPU record uploads. */
  readonly revision: number;
  /** Returns the slot, or -1 when the store is full. */
  add(thing: PlacedThing): number;
  remove(slot: number): void;
  /** Hides it without giving the slot away: it lies elsewhere as debris. */
  setHidden(slot: number, hidden: boolean): void;
  /** Moves it without giving it another cell: it was knocked over. */
  setPose(slot: number, x: number, y: number, z: number, turn: readonly number[]): void;
  /** Stands it up again. */
  resetPose(slot: number): void;
  thingAt(slot: number): PlacedThing | null;
}

const NOTHING = -1;

/** Half of the diagonal of a model, m. */
export const halfSize = ({ box }: ThingModel): number =>
  Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;

export const paintOf = ({ paints }: ThingModel, seed: number): number => {
  // One more choice than there are other paints: the paint of the model itself.
  const chosen = Math.floor(((seed * 7.31) % 1) * (paints.length + 1));
  return chosen === 0 ? NOTHING : paints[chosen - 1]!;
};

export function createThingStore(models: readonly ThingModel[], capacity: number): ThingStore {
  const cells = new Map<string, ThingCell>();
  const model = new Int16Array(capacity).fill(NOTHING);
  const place = new Float64Array(capacity * 3);
  const records = new Float32Array(capacity * RECORD_FLOATS);
  const things = new Array<PlacedThing | undefined>(capacity);
  const free: number[] = [];
  let next = 0;
  let revision = 0;
  const dirty = new Set<number>();
  const store: ThingStore = {
    cells,
    model,
    place,
    records,
    dirty,
    get count() {
      return next - free.length;
    },
    get revision() {
      return revision;
    },
    add(thing: PlacedThing): number {
      const about = models[thing.model]!;
      const slot = free.pop() ?? (next < capacity ? next++ : NOTHING);
      if (slot === NOTHING) return NOTHING;
      things[slot] = thing;
      model[slot] = thing.model;
      records[slot * RECORD_FLOATS + 3] = paintOf(about, thing.seed);
      records[slot * RECORD_FLOATS + 10] = thing.seed;
      store.resetPose(slot);
      const cx = Math.floor(thing.x / CELL_M);
      const cz = Math.floor(thing.z / CELL_M);
      const key = `${cx},${cz}`;
      let cell = cells.get(key);
      if (!cell) {
        const all = Infinity;
        cell = { box: new Float32Array([all, all, all, -all, -all, -all]), slots: [] };
        cells.set(key, cell);
      }
      cell.slots.push(slot);
      // Room for what is thrown about, too.
      const wide = Math.hypot(
        Math.max(-about.box[0], about.box[3]),
        Math.max(-about.box[2], about.box[5]),
      );
      const low = [thing.x - wide, thing.y + about.box[1], thing.z - wide];
      const high = [thing.x + wide, thing.y + about.box[4], thing.z + wide];
      for (let k = 0; k < 3; k++) {
        cell.box[k] = Math.min(cell.box[k]!, low[k]!);
        cell.box[k + 3] = Math.max(cell.box[k + 3]!, high[k]!);
      }
      return slot;
    },
    remove(slot: number): void {
      const thing = things[slot];
      if (!thing) return;
      const key = `${Math.floor(thing.x / CELL_M)},${Math.floor(thing.z / CELL_M)}`;
      const cell = cells.get(key)!;
      cell.slots.splice(cell.slots.indexOf(slot), 1);
      if (!cell.slots.length) cells.delete(key);
      things[slot] = undefined;
      model[slot] = NOTHING;
      free.push(slot);
      revision++;
    },
    setHidden(slot: number, hidden: boolean): void {
      const thing = things[slot];
      if (!thing) return;
      const value = hidden ? NOTHING : thing.model;
      if (model[slot] === value) return;
      model[slot] = value;
      revision++;
    },
    setPose(slot: number, x: number, y: number, z: number, turn: readonly number[]): void {
      const o = slot * RECORD_FLOATS;
      const cx = Math.floor(x / CELL_M);
      const cz = Math.floor(z / CELL_M);
      place[slot * 3] = x;
      place[slot * 3 + 1] = y;
      place[slot * 3 + 2] = z;
      records[o] = x - cx * CELL_M;
      records[o + 1] = y;
      records[o + 2] = z - cz * CELL_M;
      for (let k = 0; k < 4; k++) records[o + 4 + k] = turn[k]!;
      records[o + 8] = cx;
      records[o + 9] = cz;
      dirty.add(Math.floor(slot / LINE_THINGS));
      revision++; // add and resetPose also come through here
    },
    resetPose(slot: number): void {
      const thing = things[slot];
      if (!thing) return;
      const { x, y, z, yaw } = thing;
      model[slot] = thing.model;
      store.setPose(slot, x, y, z, [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
    },
    thingAt: (slot: number) => things[slot] ?? null,
  };
  return store;
}
