import { describe, expect, test } from 'bun:test';
import { createGrit } from '../../src/app/brawl-grit';
import { ARREST_HOLD_S, stepHold } from '../../src/police/arrest';
import { createSmashCounter, OFFENCE_HEAT, SMASH_FREE } from '../../src/police/offences';
import { blocksAround, BLOCK_X_M, BLOCK_Z_M } from '../../src/police/patrol';
import { createTrail } from '../../src/police/pursuit';
import { clearLine } from '../../src/police/sight';
import {
  addHeat,
  COOL_GRACE_S,
  createWanted,
  MAX_STARS,
  STAR_COOL_S,
  starsOf,
  stepWanted,
} from '../../src/police/wanted';

const run = (wanted: ReturnType<typeof createWanted>, s: number, seen = false, indoors = false) => {
  for (let t = 0; t < s; t += 0.1) stepWanted(wanted, 0.1, seen, indoors);
};

describe('wanted level', () => {
  test('one blow is a star, more offences more stars, five at most', () => {
    const wanted = createWanted();
    addHeat(wanted, OFFENCE_HEAT.hit);
    expect(starsOf(wanted.heat)).toBe(1);
    addHeat(wanted, OFFENCE_HEAT.hitOfficer);
    expect(starsOf(wanted.heat)).toBe(2);
    for (let i = 0; i < 20; i++) addHeat(wanted, OFFENCE_HEAT.runOver);
    expect(starsOf(wanted.heat)).toBe(MAX_STARS);
  });

  test('cools only while unseen, after a grace, to zero', () => {
    const wanted = createWanted();
    addHeat(wanted, 40);
    run(wanted, 120, true);
    expect(starsOf(wanted.heat)).toBe(2);
    run(wanted, COOL_GRACE_S - 1);
    expect(wanted.heat).toBe(40);
    run(wanted, STAR_COOL_S * 2 + 2);
    expect(wanted.heat).toBe(0);
  });

  test('a building hides better', () => {
    const [outside, inside] = [createWanted(), createWanted()];
    addHeat(outside, 100);
    addHeat(inside, 100);
    run(outside, 15);
    run(inside, 15, false, true);
    expect(inside.heat).toBeLessThan(outside.heat);
  });
});

test('a few broken things are forgiven', () => {
  const smashes = createSmashCounter();
  for (let i = 0; i < SMASH_FREE; i++) expect(smashes.add(i)).toBe(false);
  expect(smashes.add(SMASH_FREE)).toBe(true);
  expect(smashes.add(1000)).toBe(false);
});

test('an arrest needs a hold; getting away loses it', () => {
  const hold = { seconds: 0 };
  expect(stepHold(hold, ARREST_HOLD_S / 2, true)).toBe(false);
  expect(stepHold(hold, ARREST_HOLD_S, false)).toBe(false);
  expect(hold.seconds).toBe(0);
  expect(stepHold(hold, ARREST_HOLD_S, true)).toBe(true);
});

test('a wall between hides', () => {
  const wall = (x: number): boolean => x > 4 && x < 8;
  expect(clearLine(wall, 0, 0, 3, 0)).toBe(true);
  expect(clearLine(wall, 0, 0, 20, 0)).toBe(false);
});

test('one block of 2×2 tiles is home and each has its own officer', () => {
  const blocks = blocksAround(100, -100, 0);
  expect(new Set(blocks.map(b => b.key)).size).toBe(9);
  const home = blocks.filter(b => b.home);
  expect(home.length).toBe(1);
  expect(Math.floor(home[0]!.x / BLOCK_X_M)).toBe(0);
  expect(Math.floor(home[0]!.z / BLOCK_Z_M)).toBe(-1);
});

test('a police car follows the trail and stops short of the player', () => {
  const trail = createTrail();
  expect(trail.start(0)).toBeNull();
  for (let x = 0; x <= 90; x += 3) trail.add(x, 0);
  const car = trail.start(0)!;
  for (let i = 0; i < 600; i++) trail.drive(car, { x: 90, z: 0 }, 15, 1 / 60);
  expect(car.x).toBeGreaterThan(80);
  expect(car.x).toBeLessThanOrEqual(86);
});

test('the third blow in a row throws the player down', () => {
  const grit = createGrit();
  expect([grit.hit(0), grit.hit(1), grit.hit(2)]).toEqual(['stagger', 'stagger', 'fall']);
  expect(grit.hit(100)).toBe('stagger');
});
