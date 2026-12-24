// Decides whether a thing can stand where somebody wants it: on soft ground, clear of walls and of
// the things that stand already. Pure; the town answers through `Surroundings`.
import type { GroundBox } from '../../../drive/city-collision';
import { GROUND_KIND, type GroundKind } from '../ground-kinds';
import type { ThingModel } from './library-types';
import { CELL_M, type PlacedThing } from './thing-store';
import type { Wish } from './yard-things';

export interface Surroundings {
  /** `none` where no detailed tile is shown yet. */
  kindAt(x: number, z: number): GroundKind;
  /** A building or a car stands within `radius` of the place. */
  isBlocked(x: number, z: number, radius: number): boolean;
  heightAt(x: number, z: number): number;
}

export type Verdict = PlacedThing | 'later' | 'never';

/** Yards have neither asphalt nor railway in them; a thing on a path would be in the way. */
const FORBIDDEN: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.asphalt,
  GROUND_KIND.track,
  GROUND_KIND.paving,
  GROUND_KIND.path,
  GROUND_KIND.bank,
]);
const FORBIDDEN_ON_VERGE: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.asphalt,
  GROUND_KIND.paving,
  GROUND_KIND.bank,
]);
/** Free space around a thing, m. */
const GAP_M = 0.15;
/** The ground may fall this much under a thing: its feet are 25 cm long. */
const STEEPEST_M = 0.4;

/** A rectangle on the ground: middle, half sizes, its first axis. */
export interface Footprint {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  cos: number;
  sin: number;
}

export function footprintOf(
  { box }: Pick<ThingModel, 'box'>,
  { x, z, yaw }: Pick<Wish, 'x' | 'z' | 'yaw'>,
) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const mx = (box[0] + box[3]) / 2;
  const mz = (box[2] + box[5]) / 2;
  return {
    x: x + mx * cos + mz * sin,
    z: z - mx * sin + mz * cos,
    halfX: (box[3] - box[0]) / 2,
    halfZ: (box[5] - box[2]) / 2,
    cos,
    sin,
  } satisfies Footprint;
}

/** The wall x0, z0, x1, z1 of a model as the collision of the town wants it. */
export function wallOf(
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  thing: Pick<Wish, 'x' | 'z' | 'yaw'>,
): GroundBox {
  const print = footprintOf({ box: [x0, 0, z0, x1, 0, z1] }, thing);
  const { cos, sin } = print;
  return {
    cx: print.x,
    cz: print.z,
    ux: cos,
    uz: -sin,
    vx: sin,
    vz: cos,
    hu: print.halfX,
    hv: print.halfZ,
  };
}

/** Do two rectangles come closer than `gap`? Looks along the axes of both. */
export function meet(a: Footprint, b: Footprint, gap = 0): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const { cos, sin } of [a, b])
    for (const [ax, az] of [
      [cos, -sin],
      [sin, cos],
    ] as const) {
      const reach = [a, b].reduce(
        (sum, f) =>
          sum +
          f.halfX * Math.abs(ax * f.cos - az * f.sin) +
          f.halfZ * Math.abs(ax * f.sin + az * f.cos),
        gap,
      );
      if (Math.abs(dx * ax + dz * az) > reach) return false;
    }
  return true;
}

/** Remembers what stands, by cell. */
export function createThingPlaces(models: readonly ThingModel[], town: Surroundings) {
  const taken = new Map<string, Footprint[]>();
  const numbers = new Map(models.map(({ name }, i) => [name, i]));
  const cellOf = (v: number): number => Math.floor(v / CELL_M);

  function isTaken(print: Footprint): boolean {
    for (let cx = cellOf(print.x) - 1; cx <= cellOf(print.x) + 1; cx++)
      for (let cz = cellOf(print.z) - 1; cz <= cellOf(print.z) + 1; cz++)
        for (const other of taken.get(`${cx},${cz}`) ?? [])
          if (meet(print, other, GAP_M)) return true;
    return false;
  }

  return {
    /** Takes the ground without questions: the map says it stands there. */
    take(model: number, thing: Pick<Wish, 'x' | 'z' | 'yaw'>): void {
      const print = footprintOf(models[model]!, thing);
      const key = `${cellOf(print.x)},${cellOf(print.z)}`;
      const list = taken.get(key);
      if (list) list.push(print);
      else taken.set(key, [print]);
    },
    modelOf: (name: string): number | undefined => numbers.get(name),
    judge(wish: Wish): Verdict {
      const model = numbers.get(wish.name);
      if (model === undefined) return 'never';
      const forbidden = wish.onVerge ? FORBIDDEN_ON_VERGE : FORBIDDEN;
      const print = footprintOf(models[model]!, wish);
      const { halfX, halfZ, cos, sin } = print;
      // Points along the rim no farther apart than about a metre, and the middle.
      const across = Math.max(1, Math.ceil(halfX * 1.6));
      const along = Math.max(1, Math.ceil(halfZ * 1.6));
      let low = Infinity;
      let high = -Infinity;
      for (let i = 0; i <= across; i++)
        for (let k = 0; k <= along; k++) {
          const u = ((2 * i) / across - 1) * (halfX + GAP_M);
          const v = ((2 * k) / along - 1) * (halfZ + GAP_M);
          const x = print.x + u * cos + v * sin;
          const z = print.z - u * sin + v * cos;
          const kind = town.kindAt(x, z);
          if (kind === GROUND_KIND.none) return 'later';
          if (forbidden.has(kind) || town.isBlocked(x, z, GAP_M)) return 'never';
          const height = town.heightAt(x, z);
          low = Math.min(low, height);
          high = Math.max(high, height);
        }
      if (high - low > STEEPEST_M || isTaken(print)) return 'never';
      return { model, x: wish.x, y: (low + high) / 2, z: wish.z, yaw: wish.yaw, seed: wish.seed };
    },
  };
}

export type ThingPlaces = ReturnType<typeof createThingPlaces>;
