// Lets cars knock over the light things: benches and bins fly, swings and drying racks tip over.
// A thing in the air is the same row of the store in another place, so nothing is drawn twice.
import type { PropKind } from '../../../destruction/prop-families';
import type { DebrisBody, Prop, PropTown, Shard } from '../../../destruction/prop-stage';
import { VERTEX } from '../../../destruction/shards';
import type { ThingModel } from './library-types';
import { CELL_M, type ThingStore } from './thing-store';

export interface ThingProp extends Prop {
  readonly slot: number;
}

/** What a flying body carries instead of triangles. */
export class ThingToken {
  constructor(
    readonly slot: number,
    /** Middle of the box of the model, m. */
    readonly middle: readonly [number, number, number],
  ) {}
}

/** Slow cars push these over; the names say how they fall, not what they are. */
const KINDS: readonly (readonly [RegExp, PropKind, Prop['hit']])[] = [
  [/^bench/, 'bench', 'wood'],
  [/^(table|arbour|kennel|beehives|compost|seesaw|notice)/, 'bench', 'wood'],
  [/^(bicycle|stop_sign|cafe|wheelbarrow|scarecrow)/, 'sign', 'metal'],
  [/^(bin|barrel|swan|flower)/, 'bin', 'metal'],
  [/^(swing|slide|sandbox|climbing|carousel|pullup|carpet|drying|summer)/, 'woodPole', 'metal'],
];
/** Longest half size of a thing that falls, m. */
const REACH_M = 3.5;
/** Corners of a box as triangles that touch all eight: only its size matters. */
const CORNERS = [0, 7, 1, 2, 5, 3, 4, 6, 0];

export const kindOf = ({ name, feel }: ThingModel): (typeof KINDS)[number] | null =>
  feel === 'solid' || feel === 'soft' ? null : (KINDS.find(([names]) => names.test(name)) ?? null);

/** Rotation given row by row as a quaternion x, y, z, w. */
export function quaternionOf(r: ArrayLike<number>): [number, number, number, number] {
  const [xx, yy, zz] = [r[0]!, r[4]!, r[8]!];
  // The largest of the four is computed first: the others are divided by it.
  const four = [1 + xx - yy - zz, 1 - xx + yy - zz, 1 - xx - yy + zz, 1 + xx + yy + zz];
  const best = four.indexOf(Math.max(...four));
  const big = Math.sqrt(four[best]!) / 2;
  const k = 1 / (4 * big);
  const [a, b, c] = [(r[7]! - r[5]!) * k, (r[2]! - r[6]!) * k, (r[3]! - r[1]!) * k];
  const [xy, xz, yz] = [(r[1]! + r[3]!) * k, (r[2]! + r[6]!) * k, (r[5]! + r[7]!) * k];
  if (best === 0) return [big, xy, xz, a];
  if (best === 1) return [xy, big, yz, b];
  if (best === 2) return [xz, yz, big, c];
  return [a, b, c, big];
}

function createProp(
  store: ThingStore,
  models: readonly ThingModel[],
  slot: number,
): ThingProp | null {
  const thing = store.thingAt(slot);
  const model = thing && models[thing.model]!;
  const kind = model && kindOf(model);
  if (!thing || !model || !kind) return null;
  const { box, name } = model;
  const cos = Math.cos(thing.yaw);
  const sin = Math.sin(thing.yaw);
  const mx = (box[0] + box[3]) / 2;
  const mz = (box[2] + box[5]) / 2;
  return {
    slot,
    key: `thing:${name}:${thing.x.toFixed(1)}:${thing.z.toFixed(1)}`,
    kind: kind[1],
    hit: kind[2],
    box: {
      cx: thing.x + mx * cos + mz * sin,
      cz: thing.z - mx * sin + mz * cos,
      ux: cos,
      uz: -sin,
      vx: sin,
      vz: cos,
      hu: (box[3] - box[0]) / 2,
      hv: (box[5] - box[2]) / 2,
    },
    minY: thing.y,
    maxY: thing.y + box[4],
  };
}

