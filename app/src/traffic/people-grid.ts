// Where people are, for the drivers: a small spatial hash, refilled every step without allocating.

const CELL_M = 8;
const BUCKETS = 256;
const CAPACITY = 192;

export interface GridPerson {
  x: number;
  y: number;
  z: number;
  /** How far beside the carriageway they still count as about to step on a zebra, m. */
  margin: number;
}

export type AddPerson = (x: number, y: number, z: number, margin: number) => void;

export interface PeopleGrid {
  clear(): void;
  add: AddPerson;
  /** May visit somebody twice; the object is reused. True from `visit` stops the search. */
  some(x: number, z: number, radius: number, visit: (person: GridPerson) => boolean): boolean;
}

const bucketOf = (i: number, k: number): number =>
  (((i * 73856093) ^ (k * 19349663)) >>> 0) % BUCKETS;

export function createPeopleGrid(): PeopleGrid {
  const head = new Int16Array(BUCKETS).fill(-1);
  const next = new Int16Array(CAPACITY);
  const data = new Float64Array(CAPACITY * 4);
  const person: GridPerson = { x: 0, y: 0, z: 0, margin: 0 };
  let count = 0;
  return {
    clear() {
      head.fill(-1);
      count = 0;
    },
    add(x, y, z, margin) {
      if (count >= CAPACITY) return;
      const bucket = bucketOf(Math.floor(x / CELL_M), Math.floor(z / CELL_M));
      data[count * 4] = x;
      data[count * 4 + 1] = y;
      data[count * 4 + 2] = z;
      data[count * 4 + 3] = margin;
      next[count] = head[bucket]!;
      head[bucket] = count++;
    },
    some(x, z, radius, visit) {
      if (count === 0) return false;
      const lastI = Math.floor((x + radius) / CELL_M);
      const lastK = Math.floor((z + radius) / CELL_M);
      for (let i = Math.floor((x - radius) / CELL_M); i <= lastI; i++) {
        for (let k = Math.floor((z - radius) / CELL_M); k <= lastK; k++) {
          for (let n = head[bucketOf(i, k)]!; n >= 0; n = next[n]!) {
            person.x = data[n * 4]!;
            person.z = data[n * 4 + 2]!;
            if (Math.abs(person.x - x) > radius || Math.abs(person.z - z) > radius) continue;
            person.y = data[n * 4 + 1]!;
            person.margin = data[n * 4 + 3]!;
            if (visit(person)) return true;
          }
        }
      }
      return false;
    },
  };
}
