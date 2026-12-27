import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import LADDERS from '../../src/drive/ladders.json';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { climbYaw, createLadders, deckOf, dropOf, ladderOfRow } from '../../src/drive/climb';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createCityWalker, type Fall } from '../../src/drive/onfoot';
import { roofHeights } from '../../src/drive/roof-walk';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON, TICK_DT } from '../../src/game/state';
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

function hero(ground = collision) {
  const walker = createCityWalker(ground, createWaterField());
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

test('the walker can pause, back down and change direction again mid-climb', () => {
  const { walker, run, fall } = hero();
  walker.climb(ladder, 'foot', heights);
  run(3, 1);
  const high = walker.get().y;
  run(1, 0);
  expect(walker.get().y).toBe(high);
  run(2, -1);
  expect(walker.get().y).toBeCloseTo(high - 3.2);
  run(1, 1);
  expect(walker.get().y).toBeCloseTo(high - 1.6);
  run(3, -1);
  expect(walker.aloft()).toBeFalse();
  expect(walker.get().grounded).toBeTrue();
  expect(fall()).toBeNull();
});

test('a ladder at the eaves reaches the pitched roof and can be taken back down', () => {
  const pitched = [...BLOCK.slice(0, 9), 12.4];
  const building = createHelicopterWorld({ surface: { buildings: [pitched] }, groundAt: () => 0 });
  const roofs = roofHeights(
    building,
    { x: -100, y: 0, z: 0, yaw: 0 },
    boxFromPose(-100, 0, 0, 3, 1),
  );
  const set = createLadders([[100, 0, 100, 0, 100, 0]], building);
  const held = set.all[0]!;
  const { walker, run, fall } = hero(
    createCityCollision({ terrain, buildings: [pitched] } as never),
  );
  walker.climb(held, 'foot', roofs);
  run(7, 1);
  expect(walker.climbing()).toBeTrue();
  expect(walker.get().y).toBeGreaterThan(11);
  for (let i = 0; i < 30 && walker.climbing(); i++) run(TICK_DT, 1);
  run(0.5, 0);
  const { x, y, z } = walker.get();
  expect(walker.climbing()).toBeFalse();
  expect(walker.get().grounded).toBeTrue();
  expect(y).toBeCloseTo(12.11);
  expect(set.atTop(x, y, z)).toBe(held);
  expect(set.atTop(x, 10, z)).toBeNull();
  walker.climb(held, 'top', roofs);
  run(8, -1);
  expect(walker.aloft()).toBeFalse();
  expect(fall()).toBeNull();
});

test('a held stick gives time to step off before walking away from the ladder', () => {
  const { walker } = hero();
  const tick = (forward: number) =>
    walker.step({ seq: 0, forward, strafe: 0, yaw: climbYaw(ladder), buttons: 0 }, TICK_DT);
  walker.climb(ladder, 'foot', heights);
  for (let i = 0; i < 600 && walker.climbing(); i++) tick(1);
  expect(walker.climbing()).toBeFalse();
  for (let i = 0; i < 6; i++) tick(1);
  expect(walker.get()).toMatchObject(deckOf(ladder));
  tick(0);
  expect(tick(1).x).toBeLessThan(deckOf(ladder).x);
});

function pitchedSite() {
  const row = LADDERS.find(r => !r[5])!;
  const l = ladderOfRow(row);
  const point = (depth: number, side: number): [number, number] => [
    l.x - l.nx * depth - l.nz * side,
    l.z - l.nz * depth + l.nx * side,
  ];
  const box = (start: number, end: number) => [
    ...point(start, -6),
    ...point(end, -6),
    ...point(end, 6),
    ...point(start, 6),
  ];
  return { row, l, point, box };
}

test('the landing follows the hip at an eave and the ridge at a gable', () => {
  const { row, l, point, box } = pitchedSite();
  for (const rise of [1.4, 2.4]) {
    const buildings = [[...box(0, 40), l.top - 10, l.top + rise]];
    const town = createHelicopterWorld({ surface: { buildings }, groundAt: () => 0 });
    const held = createLadders([row], town).all[0]!;
    const at = (depth: number, side: number) => town.roofAt(...point(depth, side))!.top;
    expect(held.top).toBeCloseTo(at(0.7, 0));
    expect(at(20, 0)).toBeCloseTo(l.top + rise);
    expect(at(20, 3)).toBeCloseTo(l.top + rise / 2);
    if (rise === 1.4) expect(held.top).toBeLessThan(l.top + 0.1);
    else expect(held.top).toBeCloseTo(l.top + rise);
  }
});

test('a split block slopes up at the ladder and stays high across an internal seam', () => {
  const { row, l, point, box } = pitchedSite();
  const buildings = [[...box(0, 28), l.top - 15, l.top + 1.4]];
  const buildingParts = [
    [0, ...box(0, 14)],
    [0, ...box(14, 28)],
  ];
  const town = createHelicopterWorld({ surface: { buildings, buildingParts }, groundAt: () => 0 });
  const held = createLadders([row], town).all[0]!;
  expect(held.top).toBeCloseTo(l.top + 0.21);
  for (const depth of [13.9, 14, 14.1])
    expect(town.roofAt(...point(depth, 0))!.top).toBeCloseTo(l.top + 1.4);
});

const DRIVE = resolve(import.meta.dir, '../../public/okhtyrka/drive.json');
test.skipIf(!existsSync(DRIVE))(
  'every ladder of the built town is a round trip',
  async () => {
    const surface = await Bun.file(DRIVE).json();
    const ground = createCityCollision(surface);
    const town = createHelicopterWorld({ surface, groundAt: ground.heightAt });
    const roofs = roofHeights(town, { x: 0, y: 0, z: 0, yaw: 0 }, boxFromPose(0, 0, 0, 3, 1));
    const set = createLadders(LADDERS, town);
    const walker = createCityWalker(ground, createWaterField());
    expect(set.all).toHaveLength(LADDERS.length);
    for (const held of set.all) {
      const foot = dropOf(held);
      const yaw = climbYaw(held);
      walker.place(foot.x, foot.z, yaw);
      expect(set.atFoot(foot.x, walker.get().y, foot.z, walker.groundAt)).toBe(held);
      const traverse = (from: 'foot' | 'top') => {
        walker.climb(held, from, roofs);
        const tick = (forward: number) =>
          walker.step({ seq: 0, forward, strafe: 0, yaw, buttons: 0 }, TICK_DT);
        for (let i = 0; i < 900 && walker.climbing(); i++) tick(from === 'foot' ? 1 : -1);
        expect(walker.climbing()).toBeFalse();
        for (let i = 0; i < 30; i++) tick(0);
        expect(walker.takeFall()).toBeNull();
        expect(walker.get().grounded).toBeTrue();
      };
      traverse('foot');
      const { x, y, z } = walker.get();
      expect(walker.get()).toMatchObject(deckOf(held));
      expect(walker.aloft()).toBeTrue();
      expect(set.atTop(x, y, z)).toBe(held);
      // Step up the slope and return to the same last rung.
      for (const forward of [1, -1])
        for (let seq = 0; seq < 10; seq++) {
          const state = walker.step({ seq, forward, strafe: 0, yaw, buttons: 0 }, TICK_DT);
          expect(state.grounded).toBeTrue();
        }
      expect(walker.get().y).toBeCloseTo(y);
      traverse('top');
      expect(walker.aloft()).toBeFalse();
      expect(walker.get().y).toBeCloseTo(walker.groundAt(foot.x, foot.z), 1);
    }
  },
  20_000,
);

test('holding still at the foot stays on the ladder until moving down', () => {
  const { walker, run, fall } = hero();
  walker.climb(ladder, 'foot', heights);
  run(0.1, 0);
  expect(walker.climbing()).toBe(true);
  run(1 / 30, -1);
  expect(walker.climbing()).toBe(false);
  expect(walker.get().x).toBeCloseTo(10.45);
  expect(walker.get().grounded).toBe(true);
  expect(fall()).toBeNull();
});

test('every ladder of the town stands on a wall three storeys high and can be drawn', () => {
  expect(LADDERS.length).toBeGreaterThan(50);
  for (const row of LADDERS) {
    const one = ladderOfRow(row);
    expect(Math.hypot(one.nx, one.nz)).toBeCloseTo(1);
    expect(ladderGeometry(one, one.top - 8.4).indices.length).toBeGreaterThan(0);
  }
});