/** Before the library is there the town has no things in it. */
export interface ThingTownSource {
  store: ThingStore;
  models: readonly ThingModel[];
  refreshSun(): void;
}

export function createThingTown(source: () => ThingTownSource | null): PropTown<ThingProp> {
  const props = new Map<number, ThingProp | null>();
  const broken = new Set<number>();
  let flying = new Set<number>();

  function place({ x, y, z, r, shards }: DebrisBody): number {
    const { slot, middle } = shards[0]!.of as ThingToken;
    const [mx, my, mz] = middle;
    source()!.store.setPose(
      slot,
      x - r[0]! * mx - r[1]! * my - r[2]! * mz,
      y - r[3]! * mx - r[4]! * my - r[5]! * mz,
      z - r[6]! * mx - r[7]! * my - r[8]! * mz,
      quaternionOf(r),
    );
    return slot;
  }

  return {
    stage: {
      read({ slot, box: { cx, cz, ux, uz, vx, vz, hu, hv } }) {
        const { store, models } = source()!;
        const thing = store.thingAt(slot)!;
        const { box } = models[thing.model]!;
        // Feet that reach into the ground would throw it up.
        const low = Math.max(box[1], 0);
        const vertices: number[] = [];
        for (const corner of CORNERS) {
          const u = corner & 1 ? hu : -hu;
          const v = corner & 2 ? hv : -hv;
          const row = new Array<number>(VERTEX).fill(0);
          row[0] = cx + ux * u + vx * v;
          row[1] = thing.y + (corner & 4 ? box[4] : low);
          row[2] = cz + uz * u + vz * v;
          vertices.push(...row);
        }
        const middle = [(box[0] + box[3]) / 2, (low + box[4]) / 2, (box[2] + box[5]) / 2] as const;
        return [{ of: new ThingToken(slot, middle), vertices } satisfies Shard];
      },
      takeOut: ({ slot }) => void broken.add(slot),
      putBack({ slot }) {
        broken.delete(slot);
        flying.delete(slot);
        source()?.store.resetPose(slot);
        source()?.refreshSun();
      },
      flush: () => undefined,
      lampHeads: () => [],
      wired: () => false,
      draw(bodies, repacked) {
        const town = source();
        if (!town) return;
        if (!repacked) {
          for (const body of bodies) if (!body.sleeping) place(body);
          return;
        }
        flying = new Set(bodies.map(place));
        // The oldest bodies make room for new ones; what they were stays away until it is put back.
        for (const slot of broken) town.store.setHidden(slot, !flying.has(slot));
        town.refreshSun();
      },
      dispose() {
        for (const slot of broken) source()?.store.resetPose(slot);
        broken.clear();
      },
    },
    openIndex: () => ({
      pump: () => undefined,
      forEachNear(x, z, reach, visit) {
        const town = source();
        if (!town) return;
        const margin = reach + REACH_M;
        const last = (v: number): number => Math.floor((v + margin) / CELL_M);
        for (let cx = Math.floor((x - margin) / CELL_M); cx <= last(x); cx++)
          for (let cz = Math.floor((z - margin) / CELL_M); cz <= last(z); cz++)
            for (const slot of town.store.cells.get(`${cx},${cz}`)?.slots ?? []) {
              let prop = props.get(slot);
              if (prop === undefined)
                props.set(slot, (prop = createProp(town.store, town.models, slot)));
              if (!prop) continue;
              if (Math.abs(prop.box.cx - x) < margin && Math.abs(prop.box.cz - z) < margin)
                visit(prop);
            }
      },
      pending: () => 0,
      slowestMs: () => 0,
      count: () => source()?.store.count ?? 0,
      clear: () => props.clear(),
    }),
  };
}

export const THING_RULES = {
  ownsThing: (thing: Prop): boolean => 'slot' in thing,
  ownsShard: (of: unknown): boolean => of instanceof ThingToken,
};
