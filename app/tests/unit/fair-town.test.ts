// The fair as the running game holds it: the real startFair with the crowd simulation and, where the
// map is installed, the real collisions of drive.json.
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAIR_SOLIDS, isStall, PAVEMENT, startFair } from '../../src/app/fair';
import type { Session } from '../../src/app/session';
import { STATION_SOLIDS } from '../../src/app/station';
import { GOODS } from '../../src/calendar/fair';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import type { LibraryJson, ThingModel } from '../../src/render/city/things/library-types';
import { footprintOf, type Footprint } from '../../src/render/city/things/thing-places';
import type { PlacedThing } from '../../src/render/city/things/thing-store';
import { buildPath, samplePath, type PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim, type Kept } from '../../src/render/pedestrian-sim';

const PUBLIC = join(import.meta.dir, '../../public');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(PUBLIC, path), 'utf8')) as T;
const MAP = existsSync(join(PUBLIC, 'okhtyrka/drive.json'));
/** Half the width of a person, and a little air, m. */
const BODY_M = 0.35;

const library: LibraryJson['things'] = {
  ...read<LibraryJson>('assets/things/things.json').things,
  ...EQUIPMENT,
};
const street = read<{ things: Record<string, number[][]> }>('assets/things/street.json').things;
const names = Object.keys(street).filter(isStall);
const goods = Object.values(GOODS).flatMap(list => list.split(' ').map(name => `fair-${name}`));
// The stalls first, so that a stall's model is its place in the list.
const models = [...names, ...new Set(goods)].map(
  name => ({ name, solid: library[name]!.solid ?? null }) as ThingModel,
);
const stalls: PlacedThing[] = names.flatMap(
  (name, model) =>
  street[name]!.map(([x, y, z, yaw, seed]) => ({ model, x: x!, y: y!, z: z!, yaw: yaw!, seed: seed! })), // prettier-ignore
);
const lane = buildPath([...PAVEMENT[0]], [...PAVEMENT[1]], 'footway')!;

/** What stands on the ground around the fair, a roof beyond the walls aside. */
const prints: (Footprint & { name: string })[] = Object.entries(street).flatMap(([name, rows]) => {
  const { box, solid } = library[name]!;
  const flat = solid ? [solid[0], 0, solid[1], solid[2], 0, solid[3]] : box.flat();
  return rows
    .filter(([x, , z]) => Math.hypot(x! - 665, z! - 1060) < 80)
    .map(([x, , z, yaw]) => ({
      name,
      ...footprintOf(
        { box: flat as [number, number, number, number, number, number] },
        { x: x!, z: z!, yaw: yaw! },
      ),
    }));
});

function gapTo({ x, z, cos, sin, halfX, halfZ }: Footprint, px: number, pz: number): number {
  const across = Math.abs((px - x) * cos - (pz - z) * sin) - halfX;
  const along = Math.abs((px - x) * sin + (pz - z) * cos) - halfZ;
  return Math.hypot(Math.max(across, 0), Math.max(along, 0));
}

const drive = (): CollisionSurface & PedestrianSurface => read('okhtyrka/drive.json');
const flat = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: 400, z0: 800, cell: 10, n: 60, heights: Array.from({ length: 61 }, () => Array(61).fill(0)) }, // prettier-ignore
  buildings: [],
  roads: [],
  regionRoads: [],
} as unknown as CollisionSurface & PedestrianSurface;

afterEach(() => void spyOn(performance, 'now').mockRestore());

/** The fair in a town of which only the crowd and the collisions are real. */
function town(surface = MAP ? drive() : flat) {
  let seconds = 0;
  spyOn(performance, 'now').mockImplementation(() => seconds * 1000);
  const eye = { x: 665, y: 30, z: 1060 };
  const ahead = { x: 0, z: 1 };
  const solids = new Set<number>();
  const make = () => {
    const kept = new Map<number, Kept>();
    const collision = createCityCollision(surface);
    const set = collision.setSolid;
    const remove = collision.removeSolid;
    collision.setSolid = (id, box) => (solids.add(id), set(id, box));
    collision.removeSolid = id => (solids.delete(id), remove(id));
    const sim = createPedestrianSim(collision, surface);
    const keep = sim.keep;
    const sendAway = sim.sendAway;
    sim.keep = who => {
      const id = keep(who);
      kept.set(id, who);
      return id;
    };
    sim.sendAway = id => (kept.delete(id), sendAway(id));
    return { collision, sim, kept };
  };
  let now = make();
  const shown = new Map<number, boolean>();
  const watchers = new Set<() => void>();
  const disposers: (() => void)[] = [];
  let slots = 0;
  // A Saturday of July of this year, whatever the year is.
  const year = new Date().getFullYear();
  const day = 11 + ((6 - new Date(Date.UTC(year, 6, 11)).getUTCDay() + 7) % 7);
  const params = { date: `07-${day}` as string | null, benchmark: false, time: 'day' };
  const s = {
    params,
    quality: { get: () => 'high' },
    get collision() {
      return now.collision;
    },
    get pedestrians() {
      return now.sim;
    },
    scene: {
      activeCamera: { globalPosition: eye, getForwardRay: () => ({ direction: ahead }) },
      onBeforeRenderObservable: {
        add: (f: () => void) => (watchers.add(f), f),
        remove: (f: () => void) => watchers.delete(f),
      },
    },
    onDispose: (f: () => void) => disposers.push(f),
  } as unknown as Session;
  startFair(s, stalls, {
    models,
    refreshSun: () => {},
    store: {
      add: () => (shown.set(slots, true), slots++),
      setHidden: (slot: number, hidden: boolean) => shown.set(slot, !hidden),
    },
  } as unknown as Parameters<typeof startFair>[2]);
  const look = (): void => {
    seconds += 1;
    for (const watch of watchers) watch();
  };
  return {
    eye,
    ahead,
    params,
    solids,
    look,
    get kept() {
      return now.kept;
    },
    get sim() {
      return now.sim;
    },
    replace: () => (now = make()),
    outNow: () => [...shown.values()].filter(Boolean).length,
    dispose: () => disposers.forEach(f => f()),
  };
}

