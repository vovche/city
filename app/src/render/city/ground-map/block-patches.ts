// The ground around blocks of flats: worn strips where cars leave the asphalt, trodden short cuts,
// a playground with sand, a place to dry clothes. Pure, runs in the worker.
import { CHANNEL, CROP, EARTH, HARD, type Channel } from './cover-kinds';
import { chance } from './plan-math';
import type { Patch, SpotKind, YardPlan } from './plan-types';
import { isLandmarkBox, type House, type TownIndex } from './town-index';

const LOWEST_M = 8.5;
const SMALLEST_M2 = 260;
const SHORTEST_M = 16;
/** The map lays asphalt this wide along both long walls, see 15_block_yards.py. */
export const APRON_M = 4.8;
/** One entrance serves this much of a block, m. */
const ENTRANCE_M = 15;
/** A playground stands this far behind the asphalt and needs this much room, m. */
const PLAY_M = 13;
const PLAY_ROOM_M = 9;
/** Two blocks closer than this share one playground, m. */
const SHARE_M = 48;
const FOOT_HALF_M = 0.6;

export const isBlock = (house: House): boolean =>
  house.heightM > LOWEST_M &&
  house.areaM2 >= SMALLEST_M2 &&
  house.halfLong * 2 >= SHORTEST_M &&
  !isLandmarkBox(house);

export interface Playground {
  x: number;
  z: number;
}

/** The free middle of the yard of a block, on the side that looks away from the street. */
export function playgroundOf(town: TownIndex, house: House): Playground | null {
  const away = yardSide(town, house);
  for (const sign of [away, -away])
    for (const along of [0, -0.5, 0.5]) {
      const off = sign * (house.halfShort + APRON_M + PLAY_M);
      const x = house.x + house.ux * along * house.halfLong - house.uz * off;
      const z = house.z + house.uz * along * house.halfLong + house.ux * off;
      if (town.roomAt(x, z, PLAY_ROOM_M + 3) < PLAY_ROOM_M + 2) continue;
      if ((town.roadAt(x, z)?.distance ?? 99) < PLAY_ROOM_M + 5) continue;
      return { x, z };
    }
  return null;
}

/** +1 or -1: the long wall that looks away from the nearest street. */
function yardSide(town: TownIndex, house: House): 1 | -1 {
  const reach = house.halfShort + 10;
  const distance = (sign: number) =>
    town.roadAt(house.x - house.uz * reach * sign, house.z + house.ux * reach * sign)?.distance ??
    Infinity;
  return distance(1) >= distance(-1) ? 1 : -1;
}

