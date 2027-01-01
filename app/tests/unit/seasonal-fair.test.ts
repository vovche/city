// The fair at Batiuka street: when it is open, where its stalls stand and how its people behave.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { changesUnseen, isStall, PAVEMENT, placeAt } from '../../src/app/fair';
import { fairAt, GOODS } from '../../src/calendar/fair';
import type { CityCollision } from '../../src/drive/city-collision';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { footprintOf, meet } from '../../src/render/city/things/thing-places';
import {
  buildPath,
  buildSidewalkNetwork,
  isSidewalkPoint,
  samplePath,
  type PedestrianSurface,
} from '../../src/render/pedestrian-network';
import { nearestLane } from '../../src/render/pedestrian-guests';
import { createPedestrianSim } from '../../src/render/pedestrian-sim';
import type { Row } from '../../tools/things/site';

const PUBLIC = join(import.meta.dir, '../../public');
const { things } = JSON.parse(readFileSync(join(PUBLIC, 'assets/things/street.json'), 'utf8')) as {
  things: Record<string, Row[]>;
};
const stalls = Object.entries(things)
  .filter(([name]) => isStall(name))
  .flatMap(([name, rows]) =>
    rows.map(([x, y, z, yaw, seed]) => ({ name, model: 0, x, y, z, yaw, seed })),
  );

const lane = buildPath([...PAVEMENT[0]], [...PAVEMENT[1]], 'footway')!;

// A Wednesday.
const now = new Date('2026-12-30T10:00:00Z');
const at = (forced: string | null, time: 'day' | 'dusk' | 'night' = 'day') =>
  fairAt({ now, forced, season: 'auto', time });

test('the fair is open on Wednesday, Friday and the weekend of its months', () => {
  const january = ['01-05', '01-06', '01-07', '01-08', '01-09', '01-10', '01-11'];
  const year = new Date('2027-01-04T10:00:00Z');
  const open = january.filter(forced => fairAt({ now: year, forced, season: 'auto', time: 'day' }));
  // Wednesday, Friday, Saturday and Sunday.
  expect(open).toEqual(['01-06', '01-08', '01-09', '01-10']);
  expect(at(null)).toBe('winter');
  expect(at('07-15')).toBe('summer');
  expect(at('12-31')).toBeNull();
});

test('there is none in spring and autumn, and none at night', () => {
  // All of them Wednesdays of 2026.
  for (const date of ['03-04', '05-27', '09-02', '11-25']) expect(at(date), date).toBeNull();
  for (const date of ['02-25', '06-03', '08-26', '12-02']) expect(at(date), date).not.toBeNull();
  expect(at(null, 'dusk')).toBe('winter');
  expect(at(null, 'night')).toBeNull();
});

test('the day is that of Okhtyrka, and a season chosen by hand brings its goods', () => {
  // Tuesday evening in London is Wednesday in Okhtyrka.
  const late = new Date('2026-12-29T23:00:00Z');
  expect(fairAt({ now: late, forced: null, season: 'auto', time: 'day' })).toBe('winter');
  expect(fairAt({ now, forced: null, season: 'summer', time: 'day' })).toBe('summer');
  expect(fairAt({ now, forced: '10-07', season: 'winter', time: 'day' })).toBe('winter');
});

test('every stall has its goods, and all of them are models of the game', () => {
  expect(stalls.length).toBeWithin(8, 13);
  for (const list of Object.values(GOODS)) {
    const names = list.split(' ');
    expect(names).toHaveLength(stalls.length);
    for (const name of names) expect(Object.keys(EQUIPMENT)).toContain(`fair-${name}`);
  }
});

test('stalls stand apart from each other and from everything else in the street', () => {
  const printOf = (name: keyof typeof EQUIPMENT, x: number, z: number, yaw: number) =>
    footprintOf(
      { box: EQUIPMENT[name].box.flat() as [number, number, number, number, number, number] },
      { x, z, yaw },
    );
  const prints = stalls.map(({ name, x, z, yaw }) =>
    printOf(name as keyof typeof EQUIPMENT, x, z, yaw),
  );
  for (const [i, print] of prints.entries()) {
    for (const other of prints.slice(i + 1)) expect(meet(print, other, 0.3)).toBe(false);
    for (const [name, rows] of Object.entries(things)) {
      if (isStall(name)) continue;
      for (const [x, , z] of rows)
        expect(Math.hypot(x - print.x, z - print.z), name).toBeGreaterThan(1.2);
    }
  }
});