test('the fair and the station never share the number of a solid', () => {
  const [a, b] = [FAIR_SOLIDS, STATION_SOLIDS];
  expect(a.from + a.count <= b.from || b.from + b.count <= a.from).toBeTrue();
  expect(stalls.length).toBeLessThanOrEqual(a.count);
});

describe('walls and people come and go', () => {
  // Twelve sellers, seven buyers, four strollers.
  const ALL = 23;

  test('with the season, with the player, and on dispose', () => {
    const t = town(flat);
    t.look();
    expect([t.solids.size, t.kept.size, t.outNow()]).toEqual([12, ALL, 24]);
    // Out of season, but in the picture: nothing changes before the eyes.
    t.params.date = '04-15';
    t.look();
    expect(t.kept.size).toBe(ALL);
    t.eye.z = 970;
    t.ahead.z = -1;
    t.look();
    expect([t.solids.size, t.kept.size, t.outNow()]).toEqual([0, 0, 0]);
    t.params.date = `12-${5 + ((6 - new Date(Date.UTC(new Date().getFullYear(), 11, 5)).getUTCDay() + 7) % 7)}`;
    t.look();
    expect([t.solids.size, t.kept.size, t.outNow()]).toEqual([12, ALL, 24]);
    t.eye.z = 500;
    t.look();
    expect([t.solids.size, t.kept.size]).toEqual([0, 0]);
    t.eye.z = 1000;
    t.look();
    expect([t.solids.size, t.kept.size]).toEqual([12, ALL]);
    t.dispose();
    expect([t.solids.size, t.kept.size]).toEqual([0, 0]);
  });

  test('after a bake they are set in the new town, and nobody else is sent away', () => {
    const t = town(flat);
    t.look();
    const old = [...t.kept.keys()];
    t.solids.clear();
    t.replace();
    // Somebody who happens to have the number one of the fair had before the bake.
    const lane = buildPath([600, 640], [1000, 1000], 'footway')!;
    const stranger = t.sim.keep({ lane, at: { x: 610, z: 1000 }, category: 'man' });
    expect(old).toContain(stranger);
    t.look();
    expect([t.solids.size, t.kept.size]).toEqual([12, ALL + 1]);
    expect(old.length).toBe(ALL);
    expect(t.sim.get(stranger)).toMatchObject({ x: 610, z: 1000 });
  });
});

describe.if(MAP)('in the town of the map', () => {
  test('the way of the strollers is clear of walls, cars, stalls, things and the road', () => {
    const collision = createCityCollision(drive());
    for (let s = 0; s <= lane.total; s += 0.1) {
      const [x, z] = samplePath(lane, s);
      expect(collision.isClear(x, z, BODY_M), `wall or car at ${x}, ${z}`).toBeTrue();
      for (const print of prints)
        expect(gapTo(print, x, z), `${print.name} at ${x}, ${z}`).toBeGreaterThan(BODY_M);
    }
  });

  test('strollers walk the whole of it; sellers and buyers stand clear and stay', () => {
    const t = town();
    t.look();
    const collision = createCityCollision(drive());
    const still = [...t.kept].filter(([, who]) => who.yaw !== undefined);
    const strollers = [...t.kept].filter(([, who]) => who.yaw === undefined);
    expect([still.length, strollers.length]).toEqual([19, 4]);
    for (const [, { at }] of still) {
      expect(collision.isClear(at.x, at.z, BODY_M)).toBeTrue();
      for (const print of prints)
        if (!isStall(print.name))
          expect(gapTo(print, at.x, at.z), print.name).toBeGreaterThan(BODY_M);
    }
    const reached = strollers.map(() => ({ least: Infinity, most: 0, off: 0 }));
    const along = (x: number, z: number): { s: number; far: number } => {
      let best = { s: 0, far: Infinity };
      for (let s = 0; s <= lane.total; s += 0.25) {
        const [px, pz] = samplePath(lane, s);
        const far = Math.hypot(px - x, pz - z);
        if (far < best.far) best = { s, far };
      }
      return best;
    };
    for (let step = 0; step < 600 * 20; step++) {
      t.sim.update(0.05, 665, 1060, 0);
      if (step % 10) continue;
      strollers.forEach(([id], i) => {
        const { x, z } = t.sim.get(id)!;
        const { s, far } = along(x, z);
        const seen = reached[i]!;
        seen.least = Math.min(seen.least, s);
        seen.most = Math.max(seen.most, s);
        seen.off = Math.max(seen.off, far);
      });
    }
    for (const { least, most, off } of reached) {
      expect(least).toBeLessThan(1);
      expect(most).toBeGreaterThan(lane.total - 1);
      expect(off).toBeLessThan(1);
    }
    for (const [id, { at }] of still) expect(t.sim.get(id)).toMatchObject({ ...at, stands: true });
  });
});
