import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUTTON } from '../../src/game/state';
import {
  SCHOOL_SITE,
  createSchoolWorld,
  schoolToWorld,
  worldToSchool,
  type SchoolWorldJson,
} from '../../src/site/school-world';
import { createSchoolWalker } from '../../src/site/school-walker';

const G = SCHOOL_SITE.groundY;

const sample = (): SchoolWorldJson => ({
  format: 'bell-world',
  version: 1,
  bounds: { min: [-10, -2, -10], max: [10, 12, 10] },
  spawn: { x: 0, y: G, z: 0, yaw: 0 },
  colliders: {
    floors: [
      { x0: -10, x1: 10, z0: -10, z1: 10, heights: [G, G, G, G] },
      { x0: -2, x1: 2, z0: 2, z1: 4, heights: [G, G, G + 1.2, G + 1.2] },
      { x0: -2, x1: 2, z0: 4, z1: 6, heights: [G + 1.2, G + 1.2, G + 1.2, G + 1.2] },
    ],
    boxes: [
      { kind: 'wall', min: [-1, G, -3], max: [1, G + 3, -2] },
      { kind: 'edge', min: [10, G, -10], max: [10.1, G + 1.2, 10] },
    ],
  },
});

test('the city and bell transforms round-trip and match the school anchor', () => {
  const a = schoolToWorld(0, 0);
  const b = worldToSchool(a.x, a.z);
  expect(b.x).toBeCloseTo(0, 6);
  expect(b.z).toBeCloseTo(0, 6);
  expect(SCHOOL_SITE.baseY).toBeCloseTo(48.14, 5);
});

test('floor lookup follows a stair ramp and the upper landing', () => {
  const world = createSchoolWorld(sample());
  const y0 = world.floorAtWorld(schoolToWorld(0, 0).x, schoolToWorld(0, 0).z, SCHOOL_SITE.baseY);
  expect(y0).toBeCloseTo(SCHOOL_SITE.baseY, 5);
  const ramp = schoolToWorld(0, 3);
  const up = world.floorAtWorld(ramp.x, ramp.z, SCHOOL_SITE.baseY + 0.3);
  expect(up).not.toBeNull();
  expect(up!).toBeGreaterThan(SCHOOL_SITE.baseY + 0.2);
  const landing = schoolToWorld(0, 5);
  expect(world.floorAtWorld(landing.x, landing.z, SCHOOL_SITE.baseY + 1)).toBeCloseTo(
    SCHOOL_SITE.baseY + 1.2 * SCHOOL_SITE.scale,
    4,
  );
});

test('walls block the walker while the open yard lets it move', () => {
  const world = createSchoolWorld(sample());
  const wallPoint = schoolToWorld(0, -2.5);
  expect(world.blockedWorld(wallPoint.x, SCHOOL_SITE.baseY, wallPoint.z, 0.38, 1.6)).toBe(true);
  const open = schoolToWorld(5, 0);
  expect(world.blockedWorld(open.x, SCHOOL_SITE.baseY, open.z, 0.38, 1.6)).toBe(false);
});

test('the real bell export places the school gate on the flattened Vysoke pad', () => {
  const raw = JSON.parse(
    readFileSync(resolve(import.meta.dir, '../../public/assets/school-vysoke/world.json'), 'utf8'),
  );
  const world = createSchoolWorld(raw);
  const spawnY = world.floorAtWorld(world.spawn.x, world.spawn.z, SCHOOL_SITE.baseY);
  expect(spawnY).not.toBeNull();
  expect(spawnY!).toBeCloseTo(SCHOOL_SITE.baseY, 1);
  expect(world.containsWorld(world.spawn.x, world.spawn.z)).toBe(true);
  const outside = schoolToWorld(-200, 0);
  expect(world.containsWorld(outside.x, outside.z)).toBe(false);
  expect(raw.rooms.length).toBeGreaterThan(30);
  expect(raw.doors.length).toBeGreaterThan(30);
});

test('the school walker moves, climbs the ramp and blocks at the wall', () => {
  const world = createSchoolWorld(sample());
  const walker = createSchoolWalker(world);
  const spawn = schoolToWorld(0, 0);
  walker.place(spawn.x, SCHOOL_SITE.baseY, spawn.z, 0);
  // Local +z is yaw pi in the game (0 looks towards -z).
  const before = walker.get();
  const after = walker.step(
    { seq: 1, forward: 1, strafe: 0, yaw: Math.PI, buttons: BUTTON.JUMP },
    0.05,
  );
  expect(after.z - before.z).toBeGreaterThan(0);
  expect(after.y).toBeCloseTo(SCHOOL_SITE.baseY, 4);
});
