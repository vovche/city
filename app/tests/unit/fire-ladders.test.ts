import { expect, test } from 'bun:test';
import LADDERS from '../../src/drive/ladders.json';
import { createCityCollision } from '../../src/drive/city-collision';
import { createLadders, ladderOfRow } from '../../src/drive/climb';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createCityWalker, type Fall } from '../../src/drive/onfoot';
import { boxFromPose } from '../../src/drive/city-collision';
import { roofHeights } from '../../src/drive/roof-walk';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON } from '../../src/game/state';
import { ladderGeometry } from '../../src/render/fire-ladder-geometry';

/** A nine-storey block, z from -10 to 10, with the ladder on its wall at x = 10. */
const BLOCK = [-10, -10, 10, -10, 10, 10, -10, 10, 0, 27.7];
const ROW = [100, 0, 100, 0, 278, 1];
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
const collision = createCityCollision({ terrain, buildings: [BLOCK] } as never);
const world = createHelicopterWorld({ surface: { buildings: [BLOCK] }, groundAt: () => 0 });
const heights = roofHeights(world, { x: -100, y: 0, z: 0, yaw: 0 }, boxFromPose(-100, 0, 0, 3, 1));
const ladder = ladderOfRow(ROW);
const ladders = createLadders([ROW]);

function hero() {
  const walker = createCityWalker(collision, createWaterField());
  walker.place(10.6, 0, 0);
  let fall: Fall | null = null;
  const run = (seconds: number, forward: number, buttons = 0) => {
    for (let i = 0; i < seconds * 30; i++) {
      walker.step({ seq: i, forward, strafe: 0, yaw: 0, pitch: 0, buttons } as never, 1 / 30);
      fall ??= walker.takeFall();
    }
  };
  return { walker, run, fall: () => fall };
}

test('the foot and the top of a ladder are found, from nowhere else', () => {
  expect(ladders.atFoot(10.6, 0.1, 0, () => 0)).not.toBeNull();
  expect(ladders.atFoot(14, 0.1, 0, () => 0)).toBeNull();
  expect(ladders.atTop(9.2, 27.85, 0)).not.toBeNull();
  expect(ladders.atTop(9.2, 0.1, 0)).toBeNull();
});

test('climbing up ends on the roof, and the way down ends in the street', () => {
  const { walker, run, fall } = hero();
  walker.climb(ladder, 'foot', heights);
  run(5, 1);
  expect(walker.get().y).toBeCloseTo(8.1, 0);
  run(15, 1);
  expect(walker.climbing()).toBe(false);
  expect(walker.aloft()).toBe(true);
  expect(walker.get().x).toBeCloseTo(9.3);
  expect(walker.get().y).toBeCloseTo(27.86, 1);
  walker.climb(ladder, 'top', heights);
  run(20, -1);
  expect(walker.climbing()).toBe(false);
  expect(walker.aloft()).toBe(false);
  expect(walker.get().y).toBeLessThan(0.5);
  expect(fall()).toBeNull();
});

test('letting go half way up is a fall', () => {
  const { walker, run, fall } = hero();
  walker.climb(ladder, 'foot', heights);
  run(4, 1);
  run(0.1, 0, BUTTON.JUMP);
  expect(walker.climbing()).toBe(false);
  run(3, 0);
  expect(fall()!.drop).toBeGreaterThan(5);
});

test('every ladder of the town stands on a wall three storeys high and can be drawn', () => {
  expect(LADDERS.length).toBeGreaterThan(50);
  for (const row of LADDERS) {
    const one = ladderOfRow(row);
    expect(Math.hypot(one.nx, one.nz)).toBeCloseTo(1);
    expect(ladderGeometry(one, one.top - 8.4).indices.length).toBeGreaterThan(0);
  }
});
