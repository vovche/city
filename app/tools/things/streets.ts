// Things along the streets: benches and bins on the edge of the pavement, stops, kiosks, pumps.
import { chance } from '../../src/render/city/ground-map/plan-math';
import { SOFT, SOFT_OR_PAVED, yawTowards, type Kinds, type Site } from './site';

type Axis = readonly (readonly [number, number])[];
export type Road = readonly [kind: string, axis: Axis];

/** The ring in the middle of the town and what counts as its centre, m. */
const CENTRE = [554, 339] as const;
const CENTRE_M = 1100;
/** Beyond this the stops are the old ones of concrete, m. */
const OLD_STOPS_M = 1700;
/** Things stand between these distances from the axis, m. */
const NEAREST_M = 3.4;
const FARTHEST_M = 13;
const STEP_M = 0.25;
/** Room for two people with a pram in front of whatever stands on a pavement, m. */
const WALK_M = 1.7;
const STOP_EVERY_M = 480;

const MAIN = /^(primary|secondary|tertiary)$/;
const HOMES = /^(residential|living_street|unclassified)$/;

const fromCentre = (x: number, z: number): number => Math.hypot(x - CENTRE[0], z - CENTRE[1]);

/** What follows each other along a main street; a list stands side by side. */
const CENTRE_ORDER: readonly (readonly string[])[] = [
  ['bench_c', 'bin_c'],
  ['planter'],
  ['bench_a', 'bin_a'],
  ['bicycle_rack'],
  ['bench_c', 'bin_c'],
  ['flower_bed_round'],
  ['kiosk_b', 'cafe_table', 'bin_c'],
  ['planter', 'bench_c'],
  ['notice_board'],
  ['bench_a', 'bin_a'],
  ['kiosk_a', 'bin_a'],
  ['planter'],
];
const OUTER_ORDER: readonly (readonly string[])[] = [
  ['bench_a', 'bin_a'],
  ['notice_board'],
  ['bench_b'],
  ['flower_bed'],
  ['kiosk_a', 'bin_a'],
  ['gas_box'],
];
const HOME_ORDER: readonly (readonly string[])[] = [
  ['water_pump'],
  ['bench_b'],
  ['gas_box'],
  ['transformer_box'],
  ['notice_board', 'bench_b'],
  ['flower_bed'],
];

interface Stand {
  x: number;
  z: number;
  /** Unit vector along the street, and the one towards its axis. */
  ax: number;
  az: number;
  nx: number;
  nz: number;
}

/** Points along both sides of a road, `step` apart. */
function* standsOf(axis: Axis, step: number, offset: number): Generator<Stand & { at: number }> {
  let passed = 0;
  let next = offset;
  for (let i = 1; i < axis.length; i++) {
    const [x0, z0] = axis[i - 1]!;
    const [x1, z1] = axis[i]!;
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (!length) continue;
    const [ax, az] = [(x1 - x0) / length, (z1 - z0) / length];
    for (; next < passed + length; next += step) {
      const t = next - passed;
      yield { x: x0 + ax * t, z: z0 + az * t, ax, az, nx: 0, nz: 0, at: next };
    }
    passed += length;
  }
}

/**
 * Where the back of a thing of this depth goes on one side of the street: on the grass right behind
 * the pavement, or at the far edge of a wide one. Null where neither is there.
 */
function edgeOf({ town }: Site, { x, z, nx, nz }: Stand, depth: number): number | null {
  const kind = (d: number) => town.kindAt(x - nx * d, z - nz * d);
  let paved = 0;
  for (let d = NEAREST_M; d < FARTHEST_M; d += STEP_M) {
    const hard = SOFT_OR_PAVED.has(kind(d)) && !SOFT.has(kind(d));
    const blocked = town.isTaken(x - nx * d, z - nz * d);
    if (hard && !blocked) {
      paved += STEP_M;
      continue;
    }
    if (paved < 0.9) {
      paved = 0;
      continue;
    }
    if (!blocked && SOFT.has(kind(d))) return d + 0.35 + depth / 2;
    if (paved > WALK_M + depth + 0.4) return d - 0.4 - depth / 2;
    return null;
  }
  return null;
}

const DEPTH_M: Record<string, number> = { kiosk_a: 2.4, kiosk_b: 2.4, cafe_table: 2.7 };
const HALF_WIDTH_M: Record<string, number> = { kiosk_a: 1.5, kiosk_b: 1.3, cafe_table: 1.4 };
const depthOf = (name: string): number => DEPTH_M[name] ?? 0.9;
const halfOf = (name: string): number => HALF_WIDTH_M[name] ?? (/bin/.test(name) ? 0.35 : 1.1);

/** Puts a group side by side; true when its first one stands. */
function putGroup(site: Site, stand: Stand, names: readonly string[], kinds: Kinds): boolean {
  const yaw = yawTowards(stand.nx, stand.nz);
  let along = 0;
  let last = 0;
  for (const [i, name] of names.entries()) {
    if (i) along += last + halfOf(name) + 0.35;
    last = halfOf(name);
    const here = { ...stand, x: stand.x + stand.ax * along, z: stand.z + stand.az * along };
    const d = edgeOf(site, here, depthOf(name));
    const placed =
      d !== null &&
      site.putRare(name, here.x - here.nx * d, here.z - here.nz * d, yaw, kinds, 0.12);
    if (!placed && !i) return false;
  }
  return true;
}