export function layBlockYard(town: TownIndex, house: House, plan: YardPlan): void {
  const { ux, uz, halfLong, halfShort } = house;
  const seed = Math.floor(chance(Math.round(house.x), Math.round(house.z)) * 65536);
  const roll = (n: number): number => chance(seed, n);
  const { patches, spots } = plan;
  /** World place of s along the block and b across it. */
  const at = (s: number, b: number) =>
    [house.x + ux * s - uz * b, house.z + uz * s + ux * b] as const;

  const add = (
    x: number,
    z: number,
    halfU: number,
    halfV: number,
    channel: Channel,
    kind: number,
    weight: number,
    round: number,
    ax = ux,
    az = uz,
  ): void => {
    const patch: Patch = {
      x,
      z,
      ux: ax,
      uz: az,
      halfU,
      halfV,
      round: Math.min(round, halfU, halfV),
      channel,
      weight,
      kind,
      turned: false,
      seed: Math.floor(roll(900 + patches.length) * 256),
    };
    patches.push(patch);
  };
  /** A foot path; people cut corners, so it swings a little to one side. */
  const walk = (x0: number, z0: number, x1: number, z1: number, weight: number, n: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 4 || length > 75) return;
    const swing = (roll(n) - 0.5) * Math.min(5, length * 0.18);
    const mx = (x0 + x1) / 2 - ((z1 - z0) / length) * swing;
    const mz = (z0 + z1) / 2 + ((x1 - x0) / length) * swing;
    for (const t of [0.15, 0.35, 0.5, 0.65, 0.85]) {
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      if (town.roomAt(px, pz, 2, house) < 1.5) return;
    }
    for (const [ax, az, bx, bz] of [
      [x0, z0, mx, mz],
      [mx, mz, x1, z1],
    ] as const) {
      const part = Math.hypot(bx - ax, bz - az) || 1;
      add(
        (ax + bx) / 2,
        (az + bz) / 2,
        part / 2 + FOOT_HALF_M,
        FOOT_HALF_M + 0.15 * roll(n + 1),
        CHANNEL.earth,
        EARTH.soil,
        weight,
        FOOT_HALF_M,
        (bx - ax) / part,
        (bz - az) / part,
      );
    }
  };
  const stand = (kind: SpotKind, x: number, z: number, yaw: number): void => {
    spots.push({ kind, x, z, yaw, seed: Math.floor(roll(700 + spots.length) * 256) });
  };

  const side = yardSide(town, house);
  const apron = halfShort + APRON_M;
  // Wheels leave the asphalt: grass worn thin everywhere, bare where the same car stands each night.
  for (const sign of [1, -1]) {
    const [x, z] = at(0, sign * (apron + 0.8));
    add(x, z, halfLong - 1, 1.5, CHANNEL.earth, EARTH.gravelly, 0.62, 1);
    const bays = Math.floor((halfLong * 2 - 6) / 6.5);
    for (let i = 0; i < bays; i++) {
      if (roll(20 + i + sign * 40) > (sign === side ? 0.42 : 0.2)) continue;
      const [px, pz] = at(-halfLong + 6 + i * 6.5, sign * (apron + 1.4));
      add(px, pz, 2.6, 2, CHANNEL.earth, EARTH.gravelly, 0.95, 0.9);
    }
  }
  // Between the blocks the grass is thin: children, dogs, short cuts.
  const [mx, mz] = at(0, side * (apron + 13));
  add(mx, mz, halfLong + 4, 13, CHANNEL.earth, EARTH.soil, 0.36, 6);
  // Around both ends, and a bed of flowers that somebody looks after.
  for (const sign of [1, -1]) {
    const [x, z] = at(sign * (halfLong + 2.2), 0);
    add(x, z, FOOT_HALF_M, apron + 0.5, CHANNEL.earth, EARTH.soil, 0.9, FOOT_HALF_M);
    if (roll(6 + sign) > 0.6) continue;
    const [fx, fz] = at(sign * (halfLong + 0.75), 0);
    add(fx, fz, 0.55, halfShort * 0.8, CHANNEL.bed, CROP.flowers, 1, 0.2);
  }

  const play = playgroundOf(town, house);
  const shared = [...town.housesWithin(house.x - 90, house.z - 90, house.x + 90, house.z + 90)]
    .filter(other => other !== house && isBlock(other))
    .flatMap(other => {
      const place = playgroundOf(town, other);
      return place ? [{ other, place }] : [];
    });
  const mine =
    play !== null &&
    !shared.some(
      ({ other, place }) =>
        other.id < house.id && Math.hypot(place.x - play.x, place.z - play.z) < SHARE_M,
    );
  if (play && mine) layPlayground(play);
  // Everybody walks to the playground that is there, their own or that of the neighbours.
  const goal =
    play &&
    (mine
      ? play
      : shared
          .map(({ place }) => place)
          .sort(
            (a, b) =>
              Math.hypot(a.x - play.x, a.z - play.z) - Math.hypot(b.x - play.x, b.z - play.z),
          )[0]);

  const entrances = Math.max(1, Math.round((halfLong * 2) / ENTRANCE_M));
  for (let i = 0; i < entrances; i++) {
    const s = -halfLong + ((i + 0.5) * halfLong * 2) / entrances;
    const [x, z] = at(s, side * apron);
    if (goal && (i === 0 || i === entrances - 1 || roll(50 + i) < 0.5))
      walk(x, z, goal.x, goal.z, 0.95, 60 + i * 2);
    if (roll(80 + i) < 0.4) {
      const [bx, bz] = at(s + 2.6, side * (apron + 0.7));
      stand('bench', bx, bz, Math.atan2(-uz * side, ux * side));
    }
  }
  // To the neighbours, from door to door.
  let visits = 0;
  for (const { other } of shared) {
    if (other.id < house.id || visits > 1) continue;
    const [x, z] = at(halfLong * (roll(140 + visits) - 0.5) * 1.4, side * apron);
    const theirs = yardSide(town, other) * (other.halfShort + APRON_M);
    const along = other.halfLong * (roll(150 + visits) - 0.5) * 1.4;
    const tx = other.x + other.ux * along - other.uz * theirs;
    const tz = other.z + other.uz * along + other.ux * theirs;
    if (Math.hypot(tx - x, tz - z) > 75) continue;
    visits++;
    walk(x, z, tx, tz, 0.95, 160 + visits * 2);
  }
  // Straight across the grass to the street.
  for (const sign of [1, -1]) {
    const [x, z] = at(sign * (halfLong + 1.6), -side * (apron - 0.5));
    const road = town.roadAt(x, z);
    if (road && road.distance > 5) {
      const reach = road.half + 1;
      const px = x - road.x;
      const pz = z - road.z;
      const far = Math.hypot(px, pz) || 1;
      const slide = (roll(100 + sign) - 0.5) * 24;
      walk(
        x,
        z,
        road.x + (px / far) * reach + road.dx * slide,
        road.z + (pz / far) * reach + road.dz * slide,
        0.9,
        110 + sign,
      );
    }
  }
  // A place to dry clothes beside the playground side.
  const off = side * (apron + 7);
  const [dx, dz] = at((roll(120) < 0.5 ? -1 : 1) * halfLong * 0.7, off);
  const free = (!goal || Math.hypot(goal.x - dx, goal.z - dz) > 13) && town.roomAt(dx, dz, 8) >= 6;
  if (free && (town.roadAt(dx, dz)?.distance ?? 99) > 6) {
    add(dx, dz, 4.5, 2.6, CHANNEL.earth, EARTH.soil, 0.72, 1);
    stand('drying_rack', dx, dz, Math.atan2(-uz, ux));
    if (roll(121) < 0.6) {
      const [cx, cz] = [dx + ux * 7.5, dz + uz * 7.5];
      add(cx, cz, 1.8, 1.3, CHANNEL.earth, EARTH.soil, 1, 0.8);
      stand('carpet_frame', cx, cz, Math.atan2(-uz, ux));
    }
  }

  function layPlayground({ x, z }: Playground): void {
    add(x, z, 9.5, 7.5, CHANNEL.earth, EARTH.soil, 0.7, 4);
    add(x, z, 6.4, 4.6, CHANNEL.earth, EARTH.sand, 1, 1.8);
    const put = (kind: SpotKind, s: number, b: number, turn: number) =>
      stand(kind, x + ux * s - uz * b, z + uz * s + ux * b, Math.atan2(-uz, ux) + turn);
    put('swing', -4, 0, 0);
    put('slide', 2.8, 2, Math.PI / 2);
    put('sandbox', 3.2, -2.4, 0);
    if (roll(130) < 0.6) put('climbing_arch', -0.4, -2.6, 0);
    put('bench', 0, 6.4, 0);
    put('bench', -5, -6.2, Math.PI);
  }
}

