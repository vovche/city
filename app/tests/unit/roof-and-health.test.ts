import { expect, test } from 'bun:test';
import { createHealth, fallDamage, HEALTH } from '../../src/game/health';
import { BUTTON } from '../../src/game/state';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createCityWalker, type Fall } from '../../src/drive/onfoot';
import { clipAboveRoofs, findRoofExit, roofHeights } from '../../src/drive/roof-walk';
import { createWaterField } from '../../src/drive/water-field';

/** A 20 × 20 m hero block (flat by its height), z from -10 to 10, on ground at 0. */
const BLOCK = [-10, -10, 10, -10, 10, 10, -10, 10, 0, 27.7];
/** A low house that is not known to be flat. */
const HOUSE = [40, -5, 50, -5, 50, 5, 40, 5, 0, 5];
const terrain = {
  x0: -200,
  z0: -200,
  cell: 400,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
const surface = { terrain, buildings: [BLOCK, HOUSE] } as never;
const world = createHelicopterWorld({
  surface: { buildings: [BLOCK, HOUSE] },
  groundAt: () => 0,
});
const DECK = 27.85;
const HELI = { x: 0, y: DECK, z: 0, yaw: 0 };
const heliBox = boxFromPose(0, 0, 0, 3.4, 1.6);

function walkerOn(x: number, z: number) {
  const walker = createCityWalker(createCityCollision(surface), createWaterField());
  walker.placeAloft(x, DECK, z, 0, roofHeights(world, HELI, heliBox));
  return walker;
}

function walk(walker: ReturnType<typeof walkerOn>, yaw: number, seconds: number): Fall | null {
  let fall: Fall | null = null;
  for (let i = 0; i < seconds * 30; i++) {
    walker.step({ seq: i, forward: 1, strafe: 0, yaw, pitch: 0, buttons: 0 } as never, 1 / 30);
    fall ??= walker.takeFall();
  }
  return fall;
}

test('a jump or a step costs nothing, 3 m costs 40, more than 5 m is the end', () => {
  expect(fallDamage(0.6)).toBe(0);
  expect(fallDamage(1.2)).toBe(0);
  expect(fallDamage(3)).toBeCloseTo(40);
  expect(fallDamage(4)).toBeGreaterThan(40);
  expect(fallDamage(5)).toBeLessThan(HEALTH.max);
  expect(fallDamage(5.01)).toBe(Infinity);
});

test('health comes back after a rest, and the third blow in a row knocks out', () => {
  const health = createHealth();
  expect([1, 2, 3].map(() => health.damage(HEALTH.blow))).toEqual([false, false, true]);
  health.reset();
  health.damage(40);
  health.update(HEALTH.restS - 1);
  expect(health.value()).toBe(60);
  health.update(3);
  expect(health.value()).toBeGreaterThan(60);
});

test('one gets out on a flat roof beside the helicopter, not on a pitched or unknown one', () => {
  const exit = findRoofExit(world, HELI, heliBox);
  expect(typeof exit).toBe('object');
  const onHouse = { x: 45, y: 5, z: 0, yaw: 0 };
  expect(findRoofExit(world, onHouse, boxFromPose(45, 0, 0, 3.4, 1.6))).toBe('pitched');
});

test('the walker stands and jumps on the roof', () => {
  const walker = walkerOn(-5, 0);
  for (let i = 0; i < 60; i++)
    walker.step(
      { seq: i, forward: 0, strafe: 0, yaw: 0, pitch: 0, buttons: i ? 0 : BUTTON.JUMP } as never,
      1 / 30,
    );
  expect(walker.get().y).toBeCloseTo(DECK, 1);
  expect(walker.aloft()).toBe(true);
  expect(walker.takeFall()!.drop).toBeCloseTo(0, 1);
});

test('walking off the edge falls to the street, never into the house', () => {
  const walker = walkerOn(-8, 0);
  const fall = walk(walker, Math.PI / 2, 4);
  expect(fall!.drop).toBeCloseTo(DECK, 0);
  expect(walker.get().x).toBeLessThan(-10.3);
  expect(walker.get().y).toBeLessThan(0.5);
  expect(walker.aloft()).toBe(false);
});

test('the camera stays above the roof', () => {
  const at = clipAboveRoofs(world, { x: 0, y: DECK + 1.5, z: 0 }, { x: 3, y: DECK - 4, z: 0 });
  expect(at.y).toBeGreaterThan(DECK);
});

test('a lift room on a deck is solid and no place to get out into', () => {
  // The first room of roof-rooms.json, on a block that is not otherwise in this world.
  const [x, z, top] = [843.6, 288.9, 47.5];
  const alone = createHelicopterWorld({ surface: { buildings: [] }, groundAt: () => 0 });
  expect(alone.roofAt(x, z)).toEqual({ top, flat: false });
  expect(alone.walkPush(x, z, 0.3, top - 2.6)).not.toEqual({ x, z });
});
