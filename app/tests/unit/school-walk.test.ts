// The real exported school, walked by the real SchoolWalker: a flood fill from the spawn must reach
// every room on both storeys through its doorway, and stop at walls and the locked door.
import { beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  SCHOOL_SITE,
  createSchoolWorld,
  worldYToSchool,
  type SchoolWorld,
} from '../../src/site/school-world';
import { createSchoolWalker } from '../../src/site/school-walker';

interface Room {
  id: string;
  y: number;
  rect: { x0: number; x1: number; z0: number; z1: number };
}
interface Point {
  x: number;
  y: number;
  z: number;
}

const raw = JSON.parse(
  readFileSync(resolve(import.meta.dir, '../../public/assets/school-vysoke/world.json'), 'utf8'),
);
const CELL = 0.25;
/** The buildings and the yard around them; the outer lawn needs no flooding. */
const AREA = { x0: -48, x1: 38, z0: -62, z1: 45 };

/** Every place the walker gets to from the spawn, school-local metres. */
function flood(world: SchoolWorld): Point[] {
  const walker = createSchoolWalker(world);
  const toY = (y: number): number =>
    SCHOOL_SITE.baseY + (y - SCHOOL_SITE.groundY) * SCHOOL_SITE.scale;
  const key = (p: Point): string =>
    `${Math.round(p.x / CELL)},${Math.round(p.z / CELL)},${Math.round(p.y / 0.4)}`;
  // World yaws that walk along the school's own +x, -x, +z and -z.
  const yaws = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].map(([x, z]) => {
    const from = world.localToWorld(0, 0);
    const to = world.localToWorld(x!, z!);
    return Math.atan2(-(to.x - from.x), -(to.z - from.z));
  });
  const start = { x: world.data.spawn.x, y: world.data.spawn.y, z: world.data.spawn.z };
  const seen = new Set([key(start)]);
  const found = [start];
  // 4 m/s for this long is one cell of the school.
  const dt = (CELL * SCHOOL_SITE.scale) / 4;
  for (let at = 0; at < found.length; at++) {
    const from = found[at]!;
    const point = world.localToWorld(from.x, from.z);
    for (const yaw of yaws) {
      walker.place(point.x, toY(from.y), point.z, yaw);
      const state = walker.step({ seq: 1, forward: 1, strafe: 0, yaw, buttons: 0 }, dt);
      const local = world.worldToLocal(state.x, state.z);
      const next = { x: local.x, y: worldYToSchool(state.y), z: local.z };
      if (next.x < AREA.x0 || next.x > AREA.x1 || next.z < AREA.z0 || next.z > AREA.z1) continue;
      if (seen.has(key(next))) continue;
      seen.add(key(next));
      found.push(next);
    }
  }
  return found;
}

const inRoom = (p: Point, room: Room): boolean =>
  p.x > room.rect.x0 + 0.3 &&
  p.x < room.rect.x1 - 0.3 &&
  p.z > room.rect.z0 + 0.3 &&
  p.z < room.rect.z1 - 0.3 &&
  Math.abs(p.y - room.y) < 0.3;

describe('walking the Vysoke school', () => {
  const world = createSchoolWorld(raw);
  const rooms = world.data.rooms as Room[];
  let reached: Point[] = [];
  beforeAll(() => {
    reached = flood(world);
  }, 60_000);

  test('every room of both storeys is reachable from the spawn', () => {
    const missed = rooms.filter(room => !reached.some(p => inRoom(p, room))).map(room => room.id);
    expect(missed).toEqual([]);
    expect(new Set(rooms.map(room => room.y)).size).toBeGreaterThan(1);
  });

  test('the stairs join the ground to both floors', () => {
    for (const y of [-1.5, 0, 1.8, 3.6])
      expect(reached.some(p => Math.abs(p.y - y) < 0.3)).toBe(true);
  });

  test('nobody walks through the walls between storeys and rooms', () => {
    const walls = world.data.colliders.boxes.filter(box => box.kind === 'wall');
    const inside = reached.filter(p =>
      walls.some(
        b =>
          p.x > b.min[0] &&
          p.x < b.max[0] &&
          p.z > b.min[2] &&
          p.z < b.max[2] &&
          p.y > b.min[1] + 0.1 &&
          p.y < b.max[1] - 0.1,
      ),
    );
    expect(inside).toEqual([]);
  });

  test('the locked gym exit holds from both sides', () => {
    const doors = (world.data.doors as { id: string; locked: boolean }[]).filter(d => d.locked);
    expect(doors.map(d => d.id)).toEqual(['door-gym-exit-1']);
    const lock = world.data.colliders.boxes.find(box => box.kind === 'locked-door')!;
    const x = (lock.min[0] + lock.max[0]) / 2;
    const z = (lock.min[2] + lock.max[2]) / 2;
    expect(world.blockedLocal(x, lock.min[1], z, 0.35, 1.6)).toBe(true);
    const walker = createSchoolWalker(world);
    for (const [side, ahead] of [
      [1, -1],
      [-1, 1],
    ] as const) {
      const from = world.localToWorld(x, z + side);
      const to = world.localToWorld(x, z + side + ahead);
      const yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
      const y = SCHOOL_SITE.baseY + (0 - SCHOOL_SITE.groundY) * SCHOOL_SITE.scale;
      walker.place(from.x, y, from.z, yaw);
      for (let i = 0; i < 40; i++)
        walker.step({ seq: i, forward: 1, strafe: 0, yaw, buttons: 0 }, 0.05);
      const end = walker.get();
      expect(Math.sign(world.worldToLocal(end.x, end.z).z - z)).toBe(side);
    }
  });

  test('walking out of the yard gate leaves the site', () => {
    expect(reached.some(p => p.z > 40)).toBe(true);
    const walker = createSchoolWalker(world);
    const to = world.localToWorld(world.data.spawn.x, world.data.spawn.z + 1);
    const yaw = Math.atan2(-(to.x - world.spawn.x), -(to.z - world.spawn.z));
    walker.place(world.spawn.x, SCHOOL_SITE.baseY, world.spawn.z, yaw);
    let state = walker.get();
    for (let i = 0; i < 200 && world.containsWorld(state.x, state.z); i++)
      state = walker.step({ seq: i, forward: 1, strafe: 0, yaw, buttons: 0 }, 0.05);
    expect(world.containsWorld(state.x, state.z)).toBe(false);
  });
});