/** Beaten earth between rows of garages, a strip of paving around everything that is not a home. */
export function layHalo(house: House, plan: YardPlan): void {
  const { x, z, ux, uz, halfLong, halfShort, areaM2, heightM } = house;
  const seed = Math.floor(chance(Math.round(x), Math.round(z)) * 65536);
  const ring = (channel: Channel, kind: number, out: number, weight: number, round: number) =>
    plan.patches.push({
      x,
      z,
      ux,
      uz,
      halfU: halfLong + out,
      halfV: halfShort + out,
      round,
      channel,
      weight,
      kind,
      turned: false,
      seed: seed & 255,
    });
  const garages = heightM < 5 && halfLong > halfShort * 3 && halfLong > 9;
  if (garages) {
    ring(CHANNEL.earth, EARTH.gravelly, 7, 0.8, 3);
    ring(CHANNEL.earth, EARTH.gravelly, 4.5, 1, 1);
    return;
  }
  const small = areaM2 < 300;
  // Nothing grows in the shadow of the wall.
  ring(CHANNEL.earth, EARTH.soil, small ? 1.3 : 2.6, 0.6, 1);
  if (isBlock(house)) return;
  if (chance(seed, 5) < (areaM2 < 36 ? 0.15 : 0.7))
    ring(CHANNEL.hard, HARD.concrete, small ? 0.65 : 1.1, 1, 0);
  else ring(CHANNEL.earth, EARTH.soil, 0.7, 1, 0.3);
}