function furnish(
  site: Site,
  axis: Axis,
  order: readonly (readonly string[])[],
  every: number,
  id: number,
  accept: (x: number, z: number) => boolean,
): void {
  for (const side of [1, -1]) {
    let turn = Math.floor(chance(id, side) * order.length);
    let free = every * chance(id, side + 5);
    for (const point of standsOf(axis, 2.5, 6)) {
      if (point.at < free || !accept(point.x, point.z)) continue;
      const stand = { ...point, nx: -point.az * side, nz: point.ax * side };
      // Another group rather than none: a kiosk needs more room than a bench.
      const fits = [0, 1, 2].find(k =>
        putGroup(site, stand, order[(turn + k) % order.length]!, SOFT_OR_PAVED),
      );
      if (fits === undefined) continue;
      turn += fits + 1;
      free = point.at + every * (0.7 + 0.6 * chance(id + turn, side));
    }
  }
}

/** On the verge of a street without pavement: behind the edge of the asphalt, on grass. */
function furnishVerge(site: Site, axis: Axis, id: number): void {
  let turn = Math.floor(chance(id, 9) * HOME_ORDER.length);
  let free = 160 * chance(id, 10);
  for (const point of standsOf(axis, 3, 8)) {
    if (point.at < free) continue;
    const side = chance(id, turn + 20) < 0.5 ? 1 : -1;
    const [nx, nz] = [-point.az * side, point.ax * side];
    const name = HOME_ORDER[turn % HOME_ORDER.length]![0]!;
    const depth = name === 'transformer_box' ? 1.4 : 0.6;
    const yaw = yawTowards(nx, nz);
    const placed = [4.2, 5, 6, 7].some(d =>
      site.putRare(name, point.x - nx * (d + depth), point.z - nz * (d + depth), yaw, SOFT, 0.8),
    );
    if (!placed) continue;
    turn++;
    free = point.at + 170 + 160 * chance(id, turn + 40);
  }
}

/** The shelters of the map get their sign and bin; long stretches without one get a stop. */
function layStops(site: Site, roads: readonly Road[]): void {
  const main = roads.filter(([kind]) => MAIN.test(kind));
  const stops: [number, number][] = [...site.town.shelters];
  for (const [x, z] of site.town.shelters) {
    let best: (Stand & { far: number }) | null = null;
    for (const [, axis] of roads)
      for (const point of standsOf(axis, 2, 0)) {
        const far = Math.hypot(point.x - x, point.z - z);
        if (far > 20 || (best && best.far <= far)) continue;
        best = { ...point, nx: (point.x - x) / far, nz: (point.z - z) / far, far };
      }
    if (!best) continue;
    const { ax, az, nx, nz } = best;
    const yaw = yawTowards(nx, nz);
    for (const [name, along, out] of [
      ['stop_sign', 3.4, 0.5],
      ['bin_a', -3.1, 0],
    ] as const)
      for (const side of [1, -1])
        if (
          site.put(
            name,
            x + ax * along * side + nx * out,
            z + az * along * side + nz * out,
            yaw,
            SOFT_OR_PAVED,
            0.05,
          )
        )
          break;
  }
  for (const [, axis] of main)
    for (const point of standsOf(axis, 6, 60)) {
      const { x, z, ax, az } = point;
      if (stops.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < STOP_EVERY_M)) continue;
      const name = fromCentre(x, z) < OLD_STOPS_M ? 'bus_stop_a' : 'bus_stop_b';
      const depth = name === 'bus_stop_a' ? 1.8 : 2.6;
      for (const side of [1, -1]) {
        const [nx, nz] = [-az * side, ax * side];
        const stand = { x, z, ax, az, nx, nz };
        const edge = edgeOf(site, stand, depth);
        const tries = edge === null ? [5.5, 6.5, 7.5, 8.5, 10] : [edge, edge + 0.6];
        const d = tries.find(t =>
          site.put(name, x - nx * t, z - nz * t, yawTowards(nx, nz), SOFT_OR_PAVED, 0.2),
        );
        if (d === undefined) continue;
        for (const [other, along] of [
          ['stop_sign', 3.2],
          ['bin_a', -2.9],
        ] as const) {
          const [px, pz] = [x + ax * along - nx * d, z + az * along - nz * d];
          site.put(other, px, pz, yawTowards(nx, nz), SOFT_OR_PAVED, 0.05);
        }
        stops.push([x, z]);
        break;
      }
    }
}

export function furnishStreets(site: Site, roads: readonly Road[]): void {
  layStops(site, roads);
  roads.forEach(([kind, axis], id) => {
    if (MAIN.test(kind)) {
      furnish(site, axis, CENTRE_ORDER, 21, id, (x, z) => fromCentre(x, z) < CENTRE_M);
      furnish(site, axis, OUTER_ORDER, 85, id, (x, z) => fromCentre(x, z) >= CENTRE_M);
    } else if (HOMES.test(kind)) {
      furnish(site, axis, CENTRE_ORDER, 45, id, (x, z) => fromCentre(x, z) < CENTRE_M * 0.6);
      furnishVerge(site, axis, id);
    }
  });
}