/** Is the point inside the ring of x, z pairs? */
function within(ring: readonly number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

test('every stall stands wholly on paving', () => {
  const file = join(PUBLIC, 'assets/ground/grounds.json');
  const grounds = JSON.parse(readFileSync(file, 'utf8')) as { kind: string; points: number[] }[];
  const paved = grounds.filter(({ kind }) => kind === 'plaza');
  const steps = Array.from({ length: 21 }, (_, i) => i / 10 - 1);
  for (const { name, x, z, yaw } of stalls) {
    const box = EQUIPMENT[name as keyof typeof EQUIPMENT].box.flat();
    const print = footprintOf(
      { box: box as [number, number, number, number, number, number] },
      { x, z, yaw },
    );
    for (const u of steps.map(step => step * print.halfX))
      for (const v of steps.map(step => step * print.halfZ)) {
        const px = print.x + u * print.cos + v * print.sin;
        const pz = print.z - u * print.sin + v * print.cos;
        const on = paved.some(({ points }) => within(points, px, pz));
        expect(on, `${name} at ${x}, ${z}: ${px.toFixed(2)}, ${pz.toFixed(2)}`).toBe(true);
      }
  }
});

test.if(existsSync(join(PUBLIC, 'okhtyrka/drive.json')))(
  'the pavement stays free: buyers and tables are beside its lane and off the road',
  () => {
    const surface = JSON.parse(
      readFileSync(join(PUBLIC, 'okhtyrka/drive.json'), 'utf8'),
    ) as PedestrianSurface;
    const network = buildSidewalkNetwork(surface);
    for (let s = 0; s <= lane.total; s += 0.5) {
      const [x, z] = samplePath(lane, s);
      expect(isSidewalkPoint(network, x, z), `${x}, ${z}`).toBe(true);
    }
    for (const stall of stalls)
      for (const front of [-0.82, 0.95]) {
        const { x, z } = placeAt(stall, front, 0);
        expect(isSidewalkPoint(network, x, z)).toBe(true);
        const near = nearestLane({ paths: [lane] }, x, z)!;
        const [lx, lz] = samplePath(near.path, near.s);
        // Half of a walker and half of a buyer, and some air.
        expect(Math.hypot(x - lx, z - lz)).toBeGreaterThan(0.8);
      }
  },
);

test('a change is made far away or well behind the back, never in the picture', () => {
  expect(changesUnseen(30, -30)).toBe(false);
  expect(changesUnseen(100, 90)).toBe(false);
  expect(changesUnseen(100, -20)).toBe(true);
  expect(changesUnseen(500, 500)).toBe(true);
});

const STEP_S = 1 / 60;
const collision = {
  isClear: () => true,
  collideCircle: (x: number, z: number) => ({ x, z, hit: false }),
  walkHeight: () => 0,
} as unknown as CityCollision;
const street = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [['residential', [[0, 0], [300, 0]]]], // prettier-ignore
  regionRoads: [],
} as unknown as PedestrianSurface;

function pair() {
  const sim = createPedestrianSim(collision, street);
  const own = buildPath([130, 170], [8.5, 8.5], 'footway')!;
  const at = { x: 150, z: 12 };
  const seller = sim.keep({ lane: own, at, yaw: 0, category: 'oldWoman' });
  const buyer = sim.keep({
    lane: own,
    at: { x: 150, z: 10.2 },
    yaw: Math.PI,
    category: 'man',
    partner: seller,
  });
  const stroller = sim.keep({ lane: own, at: { x: 150, z: 8.5 }, category: 'woman' });
  const step = (seconds: number, x = 150, z = 30, yaw = 0) => {
    for (let t = 0; t < seconds; t += STEP_S) sim.update(STEP_S, x, z, yaw);
  };
  return { sim, seller, buyer, stroller, step };
}

test('seller and buyer keep their places, also behind the back of a player who leaves', () => {
  const { sim, seller, buyer, step } = pair();
  step(30);
  step(5, 60, 0, Math.PI / 2);
  expect(sim.get(seller)).toMatchObject({ x: 150, z: 12, yaw: 0, walking: false });
  expect(sim.get(buyer)).toMatchObject({ x: 150, z: 10.2, walking: false });
  expect(sim.get(seller)!.mood).toMatchObject({ company: 'chat', partner: buyer });
});

test('a frightened buyer runs off and walks about; the seller stays', () => {
  const { sim, seller, buyer, step } = pair();
  step(1);
  sim.scare(buyer, { x: 151, z: 10 });
  step(3);
  const gone = sim.get(buyer)!;
  expect(gone.stands).toBe(false);
  expect(Math.abs(gone.x - 150)).toBeGreaterThan(3);
  expect(sim.get(seller)).toMatchObject({ x: 150, z: 12, stands: true });
  expect(sim.get(seller)!.mood.company).toBe('none');
  step(60);
  // On the lane of the fair, for as long as it lasts.
  expect(Math.abs(gone.z - 8.5)).toBeLessThan(1);
  expect(gone.x).toBeWithin(129, 171);
  for (const id of [seller, buyer]) sim.sendAway(id);
  expect(sim.get(seller) ?? sim.get(buyer)).toBeUndefined();
});

test('a stroller goes up and down and stops to look at the stalls', () => {
  const { sim, stroller, step } = pair();
  const ped = sim.get(stroller)!;
  const [seen, stops] = [new Set<number>(), new Set<number>()];
  for (let i = 0; i < 180; i++) {
    step(1);
    seen.add(Math.round(ped.x / 5));
    // At the ends of the lane they stand turned along it, like everybody.
    if (Math.abs(ped.x - 150) > 19) continue;
    if (ped.mood.waitS > 0 && ped.mood.faceYaw !== null) {
      stops.add(Math.round(ped.x));
      // The stalls are at larger z: yaw 0 looks to -z.
      expect(Math.cos(ped.mood.faceYaw)).toBeCloseTo(-1);
    }
  }
  expect(seen.size).toBeGreaterThan(4);
  expect(stops.size).toBeGreaterThan(3);
});

test('whoever stands behind their place on the lane walks back to it and on', () => {
  const { sim, step } = pair();
  const lane = buildPath([130, 170], [8.5, 8.5], 'footway')!;
  for (const x of [149.1, 149.6, 150.4, 150.9]) {
    const ped = sim.get(sim.keep({ lane, at: { x, z: 9 }, category: 'man' }))!;
    step(8);
    expect(ped.offX || ped.offZ).toBe(0);
    expect(ped.distanceWalked).toBeGreaterThan(2);
  }
});
